"""Формы заявок через HTTP — на настоящем PostgreSQL.

Тот же стенд, что у test_soft_delete (пересоздаёт схему public целиком). Таблица форм
создаётся из SQL-миграции, так что тест проверяет и её:

    createdb branzy_requests_test
    cd api
    SOFT_DELETE_TEST_DB_URL=postgresql://user@localhost:5432/branzy_requests_test \
        python -m unittest tests.test_request_forms_api -v
"""
import os
import unittest

from tests import test_soft_delete as base

MIGRATION = os.path.join(os.path.dirname(base.ROOT), "support_scripts", "2026_12_13_request_forms.sql")


def tree():
    """Оборудование → (Ноутбук → Система) | (Монитор → Сколько штук)."""
    return [{"id": "kind", "type": "select", "label": "Что нужно", "options": [
        {"name": "Ноутбук", "questions": [
            {"id": "os", "type": "select", "label": "Система <b>",
             "options": [{"name": "macOS"}, {"name": "Windows"}]},
        ]},
        {"name": "Монитор", "questions": [{"id": "count", "type": "number", "label": "Сколько"}]},
    ]}]


def deep(levels):
    node = []
    for _ in range(levels):
        node = [{"type": "select", "label": "x", "options": [{"name": "a", "questions": node}]}]
    return node


