"""Paywall regression coverage for the API shared by native and web.

Execute production functions with in-memory query/HTTP doubles, without
requiring Flask, a live database, Kafka or payment-provider credentials.
"""

import ast
from datetime import datetime, timedelta
from functools import wraps
from pathlib import Path
import sys
import time
from types import ModuleType, SimpleNamespace
import unittest
from unittest.mock import MagicMock, Mock, patch
import uuid


BASE = Path(__file__).resolve().parents[1] / "BaseFlaskApp"


def load_functions(relative_path, names, namespace):
    path = BASE / relative_path
    tree = ast.parse(path.read_text())
    functions = [node for node in tree.body if isinstance(node, ast.FunctionDef) and node.name in names]
    assert {node.name for node in functions} == set(names)
    for node in functions:
        node.decorator_list = []
    future = ast.ImportFrom(module="__future__", names=[ast.alias(name="annotations")], level=0)
    module = ast.fix_missing_locations(ast.Module(body=[future, *functions], type_ignores=[]))
    exec(compile(module, str(path), "exec"), namespace)


def response(data, status=200):
    return SimpleNamespace(data=data, status_code=status, headers={}, get_json=lambda **kwargs: data)


class PaywallActionTests(unittest.TestCase):
    def setUp(self):
        self.entitled = False
        self.entitlement_state = "none"
        self.g = SimpleNamespace(paywall_error=None)
        self.request = SimpleNamespace(
            method="POST", headers={}, path="/api/chat/read", endpoint="mark_chat_read",
            url_rule=None, full_path="/api/chat/read", remote_addr="127.0.0.1", args={},
            json={},
        )
        self.request.get_json = lambda **kwargs: self.request.json
        self.chat = SimpleNamespace(id=42, deleted=False, chat_kind="task", project_id=3)
        self.link = SimpleNamespace(active=True, message_ntfc=0, last_read_message_id=0)
        self.project_links = MagicMock()
        self.project_links.query.filter_by.return_value.first.return_value = SimpleNamespace()
        self.project_links.query.filter_by.return_value.filter.return_value.first.return_value = SimpleNamespace()
        self.chat_links = MagicMock()
        self.chat_links.query.filter_by.return_value.first.return_value = self.link
        self.chat_links.query.filter_by.return_value.with_for_update.return_value.first.return_value = self.link
        self.ns = {
            "g": self.g, "request": self.request,
            "api_current_user": SimpleNamespace(id=7),
            "UserProjectLinkDbTable": self.project_links,
            "UserChatLinkDbTable": self.chat_links,
            "get_chat_kind": lambda chat: chat.chat_kind,
            "get_chat_by_id": lambda chat_id: self.chat,
            "get_task_for_chat": lambda chat_id: SimpleNamespace(id=9),
            "CHAT_KIND_TASK": "task", "CHAT_KIND_CALL": "call", "CHAT_KIND_DIRECT": "direct",
            "user_has_paid_access": Mock(side_effect=lambda user_id: self.entitled),
            "get_user_entitlement_state": lambda user_id: self.entitlement_state,
            "ENTITLEMENT_LAPSED": "lapsed", "ENTITLEMENT_ACTIVE": "active",
            "make_response": response, "jsonify": lambda data: data,
            "db": MagicMock(), "socketio": Mock(), "log": Mock(),
            "datetime": datetime, "timedelta": timedelta, "time": time, "uuid": uuid, "wraps": wraps,
            "FREE_CALL_PARTICIPANTS_LIMIT": 2,
            "SQLAlchemyError": type("SQLAlchemyError", (Exception,), {}),
            "OpenAIUnavailableError": type("OpenAIUnavailableError", (Exception,), {}),
        }
        load_functions("services/paywall.py", [
            "_paywall_error", "check_paid_feature", "check_write_paywall",
            "check_task_or_call_chat_paywall", "check_call_paywall",
            "check_call_participants_paywall",
        ], self.ns)
        paywall = ModuleType("services.paywall")
        for name in ("check_write_paywall", "check_task_or_call_chat_paywall"):
            setattr(paywall, name, Mock(wraps=self.ns[name]))
        self.paywall = paywall
        self.modules = patch.dict(sys.modules, {"services.paywall": paywall})
        self.modules.start()
        self.addCleanup(self.modules.stop)
        load_functions("support_functions.py", ["check_user_access_to_project", "_check_project_access"], self.ns)
        load_functions("routes/api/chat_helpers.py", ["user_has_effective_chat_access"], self.ns)
        load_functions("routes/api/message_routes.py", ["_resolve_chat_payload"], self.ns)
        load_functions("routes/safe_decorator.py", ["api_safe_route"], self.ns)

    def invoke_route(self, file, name, payload, *args):
        self.request.json = payload
        self.g.paywall_error = None
        load_functions("routes/api/" + file, [name], self.ns)
        return self.ns["api_safe_route"](self.ns[name])(*args)

    def test_read_access_does_not_depend_on_http_method_or_license(self):
        for method in ("GET", "POST", "PATCH"):
            for kind in ("task", "direct", "group"):
                with self.subTest(method=method, kind=kind):
                    self.request.method = method
                    self.chat.chat_kind = kind
                    self.assertTrue(self.ns["user_has_effective_chat_access"](user_id=7, chat=self.chat))
                    self.assertIsNone(self.g.paywall_error)
        self.paywall.check_task_or_call_chat_paywall.assert_not_called()

    def test_legacy_call_chat_is_inaccessible(self):
        self.chat.chat_kind = "call"
        for write in (False, True):
            self.assertFalse(self.ns["user_has_effective_chat_access"](user_id=7, chat=self.chat, require_write=write))

    def test_task_chat_membership_fallback_is_free_even_during_post(self):
        self.chat_links.query.filter_by.return_value.first.return_value = None
        self.assertTrue(self.ns["user_has_effective_chat_access"](user_id=7, chat=self.chat))
        self.paywall.check_write_paywall.assert_not_called()
        self.paywall.check_task_or_call_chat_paywall.assert_not_called()

    def test_work_chat_writes_require_trial_or_subscription_for_existing_members(self):
        for kind in ("task",):
            for state, reason in (("none", "trial_ended"), ("lapsed", "subscription_lapsed")):
                with self.subTest(kind=kind, state=state):
                    self.chat.chat_kind = kind
                    self.entitlement_state = state
                    self.assertFalse(self.ns["user_has_effective_chat_access"](
                        user_id=7, chat=self.chat, require_write=True,
                    ))
                    self.assertEqual(self.g.paywall_error["reason"], reason)

    def test_trial_or_paid_access_allows_work_chat_writes(self):
        self.entitled = True
        for kind in ("task",):
            self.chat.chat_kind = kind
            self.assertTrue(self.ns["user_has_effective_chat_access"](
                user_id=7, chat=self.chat, require_write=True,
            ))
            self.assertIsNone(self.g.paywall_error)

    def test_personal_and_group_message_sends_stay_free(self):
        for kind in ("direct", "group"):
            self.chat.chat_kind = kind
            self.assertTrue(self.ns["user_has_effective_chat_access"](
                user_id=7, chat=self.chat, require_write=True,
            ))
        self.paywall.check_task_or_call_chat_paywall.assert_not_called()

    def test_removed_chat_member_is_denied_even_when_licensed(self):
        self.entitled = True
        self.link.active = False
        for require_write in (False, True):
            self.assertFalse(self.ns["user_has_effective_chat_access"](
                user_id=7, chat=self.chat, require_write=require_write,
            ))

    def test_opening_chat_advances_cursor_without_paywall(self):
        self.ns.update({
            "MessagesDbTable": MagicMock(),
            "_write_link_unread": Mock(return_value=123),
            "_get_chat_room_name": lambda chat_id: f"chat_{chat_id}",
            "emit_unread_messages_event": Mock(),
            "_load_unread_total": Mock(return_value=0),
            "_load_project_unread_total": Mock(return_value=0),
            "_safe_kafka_send": Mock(), "_build_chat_read_state": Mock(return_value=[]),
        })
        for kind in ("task",):
            with self.subTest(kind=kind):
                self.chat.chat_kind = kind
                result = self.invoke_route("message_routes.py", "mark_chat_read", {
                    "chatId": 42, "lastReadMessageId": 123,
                })
                self.assertEqual(result.status_code, 200)
                self.assertEqual(result.data["lastReadMessageId"], 123)
        self.assertEqual(self.ns["_write_link_unread"].call_count, 1)
        self.paywall.check_task_or_call_chat_paywall.assert_not_called()

    def test_sending_message_shows_paywall_before_persisting(self):
        self.ns.update({"is_active_user": lambda user_id: True, "_agent_from_jwt": lambda: (None, None)})
        for kind in ("task",):
            for state in ("none", "lapsed"):
                with self.subTest(kind=kind, state=state):
                    self.chat.chat_kind = kind
                    self.entitlement_state = state
                    result = self.invoke_route("message_routes.py", "add_message", {
                        "chatId": 42, "message": "Hello",
                    })
                    self.assertEqual(result.status_code, 402)
                    self.assertEqual(result.data["error"], "paywall_required")
        self.ns["db"].session.add.assert_not_called()

    def test_forwarding_reads_source_freely_and_gates_destination(self):
        load_functions("routes/api/message_routes.py", ["forward_messages_api"], self.ns)
        source = SimpleNamespace(id=1, deleted=False, chat_kind="task", project_id=3)
        destination = SimpleNamespace(id=2, deleted=False, chat_kind="task", project_id=3)
        self.ns.update({
            "get_chat_by_id": lambda chat_id: source if chat_id == 1 else destination,
            "is_active_user": lambda user_id: True,
            "CHAT_KIND_GROUP": "group",
        })
        result = self.invoke_route("message_routes.py", "forward_messages_api", {
            "sourceChatId": 1, "chatId": 2, "messageIds": [123], "operationId": "forward-1",
        })
        self.assertEqual(result.status_code, 402)
        self.paywall.check_task_or_call_chat_paywall.assert_called_once_with(7)

    def test_task_creation_still_shows_paywall(self):
        self.ns["normalize_task_priority"] = lambda raw: 1
        for file, name, payload in (
            ("task_mutation_routes.py", "add_task", {"projectId": 3, "taskObj": {"name": "Task"}}),
        ):
            with self.subTest(action=name):
                result = self.invoke_route(file, name, payload)
                self.assertEqual(result.status_code, 402)
                self.assertEqual(result.data["error"], "paywall_required")
        self.ns["db"].session.add.assert_not_called()

    def test_opening_task_does_not_require_subscription(self):
        tasks = MagicMock()
        tasks.query.filter_by.return_value.first.return_value = SimpleNamespace(
            id=5, project_id=3, description_ver=0, user_links=[],
        )
        self.ns["db"].session.query.return_value.filter_by.return_value.order_by.return_value.first.return_value = None
        self.ns.update({
            "TaskDbTable": tasks, "UserTaskLinkDbTable": MagicMock(), "ChangesDbTable": MagicMock(),
            "user_projects": lambda user: [3], "_files_for_tasks": Mock(return_value={}),
            "_serialize_task_detail": Mock(return_value={"id": 5}),
        })
        self.request.method = "GET"
        result = self.invoke_route("task_query_routes.py", "load_task", {}, 5)
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.data["id"], 5)
        self.ns["user_has_paid_access"].assert_not_called()

    def test_view_preferences_do_not_require_subscription(self):
        self.ns["user_projects"] = lambda user: [3]
        self.assertIsNone(self.ns["_check_project_access"](3, self.ns["api_current_user"])[1])
        self.paywall.check_write_paywall.assert_not_called()

    def test_project_mutations_gate_explicitly_even_without_post(self):
        self.request.method = "GET"
        self.assertFalse(self.ns["check_user_access_to_project"](7, 3, require_write=True))
        self.assertEqual(self.g.paywall_error["error"], "paywall_required")
        self.entitled = True
        self.assertTrue(self.ns["check_user_access_to_project"](7, 3, require_write=True))
        self.assertIsNone(self.g.paywall_error)


if __name__ == "__main__":
    unittest.main()
