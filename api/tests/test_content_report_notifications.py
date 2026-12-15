"""Delivery safety and the real report handler's commit/notification ordering."""

import ast
import importlib.util
import os
import sys
import unittest
from datetime import datetime
from pathlib import Path
from types import ModuleType, SimpleNamespace
from unittest.mock import Mock, patch


BASE_DIR = Path(__file__).resolve().parents[1] / "BaseFlaskApp"
spec = importlib.util.spec_from_file_location(
    "content_report_notifications_under_test",
    BASE_DIR / "services" / "content_report_notifications.py",
)
notifications = importlib.util.module_from_spec(spec)
# Every HTTP request in these tests is mocked; no server or third-party runtime
# is needed to exercise the production sender and handler.
with patch.dict(sys.modules, {"requests": ModuleType("requests")}):
    spec.loader.exec_module(notifications)


def report_fixture(**overrides):
    values = dict(
        id=8, reporter_user_id=10, target_type="message", target_id=60091,
        reason_code="harassment", reason_text="Please review",
        created_at=datetime(2026, 10, 5, 12),
        snapshot={"capturedAt": "2026-10-05T12:00:00Z", "content": {"message": "Reported text"}},
    )
    values.update(overrides)
    return SimpleNamespace(**values)


class NotificationDeliveryTests(unittest.TestCase):
    def setUp(self):
        self.env = patch.dict(os.environ, {
            "CONTENT_REPORT_NOTIFICATION_API_URL": "https://branzy.example",
            "CONTENT_REPORT_NOTIFICATION_STREAM_ID": "13",
            "CONTENT_REPORT_NOTIFICATION_API_KEY": "test-secret",
        })
        self.env.start()
        self.addCleanup(self.env.stop)
        self.post = Mock(return_value=SimpleNamespace(
            status_code=200, json=lambda: {"status": "ok", "messageId": 123},
        ))
        self.transport = patch.object(notifications, "requests", SimpleNamespace(post=self.post))
        self.transport.start()
        self.addCleanup(self.transport.stop)

    def test_standard_external_api_and_stable_deduplication(self):
        self.assertTrue(notifications.notify_content_report(report_fixture()))
        args, kwargs = self.post.call_args
        self.assertEqual(args, ("https://branzy.example/api/streams/13/messages",))
        self.assertEqual(kwargs["headers"], {"X-Inbound-Key": "test-secret"})
        self.assertFalse(kwargs["allow_redirects"])
        self.assertEqual(kwargs["timeout"], (2, 5))
        payload = kwargs["json"]
        self.assertEqual(payload["externalMessageId"], "content-report:8")
        self.assertTrue(notifications.notify_content_report(report_fixture(id=9)))
        self.assertEqual(self.post.call_args.kwargs["json"]["externalChatId"], payload["externalChatId"])
        self.assertNotEqual(self.post.call_args.kwargs["json"]["externalMessageId"], payload["externalMessageId"])

    def test_disabled_without_key(self):
        os.environ.pop("CONTENT_REPORT_NOTIFICATION_API_KEY")
        self.assertFalse(notifications.notify_content_report(report_fixture()))
        self.post.assert_not_called()

    def test_configuration_does_not_bypass_api_access(self):
        self.post.return_value.status_code = 401
        with self.assertLogs(notifications.log, level="WARNING") as logs:
            self.assertFalse(notifications.notify_content_report(report_fixture()))
        self.assertIn("HTTP 401", " ".join(logs.output))
        self.assertNotIn("test-secret", " ".join(logs.output))
        self.post.assert_called_once()

    def test_delivery_exception_is_nonfatal_and_does_not_leak_secret(self):
        self.post.side_effect = TimeoutError("test-secret")
        with self.assertLogs(notifications.log, level="WARNING") as logs:
            self.assertFalse(notifications.notify_content_report(report_fixture()))
        self.assertNotIn("test-secret", " ".join(logs.output))

    def test_success_requires_api_acknowledgement(self):
        self.post.return_value.json = lambda: {"status": "error"}
        with self.assertLogs(notifications.log, level="WARNING"):
            self.assertFalse(notifications.notify_content_report(report_fixture()))

    def test_report_content_cannot_inject_notification_html(self):
        payload = notifications._notification_payload(report_fixture(
            reason_text='<img src="x" onerror="evil()">',
            snapshot={"content": {"message": "<script>evil()</script>"}},
        ))
        self.assertNotIn("<img", payload["text"])
        self.assertNotIn("<script>", payload["text"])
        self.assertIn("&lt;script&gt;", payload["text"])

    def test_large_snapshot_is_bounded_and_full_record_is_preserved(self):
        report = report_fixture(snapshot={"content": {"message": "x" * 50000}})
        payload = notifications._notification_payload(report)
        self.assertLess(len(payload["text"]), 14000)
        self.assertEqual(len(report.snapshot["content"]["message"]), 50000)

    def test_user_block_notification_uses_same_chat_and_stable_event_id(self):
        boundary = ModuleType("routes.api.content_report_routes")
        boundary._message_snapshot = Mock(return_value={"id": 5, "message": "<script>unsafe()</script>"})
        boundary._user_snapshot = Mock(side_effect=lambda user: {"id": user.id, "name": "<Bob>"})
        models = ModuleType("db_config.config")
        message = SimpleNamespace(id=5, chat_id=42)
        models.MessagesDbTable = Mock()
        query = models.MessagesDbTable.query.filter.return_value.order_by.return_value.limit.return_value
        query.all.return_value = [message]
        models.UserDbTable = Mock()
        models.UserDbTable.query.get.side_effect = lambda uid: SimpleNamespace(id=uid)
        modules = {
            "routes.api.content_report_routes": boundary,
            "db_config.config": models,
        }
        with patch.dict(sys.modules, modules):
            self.assertTrue(notifications.notify_user_block(10, 20, datetime(2026, 10, 6, 12)))
        payload = self.post.call_args.kwargs["json"]
        self.assertEqual(payload["externalChatId"], "content-reports")
        self.assertEqual(payload["externalMessageId"], "user-block:10:20:2026-10-06T12:00:00.000000Z")
        self.assertIn("Пользователь заблокирован", payload["text"])
        self.assertNotIn("<script>", payload["text"])
        self.assertIn("&lt;Bob&gt;", payload["text"])

    def test_user_block_snapshot_failure_does_not_leak_content(self):
        boundary = ModuleType("routes.api.content_report_routes")
        boundary._message_snapshot = Mock(side_effect=RuntimeError("private-content test-secret"))
        boundary._user_snapshot = Mock()
        models = ModuleType("db_config.config")
        models.MessagesDbTable = Mock()
        models.MessagesDbTable.query.filter.return_value.order_by.return_value.limit.return_value.all.return_value = [
            SimpleNamespace(id=5, chat_id=42)
        ]
        models.UserDbTable = Mock()
        with patch.dict(sys.modules, {"routes.api.content_report_routes": boundary, "db_config.config": models}):
            with self.assertLogs(notifications.log, level="WARNING") as logs:
                self.assertFalse(notifications.notify_user_block(10, 20, datetime(2026, 10, 6)))
        self.assertNotIn("private-content", " ".join(logs.output))
        self.assertNotIn("test-secret", " ".join(logs.output))
        self.post.assert_not_called()