@unittest.skipUnless(base.DB_URL, "SOFT_DELETE_TEST_DB_URL не задан")
class RequestFormApiTests(unittest.TestCase):
    tearDownClass = classmethod(base.SoftDeleteTests.tearDownClass.__func__)
    setUp = base.SoftDeleteTests.setUp
    make_user = base.SoftDeleteTests.make_user
    make_project = base.SoftDeleteTests.make_project

    @classmethod
    def setUpClass(cls):
        base.SoftDeleteTests.setUpClass.__func__(cls)
        cls.db.session.execute(cls.db.text("DROP TABLE IF EXISTS request_form_db_table CASCADE"))
        cls.db.session.commit()
        with open(MIGRATION, encoding="utf-8") as handle:
            sql = handle.read()
        # Из миграции срока здесь нужна только таблица форм: заявок в этом тесте нет.
        sql += "ALTER TABLE request_form_db_table ADD COLUMN IF NOT EXISTS term_days INTEGER;"
        connection = cls.db.engine.raw_connection()
        try:
            connection.cursor().execute(sql)
            connection.commit()
        finally:
            connection.close()

    # ------------------------------------------------------------------ помощники

    def world(self):
        """Админ с проектом, два сотрудника, команда и посторонний из другой компании."""
        m = self.m
        self.admin, self.worker, self.courier, self.stranger = (
            self.make_user(name) for name in ("admin", "worker", "courier", "stranger")
        )
        self.project, (self.column, _) = self.make_project(self.admin)
        m.UserProjectLinkDbTable.query.filter_by(
            project_id=self.project.id, user_id=self.admin.id
        ).one().p_create_task = True
        self.company = m.CompanyDbTable(name="Co")
        other = m.CompanyDbTable(name="Other")
        self.db.session.add_all([self.company, other])
        self.db.session.flush()
        for user, company in ((self.admin, self.company), (self.worker, self.company),
                              (self.courier, self.company), (self.stranger, other)):
            user.company_id = company.id
            self.db.session.add(m.UserCompanyLinkDbTable(user_id=user.id, company_id=company.id))
        self.db.session.add(m.CompanyManagementDbTable(company_id=self.company.id, user_id=self.admin.id))
        self.db.session.add(m.CompanyManagementDbTable(company_id=other.id, user_id=self.stranger.id))
        self.team = m.TeamDbTable(company_id=self.company.id, name="Склад")
        self.db.session.add(self.team)
        self.db.session.flush()
        self.db.session.add(m.TeamMemberDbTable(team_id=self.team.id, user_id=self.courier.id, role="member"))
        self.db.session.commit()

    def call(self, user, method, url, **json):
        from flask_jwt_extended import create_access_token

        headers = {"Authorization": f"Bearer {create_access_token(identity=user)}"}
        response = self.client.open(url, method=method, headers=headers, json=json if method == "POST" else None)
        return response.status_code, response.get_json(silent=True)

    def payload(self, **changes):
        data = {
            "name": "Ноутбук",
            "projectId": self.project.id,
            "columnId": self.column.id,
            "questions": tree(),
            "route": [{"days": 2, "members": [{"userId": self.worker.id}]}],
            "executors": {"teamIds": [self.team.id]},
            "enabled": True,
        }
        data.update(changes)
        return data

    def create(self, user=None, **changes):
        return self.call(user or self.admin, "POST", "/api/request_forms", **self.payload(**changes))

    # ------------------------------------------------------------------ тесты

    def test_admin_creates_and_worker_sees_only_questions(self):
        self.world()
        code, body = self.create()
        self.assertEqual(code, 201, body)
        form = body["form"]
        self.assertTrue(form["enabled"])
        root = form["questions"][0]
        self.assertEqual([option["name"] for option in root["options"]], ["Ноутбук", "Монитор"])
        self.assertEqual(root["options"][1]["questions"][0]["type"], "number")
        self.assertEqual(body["teams"][str(self.team.id)]["name"], "Склад")
        self.assertIn(str(self.worker.id), body["users"])

        code, body = self.call(self.worker, "GET", "/api/request_forms/available")
        self.assertEqual((code, [item["id"] for item in body["forms"]]), (200, [form["id"]]))
        self.assertNotIn("route", body["forms"][0])
        self.assertNotIn("executors", body["forms"][0])

        code, body = self.call(self.stranger, "GET", "/api/request_forms/available")
        self.assertEqual(body["forms"], [])

    def test_only_company_admin_configures(self):
        self.world()
        self.assertEqual(self.create(self.worker)[0], 403)
        self.assertEqual(self.call(self.worker, "GET", "/api/request_forms")[0], 403)
        form_id = self.create()[1]["form"]["id"]
        url = f"/api/request_forms/{form_id}"
        for method in ("GET", "POST", "DELETE"):
            self.assertEqual(self.call(self.worker, method, url)[0], 404, method)
            self.assertEqual(self.call(self.stranger, method, url)[0], 404, method)

    def test_route_may_be_empty_but_executors_may_not(self):
        self.world()
        code, body = self.create(route=[])
        self.assertEqual(code, 201, body)
        code, body = self.create(executors={})
        self.assertEqual((code, body["error"]), (400, "no_executors"))
        # выключенную форму без исполнителей сохранить можно
        self.assertEqual(self.create(executors={}, enabled=False)[0], 201)
        code, body = self.create(questions=[])
        self.assertEqual(body["error"], "no_questions")

    def test_outsiders_and_foreign_things_are_rejected(self):
        self.world()
        cases = (
            ({"route": [{"days": 1, "members": [{"userId": self.stranger.id}]}]}, "unknown_user"),
            ({"route": [{"days": 1, "members": []}]}, "empty_stage"),
            ({"executors": {"userIds": [self.stranger.id]}}, "unknown_user"),
            ({"executors": {"teamIds": [self.team.id + 1000]}}, "unknown_team"),
            ({"executors": {"teamIds": [self.team.id], "responsibleUserId": self.worker.id}}, "bad_responsible"),
            ({"columnId": self.column.id + 1000}, "bad_column"),
            ({"questions": [{"type": "date", "label": "x"}]}, "bad_question_type"),
            ({"questions": [{"type": "select", "label": "x", "options": []}]}, "bad_options"),
            ({"questions": [{"type": "select", "label": "x", "options": [{"name": "a"}, {"name": "A"}]}]},
             "bad_options"),
            ({"questions": tree() + tree()}, "bad_questions"),
            ({"questions": deep(11)}, "too_deep"),
        )
        for changes, error in cases:
            code, body = self.create(**changes)
            self.assertEqual((code, body["error"]), (400, error), changes)

    def test_project_must_be_writable_for_admin(self):
        self.world()
        foreign, _ = self.make_project(self.worker)
        self.db.session.commit()
        code, body = self.create(projectId=foreign.id, columnId=None)
        self.assertEqual((code, body["error"]), (403, "project_access_denied"))

    def test_update_disable_and_delete(self):
        self.world()
        form_id = self.create()[1]["form"]["id"]
        url = f"/api/request_forms/{form_id}"
        code, body = self.call(self.admin, "POST", url, name="Монитор")
        self.assertEqual((code, body["form"]["name"], body["form"]["enabled"]), (200, "Монитор", True))
        # админ потерял право писать в проект: менять нельзя, выключить можно
        self.m.UserProjectLinkDbTable.query.filter_by(
            project_id=self.project.id, user_id=self.admin.id
        ).one().p_create_task = False
        self.db.session.commit()
        self.assertEqual(self.call(self.admin, "POST", url, name="Стол")[0], 403)
        self.assertEqual(self.call(self.admin, "POST", url, enabled=False)[0], 200)
        self.assertEqual(self.call(self.admin, "DELETE", url)[0], 200)
        self.assertEqual(self.call(self.admin, "GET", url)[0], 404)
        self.assertEqual(self.call(self.admin, "GET", "/api/request_forms")[1]["forms"], [])


if __name__ == "__main__":
    unittest.main()
