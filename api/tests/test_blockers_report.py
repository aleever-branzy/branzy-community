"""Отчёт «Что держит»: правила без БД и сам эндпоинт на настоящем PostgreSQL.

    createdb branzy_blockers_test
    cd api
    SOFT_DELETE_TEST_DB_URL=postgresql://user@localhost:5432/branzy_blockers_test \
        python -m unittest tests.test_blockers_report -v

Без SOFT_DELETE_TEST_DB_URL проверяются только правила.
"""
import os
import sys
import unittest
from datetime import date, datetime, timedelta

from tests import test_soft_delete as base

sys.path.insert(0, base.BASE_DIR)

from services.blockers_report import analyze  # noqa: E402

TODAY = date(2026, 12, 10)


def task(due=None, responsible=None, in_scope=True):
    return {"due": TODAY - timedelta(days=due) if due is not None else None,
            "responsible": responsible, "in_scope": in_scope}


class AnalyzeTests(unittest.TestCase):
    def test_waiting_owner_is_not_blamed(self):
        # 1 просрочена и ждёт 2, та ждёт 3: ход за ответственным 3.
        report = analyze({1: task(2, 10), 2: task(1, 20), 3: task(None, 30)}, [(1, 2), (2, 3)], {}, TODAY)
        row, = report["items"]
        self.assertEqual((row["taskId"], row["reason"], row["holders"], row["waiting"]), (3, "blocks", [30], [1, 2]))
        self.assertEqual((row["days"], report["people"][0]["tasks"]), (2, 3))
        self.assertEqual((report["summary"]["overdue"], report["summary"]["waiting"]), (2, 2))

    def test_approval_goes_to_pending_approvers(self):
        approvals = {1: {"pending": [7, 8], "since": TODAY - timedelta(days=4), "due": TODAY - timedelta(days=1)}}
        report = analyze({1: task(None, 10), 2: task(None, 20)}, [(2, 1)], approvals, TODAY)
        row, = report["items"]
        self.assertEqual((row["reason"], row["holders"], row["days"], row["approvalOverdueDays"]),
                         ("approval", [7, 8], 4, 1))
        self.assertEqual([p["userId"] for p in report["people"]], [7, 8])

    def test_on_time_work_is_not_listed(self):
        report = analyze({1: task(-3, 10), 2: task(-5, 20), 3: task()}, [(1, 2)], {}, TODAY)
        self.assertEqual(report["items"], [])
        self.assertEqual((report["summary"]["open"], report["summary"]["noDueDate"]), (3, 1))

    def test_no_responsible_and_external_blocker(self):
        report = analyze({1: task(3, 10), 2: task(None, None, in_scope=False)}, [(1, 2)], {}, TODAY)
        self.assertEqual(report["items"][0]["holders"], [])
        self.assertEqual(report["people"], [{"userId": None, "causes": 1, "tasks": 1, "maxDays": 3}])
        self.assertEqual(report["summary"]["open"], 1)

    def test_cycle_does_not_hide_overdue(self):
        report = analyze({1: task(3, 10), 2: task(None, 20)}, [(1, 2), (2, 1)], {}, TODAY)
        self.assertEqual([row["taskId"] for row in report["items"]], [1])


@unittest.skipUnless(base.DB_URL, "SOFT_DELETE_TEST_DB_URL не задан")
class BlockersApiTests(unittest.TestCase):
    setUpClass = classmethod(base.SoftDeleteTests.setUpClass.__func__)
    tearDownClass = classmethod(base.SoftDeleteTests.tearDownClass.__func__)
    setUp = base.SoftDeleteTests.setUp
    make_user = base.SoftDeleteTests.make_user
    make_project = base.SoftDeleteTests.make_project
    make_task = base.SoftDeleteTests.make_task

    def get(self, user, url):
        from flask_jwt_extended import create_access_token

        headers = {"Authorization": f"Bearer {create_access_token(identity=user)}"}
        response = self.client.get(url, headers=headers)
        return response.status_code, response.get_json(silent=True)

    def test_report_for_project_and_parent_task(self):
        m = self.m
        cfo, accountant, approver = (self.make_user(n) for n in ("cfo", "acc", "boss"))
        project, (todo, done) = self.make_project(cfo)
        done.column_type = "finish"
        other, (other_col, _) = self.make_project(accountant)

        closing = self.make_task(project, todo, cfo, "Закрытие")
        step = self.make_task(project, todo, accountant, "Сверка")
        finished = self.make_task(project, done, accountant, "Сделано")
        report_task = self.make_task(project, todo, cfo, "Отчёт")
        secret = self.make_task(other, other_col, accountant, "Чужая")
        waiting_secret = self.make_task(project, todo, cfo, "Ждёт чужую")
        late = date.today() - timedelta(days=2)
        closing.date_to = finished.date_to = waiting_secret.date_to = late
        self.db.session.add_all([
            m.TaskToTaskLinkDbTable(master_task_id=closing.id, slave_task_id=step.id),
            m.TaskToTaskLinkDbTable(master_task_id=closing.id, slave_task_id=finished.id),
            m.TaskDependencyDbTable(blocker_task_id=secret.id, blocked_task_id=waiting_secret.id),
        ])
        self.db.session.flush()
        m.UserTaskLinkDbTable.query.filter_by(task_id=step.id).update({"is_responsible": True})
        approval = m.ApprovalDbTable(task_id=report_task.id, author_id=cfo.id)
        self.db.session.add(approval)
        self.db.session.flush()
        stage = m.ApprovalStageDbTable(
            approval_id=approval.id, status="active", started_at=datetime.now() - timedelta(days=1)
        )
        self.db.session.add(stage)
        self.db.session.flush()
        self.db.session.add(m.ApprovalMemberDbTable(approval_id=approval.id, stage_id=stage.id, user_id=approver.id))
        self.db.session.commit()

        status, body = self.get(cfo, f"/api/blockers_report/{project.id}")
        self.assertEqual(status, 200, body)
        data = body["data"]
        rows = {row["taskId"]: row for row in data["items"]}
        self.assertEqual(set(rows), {step.id, report_task.id, secret.id})
        self.assertEqual((rows[step.id]["holders"], rows[step.id]["waiting"]), ([accountant.id], [closing.id]))
        self.assertEqual(rows[report_task.id]["holders"], [approver.id])
        self.assertEqual(data["tasks"][str(secret.id)], {"id": secret.id, "hidden": True})
        self.assertEqual([item["id"] for item in data["parents"]], [closing.id])

        status, body = self.get(cfo, f"/api/blockers_report/{project.id}?task={closing.id}")
        self.assertEqual((status, [row["taskId"] for row in body["data"]["items"]]), (200, [step.id]))

        self.assertEqual(self.get(approver, f"/api/blockers_report/{project.id}")[0], 403)
        self.assertEqual(self.get(cfo, f"/api/blockers_report/{project.id}?task={secret.id}")[0], 404)


if __name__ == "__main__":
    unittest.main()
