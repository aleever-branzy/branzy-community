"""Согласования через HTTP и задание планировщика — на настоящем PostgreSQL.

Тот же стенд, что у test_soft_delete (пересоздаёт схему public целиком). Таблицы
согласований создаются из SQL-миграции, так что тест проверяет и её:

    createdb branzy_approvals_test
    cd api
    SOFT_DELETE_TEST_DB_URL=postgresql://user@localhost:5432/branzy_approvals_test \
        python -m unittest tests.test_approvals_api -v
"""
import importlib.util
import os
import sys
import types
import unittest
from datetime import timedelta

from tests import test_soft_delete as base

MIGRATIONS = [
    os.path.join(os.path.dirname(base.ROOT), "support_scripts", *parts)
    for parts in (
        ("old", "2026_12_08_approvals.sql"),
        ("old", "2026_12_08_approver_group_route.sql"),
        ("2026_12_13_request_forms.sql",),
        ("2026_12_13_requests.sql",),
        ("2026_12_13_request_term.sql",),
    )
]
TABLES = (
    "approver_group_member_db_table", "approver_group_db_table", "approval_event_db_table",
    "approval_member_db_table", "approval_stage_db_table", "approval_db_table",
    "request_db_table", "request_form_db_table",
)


def _load_deadlines(models, sent):
    """approval_deadlines.py живёт в шедулере: подставляем ему базовые модели и Kafka-заглушку."""

    class Producer:
        def send(self, topic, value=None):
            sent.append((topic, value))
            return types.SimpleNamespace(get=lambda timeout=None: None)

    kafka = types.ModuleType("kafka_producer")
    kafka._get_producer = Producer
    shims = {"db_config.config": models, "kafka_producer": kafka}
    saved = {name: sys.modules.get(name) for name in shims}
    sys.modules.update(shims)
    try:
        spec = importlib.util.spec_from_file_location(
            "scheduler_approval_deadlines", os.path.join(base.SCHEDULER_DIR, "approval_deadlines.py")
        )
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        return module
    finally:
        for name, value in saved.items():
            if value is None:
                sys.modules.pop(name, None)
            else:
                sys.modules[name] = value


