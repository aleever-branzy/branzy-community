"""Что переносится в следующий экземпляр повторяющейся задачи — на настоящем PostgreSQL.

Стенд как у test_soft_delete:

    createdb branzy_recurrence_test
    cd api
    SOFT_DELETE_TEST_DB_URL=postgresql://user@localhost:5432/branzy_recurrence_test \
        python -m unittest tests.test_task_recurrence_db -v
"""
import json
import os
import tempfile
import unittest
from datetime import date, timedelta

from tests import test_soft_delete as base


@unittest.skipUnless(base.DB_URL, "SOFT_DELETE_TEST_DB_URL не задан")
class RecurrenceCopyTests(unittest.TestCase):
    setUpClass = classmethod(base.SoftDeleteTests.setUpClass.__func__)
    tearDownClass = classmethod(base.SoftDeleteTests.tearDownClass.__func__)
    setUp = base.SoftDeleteTests.setUp
    make_user = base.SoftDeleteTests.make_user
    make_project = base.SoftDeleteTests.make_project
    make_task = base.SoftDeleteTests.make_task

    def link(self, parent, child):
        self.db.session.add(self.m.TaskToTaskLinkDbTable(master_task_id=parent.id, slave_task_id=child.id))

    def children(self, task_id):
        rows = self.m.TaskToTaskLinkDbTable.query.filter_by(master_task_id=task_id).order_by(
            self.m.TaskToTaskLinkDbTable.id
        )
        return [self.db.session.get(self.m.TaskDbTable, row.slave_task_id) for row in rows]

    def people(self, task_id):
        links = self.m.UserTaskLinkDbTable.query.filter_by(task_id=task_id)
        return {link.user_id: bool(link.is_responsible) for link in links}

    def test_whole_cycle_is_copied(self):
        from services import task_recurrence
        from services.task_documents import create_document, ensure_main_document, list_documents

        m = self.m
        closer, owner = self.make_user("closer"), self.make_user("owner")
        project, (todo, done) = self.make_project(closer)
        done.column_type = "finish"
        self.db.session.add(m.UserProjectLinkDbTable(user_id=owner.id, project_id=project.id))

        due = date.today() + timedelta(days=5)
        root = self.make_task(project, done, closer, "Закрытие месяца")
        root.date_to, root.recurrence = due, {"freq": "daily", "interval": 30}
        step = self.make_task(project, done, owner, "Сверка")
        step.date_to = due - timedelta(days=3)
        nested = self.make_task(project, done, owner, "Выписки")
        report = self.make_task(project, done, owner, "Отчёт")
        outside = self.make_task(project, todo, owner, "Вне цикла")
        self.link(root, step)
        self.link(root, report)
        self.link(step, nested)
        self.db.session.flush()
        m.UserTaskLinkDbTable.query.filter_by(task_id=step.id, user_id=owner.id).update({"is_responsible": True})

        main = ensure_main_document(step.id, owner.id, html='<li data-checked="true">x</li>')
        main.content_json = '{"version":1,"blocks":[{"type":"to_do","checked":true}]}'
        extra = create_document(step.id, "Решение", owner.id)
        extra.description = "<p>итог декабря</p>"

        field = m.CustomFieldDbTable(project_id=project.id, name="Счёт", type="text")
        label = m.LabelsDbTable(project_id=project.id, name="Финансы")
        self.db.session.add_all([field, label])
        self.db.session.flush()
        self.db.session.add_all([
            m.TaskCustomFieldValueDbTable(task_id=step.id, field_id=field.id, value_text="40702"),
            m.TaskLabelLinkDbTable(task_id=step.id, label_id=label.id),
            m.TaskDependencyDbTable(blocker_task_id=step.id, blocked_task_id=report.id),
            m.TaskDependencyDbTable(blocker_task_id=outside.id, blocked_task_id=report.id),
        ])
        # Файл, вложенный в описание: у копии должен быть свой.
        files_dir = tempfile.mkdtemp()
        self.app.config.update(TASK_FILES=files_dir, TASK_THUMBS=tempfile.mkdtemp())
        with open(os.path.join(files_dir, "old.pdf"), "wb") as handle:
            handle.write(b"template")
        attached = m.FileDbTable(
            name="Шаблон.pdf", public_file_name="old.pdf", thumb_name="pdf.png",
            source="task", source_id=step.id,
        )
        self.db.session.add(attached)
        self.db.session.flush()
        url = f"/api/download_file/{attached.id}"
        main.description += f'<a href="{url}">Шаблон</a>'
        main.content_json = json.dumps({"version": 1, "blocks": [
            {"type": "to_do", "checked": True},
            {"type": "attachment", "fileId": attached.id, "url": url},
        ]})
        self.db.session.commit()

        with self.app.test_request_context():
            socket_data = task_recurrence.spawn_next_occurrence(root.id, closer.id)

        new_root = self.db.session.get(m.TaskDbTable, socket_data["taskObj"]["id"])
        self.assertEqual(new_root.date_to, due + timedelta(days=30))
        self.assertIsNone(new_root.date_from)
        self.assertEqual(new_root.column_id, todo.id)
        self.assertEqual(len(socket_data["subtasks"]), 3)

        new_step, new_report = self.children(new_root.id)
        self.assertEqual((new_step.name, new_report.name), ("Сверка", "Отчёт"))
        self.assertEqual(new_step.date_to, step.date_to + timedelta(days=30))
        self.assertIsNone(new_report.date_to)
        self.assertEqual(self.people(new_step.id), {owner.id: True})
        self.assertEqual([item.name for item in self.children(new_step.id)], ["Выписки"])
        self.assertEqual([item.name for item in new_step.labels], ["Финансы"])
        value = m.TaskCustomFieldValueDbTable.query.filter_by(task_id=new_step.id).one()
        self.assertEqual(value.value_text, "40702")

        # Решение прошлого цикла лежит в дополнительном документе и не переезжает.
        new_main, = list_documents(new_step.id)
        self.assertIn('data-checked="false"', new_main.description)
        self.assertIn('"checked": false', new_main.content_json)

        new_file = m.FileDbTable.query.filter_by(source="task", source_id=new_step.id).one()
        new_url = f"/api/download_file/{new_file.id}"
        self.assertIn(new_url, new_main.description)
        block = json.loads(new_main.content_json)["blocks"][1]
        self.assertEqual((block["fileId"], block["url"]), (new_file.id, new_url))
        with open(os.path.join(files_dir, new_file.public_file_name), "rb") as handle:
            self.assertEqual(handle.read(), b"template")

        blockers = m.TaskDependencyDbTable.query.filter_by(blocked_task_id=new_report.id).all()
        self.assertEqual([row.blocker_task_id for row in blockers], [new_step.id])

        # Повторный вызов копию не плодит.
        with self.app.test_request_context():
            self.assertIsNone(task_recurrence.spawn_next_occurrence(root.id, closer.id))


if __name__ == "__main__":
    unittest.main()