class ReportHandlerOrderingTests(unittest.TestCase):
    def setUp(self):
        # Execute the actual handler without importing unrelated Flask/Kafka
        # services. Authentication and response helpers are boundary stubs.
        tree = ast.parse((BASE_DIR / "routes" / "api" / "content_report_routes.py").read_text())
        handler = next(node for node in tree.body if isinstance(node, ast.FunctionDef)
                       and node.name == "create_content_report")
        handler.decorator_list = []
        self.events = []
        self.session = Mock()
        self.session.commit.side_effect = lambda: self.events.append("commit")
        self.notify = Mock(side_effect=lambda report: self.events.append("notify"))
        self.saved = report_fixture(target_type="task", target_id=77)
        self.model = Mock(return_value=self.saved)
        self.model.query.filter_by.return_value.first.return_value = None
        self.scope = {
            "request": SimpleNamespace(get_json=lambda **kwargs: {
                "targetType": "task", "targetId": 77, "reasonCode": "spam",
            }),
            "api_current_user": SimpleNamespace(id=10),
            "REPORT_TARGET_TYPES": {"task", "chat", "message"},
            "REPORT_REASON_CODES": {"spam", "harassment", "illegal", "scam", "other"},
            "_resolve_target": lambda *args: (SimpleNamespace(id=77), {"name": "Task"}),
            "ContentReportDbTable": self.model,
            "db": SimpleNamespace(session=self.session),
            "notify_content_report": self.notify,
            "register_report": Mock(),
            "datetime": datetime,
            "IntegrityError": type("IntegrityError", (Exception,), {}),
            "jsonify": lambda value: value,
            "make_response": lambda value, status: (value, status),
        }
        module = ast.fix_missing_locations(ast.Module(body=[handler], type_ignores=[]))
        exec(compile(module, "content_report_routes.py", "exec"), self.scope)
        self.handler = self.scope["create_content_report"]

    def test_notification_only_after_committed_new_report(self):
        body, status = self.handler()
        self.assertEqual(status, 201)
        self.assertFalse(body["alreadyReported"])
        self.assertEqual(self.events, ["commit", "notify"])

    def test_duplicate_report_does_not_notify(self):
        self.model.query.filter_by.return_value.first.return_value = self.saved
        body, status = self.handler()
        self.assertEqual(status, 200)
        self.assertTrue(body["alreadyReported"])
        self.notify.assert_not_called()

    def test_failed_commit_does_not_send_a_notification(self):
        self.session.commit.side_effect = RuntimeError("Database unavailable")
        with self.assertRaises(RuntimeError):
            self.handler()
        self.notify.assert_not_called()

    def test_failed_notification_does_not_undo_report(self):
        self.notify.side_effect = None
        self.notify.return_value = False
        body, status = self.handler()
        self.assertEqual(status, 201)
        self.assertEqual(body["reportId"], 8)
        self.session.commit.assert_called_once()
        self.session.rollback.assert_not_called()


if __name__ == "__main__":
    unittest.main()
