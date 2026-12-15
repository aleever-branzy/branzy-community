"""Поручения людям вне проекта — через HTTP, на настоящем PostgreSQL.

Стенд как у test_approvals_api; таблицы создаются из SQL-миграций:

    createdb branzy_assignments_test
    cd api
    SOFT_DELETE_TEST_DB_URL=postgresql://user@localhost:5432/branzy_assignments_test \
        python -m unittest tests.test_task_assignments -v
"""
import os
import unittest

from tests import test_approvals_api as approvals
from tests import test_soft_delete as base

MIGRATION = os.path.join(os.path.dirname(base.ROOT), "support_scripts", "old", "2026_12_10_task_assignments.sql")


@unittest.skipUnless(base.DB_URL, "SOFT_DELETE_TEST_DB_URL не задан")
class TaskAssignmentTests(unittest.TestCase):
    tearDownClass = classmethod(base.SoftDeleteTests.tearDownClass.__func__)
    setUp = base.SoftDeleteTests.setUp
    make_user = base.SoftDeleteTests.make_user
    make_project = base.SoftDeleteTests.make_project
    make_task = base.SoftDeleteTests.make_task
    make_message = base.SoftDeleteTests.make_message
    task_chat = base.SoftDeleteTests.task_chat
    world = approvals.ApprovalApiTests.world
    call = approvals.ApprovalApiTests.call

    @classmethod
    def setUpClass(cls):
        approvals.ApprovalApiTests.setUpClass.__func__(cls)
        cls.db.session.execute(cls.db.text("DROP TABLE IF EXISTS task_assignment_db_table CASCADE"))
        cls.db.session.commit()
        with open(MIGRATION, encoding="utf-8") as handle:
            sql = handle.read()
        connection = cls.db.engine.raw_connection()
        try:
            connection.cursor().execute(sql)
            connection.commit()
        finally:
            connection.close()

    def url(self):
        return f"/api/tasks/{self.task.id}/assignment"

    def in_task(self, user):
        return self.m.UserTaskLinkDbTable.query.filter_by(task_id=self.task.id, user_id=user.id).count()

    def test_draft_does_not_add_to_task_and_keeps_one_recipient(self):
        self.world()
        status, data = self.call(self.author, "POST", self.url(), userId=self.spec.id)
        self.assertEqual(status, 200, data)
        self.assertEqual((data["assignment"]["userId"], data["assignment"]["status"]), (self.spec.id, "draft"))
        self.assertEqual(self.in_task(self.spec), 0)

        status, data = self.call(self.author, "POST", self.url(), userId=self.boss.id)
        self.assertEqual(data["assignment"]["userId"], self.boss.id)
        self.assertEqual(self.m.TaskAssignmentDbTable.query.filter_by(task_id=self.task.id).count(), 1)

        status, data = self.call(self.author, "DELETE", self.url())
        self.assertEqual((status, data["assignment"]), (200, None))

    def test_only_colleagues_outside_the_project(self):
        self.world()
        for user, code in ((self.stranger, "unknown_user"), (self.author, "direct_member")):
            status, data = self.call(self.author, "POST", self.url(), userId=user.id)
            self.assertEqual((status, data["message"]), (400, code))
        status, _ = self.call(self.spec, "POST", self.url(), userId=self.boss.id)
        self.assertEqual(status, 403)
        status, _ = self.call(self.spec, "GET", self.url())
        self.assertEqual(status, 403)

    def subtask(self, recipient):
        child = self.make_task(self.project, self.column, self.author, "Creatives")
        self.db.session.add(
            self.m.TaskToTaskLinkDbTable(master_task_id=self.task.id, slave_task_id=child.id)
        )
        self.db.session.commit()
        status, data = self.call(
            self.author, "POST", f"/api/tasks/{child.id}/assignment", userId=recipient.id
        )
        self.assertEqual(status, 200, data)
        return child

    def start(self, *users):
        status, data = self.call(
            self.author, "POST", "/api/approvals/start", taskId=self.task.id,
            stages=[{"days": 2, "userIds": [user.id for user in users]}],
        )
        self.assertEqual(status, 201, data)
        return data["approval"]

    def state(self, task):
        _, data = self.call(self.author, "GET", f"/api/tasks/{task.id}/assignment")
        return data["assignment"]["status"]

    def decide(self, user, approval, decision):
        status, data = self.call(
            user, "POST", f"/api/approvals/{approval['id']}/decide", decision=decision
        )
        self.assertEqual(status, 200, data)

    def test_subtask_assignments_follow_the_approval(self):
        self.world()
        spec_task, helper_task = self.subtask(self.spec), self.subtask(self.helper)
        _, data = self.call(self.author, "GET", f"/api/approvals/task/{self.task.id}/assignments")
        self.assertEqual(
            [item["userId"] for item in data["items"]], [self.spec.id, self.helper.id]
        )

        approval = self.start(self.spec, self.boss)
        # helper в маршрут не взяли — его поручение остаётся черновиком.
        self.assertEqual([item["taskId"] for item in approval["assignments"]], [spec_task.id])
        self.assertEqual((self.state(spec_task), self.state(helper_task)), ("on_approval", "draft"))

        self.decide(self.spec, approval, "approved")
        self.assertEqual(self.state(spec_task), "on_approval")
        self.decide(self.boss, approval, "approved")
        self.assertEqual(self.state(spec_task), "approved")

    def test_subtask_list_shows_planned_recipient_until_accepted(self):
        self.world()
        child = self.subtask(self.spec)

        def planned():
            _, data = self.call(self.author, "GET", f"/api/load_linked_tasks/{self.task.id}")
            return next(item for item in data["tasks"] if item["id"] == child.id)["assignment"]

        self.assertEqual((planned()["userId"], planned()["status"]), (self.spec.id, "draft"))
        approval = self.start(self.spec)
        self.assertEqual(planned()["status"], "on_approval")
        self.decide(self.spec, approval, "approved")
        self.send(self.author, approval)
        self.assertEqual(planned()["status"], "sent")
        status, data = self.accept(self.spec, child, projectId=self.own_board(self.spec).id)
        self.assertEqual(status, 200, data)
        self.assertIsNone(planned())

    def test_subtask_list_gives_dependencies_to_author_and_approver(self):
        self.world()
        first, second = self.subtask(self.spec), self.subtask(self.spec)
        self.db.session.add(
            self.m.TaskDependencyDbTable(blocker_task_id=first.id, blocked_task_id=second.id)
        )
        self.db.session.commit()
        self.start(self.spec)

        for user in (self.author, self.spec):
            status, data = self.call(user, "GET", f"/api/load_linked_tasks/{self.task.id}")
            self.assertEqual(status, 200, data)
            self.assertEqual(
                [(item["blockedId"], item["blocker"]["id"]) for item in data["dependencies"]],
                [(second.id, first.id)],
            )

    def test_rejection_returns_to_draft_and_resend_takes_it_again(self):
        self.world()
        child = self.subtask(self.spec)
        approval = self.start(self.spec)
        self.decide(self.spec, approval, "rejected")
        self.assertEqual(self.state(child), "draft")
        status, data = self.call(self.author, "POST", f"/api/approvals/{approval['id']}/resend")
        self.assertEqual(status, 200, data)
        self.assertEqual(self.state(child), "on_approval")

    def test_assignment_is_locked_during_approval(self):
        self.world()
        self.call(self.author, "POST", self.url(), userId=self.spec.id)
        self.start(self.spec)
        for method, body in (("POST", {"userId": self.boss.id}), ("DELETE", {})):
            status, data = self.call(self.author, method, self.url(), **body)
            self.assertEqual((status, data["message"]), (409, "locked"))

    def test_outsider_cannot_be_added_directly(self):
        self.world()
        body = {"projectId": self.project.id, "taskId": self.task.id, "userId": self.spec.id}
        status, data = self.call(self.author, "POST", "/api/add_subscriber", **body)
        self.assertEqual((status, data["message"]), (403, "needs_approval"))
        self.assertEqual(self.in_task(self.spec), 0)

    def send(self, user, approval):
        return self.call(user, "POST", f"/api/approvals/{approval['id']}/send_assignments")

    def test_send_only_by_author_after_whole_approval_and_only_once(self):
        self.world()
        child = self.subtask(self.spec)
        approval = self.start(self.spec, self.boss)
        self.decide(self.spec, approval, "approved")
        status, data = self.send(self.author, approval)
        self.assertEqual((status, data["message"]), (409, "not_approved"))
        self.decide(self.boss, approval, "approved")
        status, data = self.send(self.spec, approval)
        self.assertEqual((status, data["message"]), (409, "author_only"))

        _, data = self.call(self.author, "GET", f"/api/approvals/task/{self.task.id}")
        self.assertTrue(data["approval"]["my"]["canSendAssignments"])
        self.events.clear()
        status, data = self.send(self.author, approval)
        self.assertEqual(status, 200, data)
        self.assertFalse(data["approval"]["my"]["canSendAssignments"])
        self.assertEqual(self.state(child), "sent")
        self.assertEqual(
            [(e["type"], e["user_id"], e["task_id"]) for e in self.events],
            [("assignment", self.spec.id, child.id)],
        )
        # Задача остаётся в проекте автора, пока исполнитель её не принял.
        self.db.session.refresh(child)
        self.assertEqual(child.project_id, self.project.id)

        self.events.clear()
        status, _ = self.send(self.author, approval)
        self.assertEqual((status, self.events), (200, []))
        status, data = self.call(self.author, "DELETE", f"/api/tasks/{child.id}/assignment")
        self.assertEqual((status, data["message"]), (409, "locked"))

    def sent_to_spec(self):
        child = self.subtask(self.spec)
        approval = self.start(self.spec)
        self.decide(self.spec, approval, "approved")
        status, data = self.send(self.author, approval)
        self.assertEqual(status, 200, data)
        return child, approval

    def incoming(self, user):
        status, data = self.call(user, "GET", "/api/assignments")
        self.assertEqual(status, 200, data)
        return data["items"]

    def linked(self, task, user):
        return self.m.UserTaskLinkDbTable.query.filter_by(task_id=task.id, user_id=user.id).count()

    def test_recipient_sees_sent_assignment_and_can_open_and_discuss_it(self):
        self.world()
        child, _ = self.sent_to_spec()
        items = [item for item in self.incoming(self.spec) if item["taskId"] == child.id]
        self.assertEqual(
            [(item["taskName"], item["parentNames"]) for item in items], [("Creatives", ["Release"])]
        )
        self.assertEqual(self.linked(child, self.spec), 1)
        status, data = self.call(self.spec, "GET", f"/api/load_task_meta/{child.id}")
        self.assertEqual(status, 200, data)
        status, _ = self.call(self.spec, "GET", f"/api/load_chat_messages/{child.id}")
        self.assertEqual(status, 200)

    def test_return_requires_comment_and_removes_access_to_edit_the_list(self):
        self.world()
        child, approval = self.sent_to_spec()
        assignment_id = self.m.TaskAssignmentDbTable.query.filter_by(task_id=child.id).one().id
        url = f"/api/assignments/{assignment_id}/return"
        status, data = self.call(self.spec, "POST", url, comment="  ")
        self.assertEqual((status, data["message"]), (400, "empty_comment"))
        status, _ = self.call(self.boss, "POST", url, comment="not mine")
        self.assertEqual(status, 404)

        status, data = self.call(self.spec, "POST", url, comment="Too early")
        self.assertEqual(status, 200, data)
        self.assertNotIn(child.id, [item["taskId"] for item in self.incoming(self.spec)])
        self.assertEqual(self.linked(child, self.spec), 0)
        _, data = self.call(self.author, "GET", f"/api/tasks/{child.id}/assignment")
        self.assertEqual(
            (data["assignment"]["status"], data["assignment"]["returnComment"]), ("returned", "Too early")
        )
        # Поправил и отправил снова — без нового согласования.
        status, data = self.send(self.author, approval)
        self.assertEqual((status, self.state(child)), (200, "sent"))

    def test_leaving_is_replaced_by_return_and_removal_cancels(self):
        self.world()
        child, _ = self.sent_to_spec()
        body = {"projectId": self.project.id, "taskId": child.id, "userId": self.spec.id}
        status, data = self.call(self.spec, "POST", "/api/remove_subscriber", **body)
        self.assertEqual((status, data["message"]), (409, "return_instead"))
        status, data = self.call(self.author, "POST", "/api/remove_subscriber", **body)
        self.assertEqual(status, 200, data)
        self.assertNotIn(child.id, [item["taskId"] for item in self.incoming(self.spec)])

    def own_board(self, user):
        project, (column, _) = self.make_project(user)
        link = self.m.UserProjectLinkDbTable.query.filter_by(project_id=project.id, user_id=user.id).one()
        link.p_create_task = True
        self.db.session.commit()
        return project

    def accept(self, user, task, **body):
        assignment = self.m.TaskAssignmentDbTable.query.filter_by(task_id=task.id).one()
        return self.call(user, "POST", f"/api/assignments/{assignment.id}/accept", **body)

    def test_accept_moves_task_with_subtasks_and_keeps_author_without_board(self):
        self.world()
        child = self.subtask(self.spec)
        nested = self.make_task(self.project, self.column, self.author, "Banner")
        foreign = self.make_task(self.project, self.column, self.author, "Budget")
        for slave in (nested, foreign):
            self.db.session.add(self.m.TaskToTaskLinkDbTable(master_task_id=child.id, slave_task_id=slave.id))
        self.db.session.commit()
        self.call(self.author, "POST", f"/api/tasks/{foreign.id}/assignment", userId=self.boss.id)
        approval = self.start(self.spec, self.boss)
        self.decide(self.spec, approval, "approved")
        self.decide(self.boss, approval, "approved")
        self.send(self.author, approval)
        board = self.own_board(self.spec)
        self.db.session.add(
            self.m.UserProjectLinkDbTable(project_id=board.id, user_id=self.helper.id)
        )
        self.db.session.commit()

        status, data = self.accept(self.spec, child, projectId=self.project.id)
        self.assertEqual(status, 403, data)
        status, data = self.accept(self.spec, child, projectId=board.id, responsibleId=self.boss.id)
        self.assertEqual((status, data["message"]), (400, "unknown_user"))
        status, data = self.accept(self.spec, child, projectId=board.id, responsibleId=self.helper.id)
        self.assertEqual(status, 200, data)

        for task in (child, nested, foreign, self.task):
            self.db.session.refresh(task)
        self.assertEqual(
            (child.project_id, nested.project_id, foreign.project_id, self.task.project_id),
            (board.id, board.id, self.project.id, self.project.id),
        )
        # Связь с главной задачей на месте.
        self.assertEqual(
            self.m.TaskToTaskLinkDbTable.query.filter_by(slave_task_id=child.id).count(), 1
        )
        links = {
            link.user_id: link
            for link in self.m.UserTaskLinkDbTable.query.filter_by(task_id=child.id, active=True)
        }
        self.assertTrue({self.author.id, self.spec.id, self.helper.id} <= set(links))
        self.assertEqual([uid for uid, link in links.items() if link.is_responsible], [self.helper.id])
        self.assertNotIn(child.id, [item["taskId"] for item in self.incoming(self.spec)])
        status, _ = self.call(self.author, "GET", f"/api/load_task_meta/{child.id}")
        self.assertEqual(status, 200)
        self.assertEqual(
            self.m.UserProjectLinkDbTable.query.filter_by(project_id=board.id, user_id=self.author.id).count(), 0
        )
        status, data = self.accept(self.spec, child, projectId=board.id)
        self.assertEqual((status, data["message"]), (409, "not_sent"))