@unittest.skipUnless(base.DB_URL, "SOFT_DELETE_TEST_DB_URL не задан")
class ApprovalApiTests(unittest.TestCase):
    tearDownClass = classmethod(base.SoftDeleteTests.tearDownClass.__func__)
    setUp = base.SoftDeleteTests.setUp
    make_user = base.SoftDeleteTests.make_user
    make_project = base.SoftDeleteTests.make_project
    make_task = base.SoftDeleteTests.make_task
    make_message = base.SoftDeleteTests.make_message
    task_chat = base.SoftDeleteTests.task_chat

    @classmethod
    def setUpClass(cls):
        base.SoftDeleteTests.setUpClass.__func__(cls)
        for table in TABLES:
            cls.db.session.execute(cls.db.text(f"DROP TABLE IF EXISTS {table} CASCADE"))
        cls.db.session.commit()
        sql = ""
        for path in MIGRATIONS:
            with open(path, encoding="utf-8") as handle:
                sql += handle.read()
        connection = cls.db.engine.raw_connection()
        try:
            connection.cursor().execute(sql)
            connection.commit()
        finally:
            connection.close()

        from routes.api import approval_routes

        cls.events = []
        approval_routes._safe_kafka_send = lambda topic, value: cls.events.append(value)
        cls.deadline_events = []
        cls.deadlines = _load_deadlines(cls.m, cls.deadline_events)

    # ------------------------------------------------------------------ помощники

    def world(self):
        """Автор с проектом и задачей + коллеги по компании вне проекта."""
        self.events.clear()
        self.deadline_events.clear()
        self.author = self.make_user("author")
        self.project, (self.column, _) = self.make_project(self.author)
        link = self.m.UserProjectLinkDbTable.query.filter_by(
            project_id=self.project.id, user_id=self.author.id
        ).one()
        link.p_create_task = True
        self.task = self.make_task(self.project, self.column, self.author, "Release")
        self.db.session.add(self.m.DescriptionDbTable(task_id=self.task.id, is_main=True, description="v1"))
        self.spec, self.boss, self.chief, self.helper = (
            self.make_user(name) for name in ("spec", "boss", "chief", "helper")
        )
        self.stranger = self.make_user("stranger")
        company = self.m.CompanyDbTable(name="Co")
        self.db.session.add(company)
        self.db.session.flush()
        for user in (self.author, self.spec, self.boss, self.chief, self.helper):
            user.company_id = company.id
            self.db.session.add(self.m.UserCompanyLinkDbTable(user_id=user.id, company_id=company.id))
        self.db.session.commit()

    def call(self, user, method, url, **json):
        from flask_jwt_extended import create_access_token

        headers = {"Authorization": f"Bearer {create_access_token(identity=user)}"}
        response = self.client.open(url, method=method, headers=headers, json=json or None)
        return response.status_code, response.get_json(silent=True)

    def start(self, stages=None, **extra):
        stages = stages or [
            {"days": 2, "userIds": [self.spec.id]},
            {"days": 2, "userIds": [self.boss.id]},
            {"days": 1, "userIds": [self.chief.id]},
        ]
        return self.call(
            self.author, "POST", "/api/approvals/start", taskId=self.task.id, stages=stages, **extra
        )

    def act(self, user, approval_id, action, **json):
        return self.call(user, "POST", f"/api/approvals/{approval_id}/{action}", **json)

    def expire_current(self, approval_id):
        """Прогоняет задание планировщика в момент после срока текущего этапа.

        База общая на все тесты, и задание берёт все просроченные согласования,
        поэтому проверяем состояние своего, а не счётчики.
        """
        stage = self.m.ApprovalStageDbTable.query.filter_by(approval_id=approval_id, status="active").one()
        self.deadlines.process_approval_deadlines(now=stage.due_at + timedelta(minutes=1))
        self.db.session.expire_all()
        return [m.decision for m in self.m.ApprovalMemberDbTable.query.filter_by(stage_id=stage.id)]

    # ------------------------------------------------------------------- тесты

    def test_three_stages_with_rejection_silence_and_resend(self):
        self.world()
        status, body = self.start(note="Согласуйте релиз")
        self.assertEqual(status, 201, body)
        approval_id = body["approval"]["id"]
        self.assertEqual([(e["type"], e["user_id"]) for e in self.events], [("assigned", self.spec.id)])

        # молчание специалиста засчитано по сроку
        self.assertEqual(self.expire_current(approval_id), ["auto"])
        # руководитель отказывает
        status, body = self.act(self.boss, approval_id, "decide", decision="rejected", comment="Переделать")
        self.assertEqual(status, 200, body)
        self.assertEqual(body["approval"]["status"], "rejected")
        self.assertEqual(self.events[-1]["type"], "rejected")
        self.assertEqual(self.events[-1]["user_id"], self.author.id)
        self.assertEqual(self.act(self.chief, approval_id, "decide", decision="approved")[0], 409)

        document = self.m.DescriptionDbTable.query.filter_by(task_id=self.task.id).one()
        document.description = "v2"
        self.db.session.commit()
        _, body = self.call(self.boss, "GET", f"/api/approvals/task/{self.task.id}")
        self.assertTrue(body["approval"]["taskChanged"])

        status, body = self.act(self.author, approval_id, "resend")
        self.assertEqual(status, 200, body)
        self.assertEqual(body["approval"]["round"], 2)
        self.assertFalse(body["approval"]["taskChanged"])
        first = body["approval"]["stages"][0]["members"][0]
        self.assertEqual(first["decision"], "auto")

        self.act(self.boss, approval_id, "decide", decision="approved")
        status, body = self.act(self.chief, approval_id, "decide", decision="approved")
        self.assertEqual(body["approval"]["status"], "approved", body)
        kinds = [event["kind"] for event in body["approval"]["events"]]
        self.assertEqual(kinds, ["started", "auto", "rejected", "resent", "approved", "approved"])

    def test_scheduler_reminds_once(self):
        self.world()
        self.start([{"days": 1, "userIds": [self.spec.id]}])
        stage = self.m.ApprovalStageDbTable.query.order_by(self.m.ApprovalStageDbTable.id.desc()).first()
        moment = stage.due_at - timedelta(hours=2)
        self.deadlines.process_approval_deadlines(now=moment)
        self.deadlines.process_approval_deadlines(now=moment)
        mine = [e for _, e in self.deadline_events if e["task_id"] == self.task.id]
        self.assertEqual([e["type"] for e in mine], ["reminder"])

    def test_access_follows_the_route(self):
        self.world()
        subtask = self.make_task(self.project, self.column, self.author, "child")
        other_owner = self.make_user("other")
        other, (other_column, _) = self.make_project(other_owner)
        foreign = self.make_task(other, other_column, other_owner, "foreign")
        for child in (subtask, foreign):
            self.db.session.add(self.m.TaskToTaskLinkDbTable(master_task_id=self.task.id, slave_task_id=child.id))
        self.make_message(self.task_chat(self.task), self.author, "секрет команды")
        self.db.session.commit()
        url = f"/api/load_task/{self.task.id}"
        self.assertEqual(self.call(self.chief, "GET", url)[0], 403)

        _, body = self.start()
        approval_id = body["approval"]["id"]

        # участник дальнего этапа уже может изучать задачу
        for path in ("load_task", "load_task_documents", "load_task_description", "load_linked_tasks"):
            self.assertEqual(self.call(self.chief, "GET", f"/api/{path}/{self.task.id}")[0], 200, path)
        self.assertEqual(self.call(self.chief, "GET", f"/api/load_task/{subtask.id}")[0], 200)
        self.assertEqual(self.call(self.chief, "GET", f"/api/load_task/{foreign.id}")[0], 403)
        self.assertEqual(self.call(self.stranger, "GET", url)[0], 403)
        _, meta = self.call(self.chief, "GET", f"/api/load_task_meta/{self.task.id}")
        self.assertIsNone(meta["chatId"])
        self.assertTrue(meta["approvalOnly"])
        _, links = self.call(self.chief, "GET", f"/api/load_linked_tasks/{self.task.id}")
        self.assertEqual({t["id"]: t["hasAccess"] for t in links["tasks"]}, {subtask.id: True, foreign.id: False})
        # файл задачи: сам файл на диске не нужен, проверяется только пропуск
        attachment = self.m.FileDbTable(
            name="plan.pdf", public_file_name="missing.pdf", source="task", source_id=self.task.id,
            user_id=self.author.id,
        )
        self.db.session.add(attachment)
        self.db.session.commit()
        download = f"/api/download_file/{attachment.id}"
        from routes.api import file_routes
        seen = []
        original = file_routes._can_view_file
        file_routes._can_view_file = lambda item, user_id: seen.append(original(item, user_id)) or seen[-1]
        try:
            self.call(self.chief, "GET", download)
            self.call(self.stranger, "GET", download)
        finally:
            file_routes._can_view_file = original
        self.assertEqual(seen, [True, False])
        self.assertIsNone(meta["lastMessagePreview"])
        self.assertEqual(meta["messagesCount"], 0)

        self.act(self.author, approval_id, "withdraw")
        self.assertEqual(self.call(self.chief, "GET", url)[0], 403)
        # Отозванный маршрут остаётся черновиком только у автора.
        draft_url = f"/api/approvals/task/{self.task.id}"
        self.assertEqual(self.call(self.author, "GET", draft_url)[1]["approval"]["status"], "withdrawn")
        self.assertIsNone(self.call(self.boss, "GET", draft_url)[1].get("approval"))

    def test_rights(self):
        self.world()
        status, body = self.start([{"days": 1, "userIds": [self.stranger.id]}])
        self.assertEqual((status, body["message"]), (400, "unknown_user"))
        status, _ = self.call(
            self.spec, "POST", "/api/approvals/start",
            taskId=self.task.id, stages=[{"days": 1, "userIds": [self.boss.id]}],
        )
        self.assertEqual(status, 403)
        _, body = self.start()
        approval_id = body["approval"]["id"]
        self.assertEqual(self.start()[0], 409)
        self.assertEqual(self.act(self.spec, approval_id, "withdraw")[1]["message"], "author_only")
        self.assertEqual(self.act(self.stranger, approval_id, "comment", text="x")[0], 404)
        self.assertEqual(self.act(self.chief, approval_id, "comment", text="посмотрю")[0], 200)

    def test_delegation_and_pending_list(self):
        self.world()
        _, body = self.start()
        approval_id = body["approval"]["id"]

        status, body = self.act(self.spec, approval_id, "delegate", userIds=[self.helper.id], days=20)
        self.assertEqual(status, 200, body)
        parent, child = body["approval"]["stages"][0]["members"]
        self.assertEqual(child["parentId"], parent["id"])
        self.assertEqual(child["dueAt"], parent["dueAt"])

        for user in (self.spec, self.helper):
            _, listing = self.call(user, "GET", "/api/approvals?scope=pending")
            self.assertIn(approval_id, [item["id"] for item in listing["items"]])
        _, listing = self.call(self.boss, "GET", "/api/approvals?scope=pending")
        self.assertNotIn(approval_id, [item["id"] for item in listing["items"]])

        self.act(self.helper, approval_id, "decide", decision="rejected")
        _, body = self.act(self.spec, approval_id, "decide", decision="approved")
        self.assertEqual(body["approval"]["stages"][1]["status"], "active")

    def test_mine_and_done_lists(self):
        self.world()

        def ids(user, scope):
            _, listing = self.call(user, "GET", f"/api/approvals?scope={scope}")
            return [item["id"] for item in listing["items"]]

        stages = [{"days": 1, "userIds": [self.spec.id]}]
        first = self.start(stages)[1]["approval"]["id"]
        self.act(self.spec, first, "decide", decision="rejected")
        self.assertIn(first, ids(self.author, "mine"))

        # Новый маршрут по той же задаче вытесняет отклонённый из «Запущенных».
        second = self.start(stages)[1]["approval"]["id"]
        self.assertNotIn(first, ids(self.author, "mine"))
        self.assertIn(second, ids(self.author, "mine"))
        self.assertIn(first, ids(self.spec, "done"))

        self.act(self.author, second, "withdraw")
        self.assertIn(second, ids(self.author, "done"))
        self.assertNotIn(second, ids(self.spec, "done"))

    def test_user_card_is_for_acquaintances_only(self):
        self.world()
        url = f"/api/users/{self.spec.id}/card"
        status, body = self.call(self.author, "GET", url)
        self.assertEqual((status, body["user"]["email"]), (200, self.spec.email))
        self.assertEqual(self.call(self.stranger, "GET", url)[0], 404)

    def test_nested_route_and_group_template(self):
        self.world()
        tree = [{"userId": self.spec.id, "children": [{"userId": self.helper.id, "children": []}]}]
        stages = [{"days": 1, "members": tree}, {"days": 2, "members": [{"userId": self.boss.id}]}]
        status, body = self.call(self.author, "POST", "/api/approver_groups", name="Юристы", stages=stages)
        self.assertEqual(status, 201, body)
        group = next(g for g in body["groups"] if g["name"] == "Юристы" and g["canEdit"])
        self.assertEqual([s["days"] for s in group["stages"]], [1, 2])
        self.assertEqual(group["stages"][0]["members"][0]["children"][0]["userId"], self.helper.id)
        url = f"/api/approver_groups/{group['id']}"
        self.assertEqual(self.call(self.stranger, "DELETE", url)[0], 404)

        twice = [{"days": 1, "members": [{"userId": self.spec.id, "children": [{"userId": self.spec.id}]}]}]
        self.assertEqual(self.start(twice)[1]["message"], "already_in_stage")

        status, body = self.start(stages)
        self.assertEqual(status, 201, body)
        approval_id = body["approval"]["id"]
        root, child = body["approval"]["stages"][0]["members"]
        self.assertEqual((child["userId"], child["parentId"]), (self.helper.id, root["id"]))
        self.assertIsNotNone(child["dueAt"])
        # Вложенный даёт визу, этап закрывает тот, под кем он стоит.
        self.assertEqual(self.act(self.helper, approval_id, "decide", decision="rejected")[0], 200)
        _, body = self.act(self.spec, approval_id, "decide", decision="approved")
        self.assertEqual(body["approval"]["stages"][1]["status"], "active")
        self.assertEqual(self.call(self.author, "DELETE", url)[0], 200)


if __name__ == "__main__":
    unittest.main()
