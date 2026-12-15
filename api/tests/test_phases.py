"""Этапы проекта: каскад на подзадачи, фильтр, прогресс, удаление и откат.

Тот же стенд, что у test_soft_delete (пересоздаёт схему public целиком):

    createdb branzy_phases_test
    cd api
    SOFT_DELETE_TEST_DB_URL=postgresql://user@localhost:5432/branzy_phases_test \
        python -m unittest tests.test_phases -v
"""
import unittest

from tests import test_soft_delete as base


@unittest.skipUnless(base.DB_URL, "SOFT_DELETE_TEST_DB_URL не задан")
class PhaseTests(unittest.TestCase):
    setUpClass = classmethod(base.SoftDeleteTests.setUpClass.__func__)
    tearDownClass = classmethod(base.SoftDeleteTests.tearDownClass.__func__)
    setUp = base.SoftDeleteTests.setUp
    make_user = base.SoftDeleteTests.make_user
    make_project = base.SoftDeleteTests.make_project
    make_task = base.SoftDeleteTests.make_task
    restore_user = base.SoftDeleteTests.restore_user

    def make_phase(self, project, name="A"):
        phase = self.m.ProjectPhaseDbTable(project_id=project.id, name=name)
        self.db.session.add(phase)
        self.db.session.flush()
        return phase

    def link(self, parent, child):
        self.db.session.add(
            self.m.TaskToTaskLinkDbTable(master_task_id=parent.id, slave_task_id=child.id)
        )
        self.db.session.flush()

    def test_assign_cascades_only_inside_project(self):
        from services.phases import assign_phase

        user = self.make_user()
        project, (todo, _) = self.make_project(user)
        other, (other_todo, _) = self.make_project(user)
        parent = self.make_task(project, todo, user, "parent")
        child = self.make_task(project, todo, user, "child")
        grandchild = self.make_task(project, todo, user, "grandchild")
        foreign = self.make_task(other, other_todo, user, "foreign")
        self.link(parent, child)
        self.link(child, grandchild)
        self.link(parent, foreign)
        phase = self.make_phase(project)

        changed = assign_phase(project.id, [parent.id], phase.id)

        self.assertEqual(changed, sorted([parent.id, child.id, grandchild.id]))
        self.assertIsNone(foreign.phase_id)

    def test_foreign_phase_is_rejected(self):
        from services.phases import PhaseError, assign_phase

        user = self.make_user()
        project, (todo, _) = self.make_project(user)
        other, _ = self.make_project(user)
        task = self.make_task(project, todo, user)
        with self.assertRaises(PhaseError):
            assign_phase(project.id, [task.id], self.make_phase(other).id)

    def test_progress_filter_delete_and_restore(self):
        from services.phases import assign_phase, load_phases_payload
        from support_functions import create_task_query_filter_from_url

        user = self.make_user()
        project, (todo, done, declined) = self.make_project(user, columns=3)
        done.column_type, declined.column_type = "finish", "decline"
        inside = [self.make_task(project, column, user) for column in (todo, done, declined)]
        outside = self.make_task(project, todo, user, "outside")
        phase = self.make_phase(project)
        assign_phase(project.id, [t.id for t in inside], phase.id)
        self.db.session.commit()

        payload, = load_phases_payload(project.id)
        self.assertEqual((payload["totalTasks"], payload["doneTasks"]), (2, 1))

        def filtered(value):
            query, count = create_task_query_filter_from_url({"phases": value}, project.id)
            self.assertEqual(count, 1)
            return {row[0] for row in query.all()}

        with self.app.test_request_context():
            self.assertEqual(filtered(str(phase.id)), {t.id for t in inside})
            self.assertEqual(filtered("none"), {outside.id})

        self.sd.soft_delete_phase(phase, user.id)
        self.db.session.commit()
        self.assertEqual(load_phases_payload(project.id), [])
        self.assertTrue(all(t.phase_id is None for t in inside))

        self.restore_user(user)
        self.db.session.expire_all()
        self.assertEqual({t.phase_id for t in inside}, {phase.id})
        self.assertIsNone(outside.phase_id)


if __name__ == "__main__":
    unittest.main()
