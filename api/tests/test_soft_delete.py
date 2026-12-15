"""Мягкое удаление, откат и физическая чистка — на настоящем PostgreSQL.

Запуск (нужна ОТДЕЛЬНАЯ пустая база: тест пересоздаёт схему public целиком):

    createdb branzy_softdelete_test
    cd branzy_api
    SOFT_DELETE_TEST_DB_URL=postgresql://user@localhost:5432/branzy_softdelete_test \
        python -m unittest tests.test_soft_delete -v

Без SOFT_DELETE_TEST_DB_URL тесты пропускаются — они никогда не должны
попасть на рабочую базу.
"""
import importlib.util
import logging
import os
import sys
import tempfile
import types
import unittest
import warnings
from datetime import datetime, timedelta

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE_DIR = os.path.join(ROOT, "BaseFlaskApp")
SCHEDULER_DIR = os.path.join(ROOT, "SchedulerFlaskApp")

DB_URL = os.environ.get("SOFT_DELETE_TEST_DB_URL")


def _load_purge_module(db):
    """purge.py живёт в шедулере и берёт `db`/`log` из его пакетов. Подставляем
    вместо них базовые, чтобы прогнать тот же код на той же тестовой базе."""
    shim_config = types.ModuleType("db_config.config")
    shim_config.db = db
    shim_ext = types.ModuleType("extensions")
    shim_ext.log = logging.getLogger("purge-test")
    saved = {name: sys.modules.get(name) for name in ("db_config.config", "extensions")}
    sys.modules["db_config.config"] = shim_config
    sys.modules["extensions"] = shim_ext
    try:
        spec = importlib.util.spec_from_file_location(
            "scheduler_purge", os.path.join(SCHEDULER_DIR, "purge.py")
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


@unittest.skipUnless(DB_URL, "SOFT_DELETE_TEST_DB_URL не задан")
class SoftDeleteTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        warnings.filterwarnings("ignore")
        if "test" not in DB_URL.rsplit("/", 1)[-1]:
            raise RuntimeError("The test database name must contain 'test'")
        os.environ["SQLALCHEMY_DATABASE_URI"] = DB_URL
        os.environ.setdefault("BASE_FLASK_APP_SECRET", "t" * 40)
        sys.path.insert(0, BASE_DIR)

        from routes import app
        from db_config import config as models
        from services import deletion_restore, soft_delete
        from routes.api import chat_helpers

        cls.app = app
        cls.m = models
        cls.db = models.db
        cls.sd = soft_delete
        cls.restore = deletion_restore
        cls.chat_helpers = chat_helpers
        cls.purge = _load_purge_module(models.db)
        cls.ctx = app.app_context()
        cls.ctx.push()
        # drop_all() спотыкается о давний цикл FK (chat/messages/user/company),
        # поэтому чистим схему целиком — база тестовая, имя проверено выше.
        cls.db.session.execute(cls.db.text("DROP SCHEMA public CASCADE"))
        cls.db.session.execute(cls.db.text("CREATE SCHEMA public"))
        cls.db.session.commit()
        cls.db.create_all()

        # Kafka, сокеты и письма в тестах не нужны: события уходят в никуда.
        deletion_restore._safe_kafka_send = lambda *a, **k: None
        import support_functions
        from routes.api import (
            message_routes,
            project_routes, task_mutation_routes,
        )
        from routes.sockets import socketio
        cls.kafka = []
        soft_delete._safe_kafka_send = lambda topic, value: cls.kafka.append((topic, value))
        for module in (support_functions,
                       message_routes, project_routes, task_mutation_routes):
            if hasattr(module, "_safe_kafka_send"):
                module._safe_kafka_send = lambda *a, **k: None
        socketio.emit = lambda *a, **k: None
        cls.client = app.test_client()

    @classmethod
    def tearDownClass(cls):
        cls.db.session.remove()
        cls.ctx.pop()

    def setUp(self):
        self.db.session.rollback()
        # Журнал общий на всю базу: без очистки чистка одного теста подхватила
        # бы записи соседних.
        self.db.session.execute(self.db.text("DELETE FROM deletion_log"))
        self.db.session.commit()
        self._seq = getattr(SoftDeleteTests, "_counter", 0) + 1
        SoftDeleteTests._counter = self._seq

    # ------------------------------------------------------------------ фабрики

    def make_user(self, name="u"):
        m = self.m
        user = m.UserDbTable(first_name=name, email=f"{name}{self._seq}@t.test", email_verified=True)
        self.db.session.add(user)
        self.db.session.flush()
        return user

    def make_project(self, owner, columns=2):
        m = self.m
        project = m.ProjectDbTable(owner_id=owner.id, name="P")
        self.db.session.add(project)
        self.db.session.flush()
        self.db.session.add(m.UserProjectLinkDbTable(user_id=owner.id, project_id=project.id))
        cols = []
        for i in range(columns):
            col = m.ColumnDbTable(project_id=project.id, name=f"c{i}", order_id=i, sort_array="")
            self.db.session.add(col)
            cols.append(col)
        self.db.session.flush()
        return project, cols

    def make_task(self, project, column, owner, name="t"):
        m = self.m
        task = m.TaskDbTable(
            project_id=project.id, column_id=column.id, name=name,
            date_of_last_shift=datetime.utcnow().date(),
        )
        self.db.session.add(task)
        self.db.session.flush()
        column.sort_array = (column.sort_array + f" {task.id}").strip()
        self.db.session.add(m.UserTaskLinkDbTable(user_id=owner.id, project_id=project.id, task_id=task.id))
        self.chat_helpers.ensure_task_chat(task.id, commit=False)
        self.db.session.flush()
        return task

    def task_chat(self, task):
        return self.chat_helpers.get_task_internal_chat(task.id)

    def make_message(self, chat, user, text="hi"):
        m = self.m
        msg = m.MessagesDbTable(
            chat_id=chat.id, user_id=user.id, message=text,
            registration_datetime=datetime.utcnow(), deleted=False,
        )
        self.db.session.add(msg)
        self.db.session.flush()
        chat.last_message_id = msg.id
        chat.last_message_datetime = msg.registration_datetime
        return msg

    def log_rows(self, **filters):
        return self.m.DeletionLogDbTable.query.filter_by(**filters).order_by(self.m.DeletionLogDbTable.id).all()

    def restore_user(self, user, dry_run=False, types=None):
        today = datetime.utcnow().date()
        return self.restore.restore_user_deletions(
            user.id, today - timedelta(days=1), today, entity_types=types, dry_run=dry_run
        )

    # ------------------------------------------------------------------- задачи

    def test_task_delete_hides_task_cleans_sort_array_and_logs(self):
        u = self.make_user()
        p, (c0, c1) = self.make_project(u)
        t1, t2, t3 = (self.make_task(p, c0, u, n) for n in "abc")
        chat = self.task_chat(t2)

        self.assertTrue(self.sd.soft_delete_task(t2, u.id))
        self.db.session.flush()

        self.assertTrue(t2.deleted)
        self.assertEqual(c0.sort_array.split(), [str(t1.id), str(t3.id)])
        self.assertTrue(self.m.ChatDbTable.query.get(chat.id).deleted)
        task_row, = self.log_rows(entity_type="task", entity_id=t2.id)
        self.assertEqual((task_row.cause, task_row.deleted_by, task_row.status), ("direct", u.id, "deleted"))
        self.assertEqual(task_row.meta["index"], 1)
        chat_row, = self.log_rows(entity_type="chat", entity_id=chat.id)
        self.assertEqual((chat_row.cause, chat_row.root_type, chat_row.root_id, chat_row.batch_id),
                         ("cascade", "task", t2.id, task_row.batch_id))
        # повторное удаление ничего не пишет
        self.assertFalse(self.sd.soft_delete_task(t2, u.id))
        self.assertEqual(len(self.log_rows(entity_type="task", entity_id=t2.id)), 1)

    def test_task_delete_kills_public_link(self):
        u = self.make_user()
        p, (c0, _) = self.make_project(u)
        t = self.make_task(p, c0, u)
        t.public_name = "tok" * 5
        self.sd.soft_delete_task(t, u.id)
        self.assertIsNone(t.public_name)

    def test_task_restore_returns_position_and_chat(self):
        u = self.make_user()
        p, (c0, _) = self.make_project(u)
        t1, t2, t3 = (self.make_task(p, c0, u, n) for n in "abc")
        chat = self.task_chat(t2)
        self.sd.soft_delete_task(t2, u.id)
        self.db.session.commit()

        result = self.restore_user(u)

        self.assertEqual((result["batches"], result["restored"], result["skipped"]), (1, 2, 0))
        self.db.session.refresh(t2)
        self.db.session.refresh(c0)
        self.assertFalse(t2.deleted)
        self.assertEqual(c0.sort_array.split(), [str(t1.id), str(t2.id), str(t3.id)])
        self.assertFalse(self.m.ChatDbTable.query.get(chat.id).deleted)
        self.assertEqual({r.status for r in self.log_rows(batch_id=self.log_rows(entity_type="task", entity_id=t2.id)[0].batch_id)}, {"restored"})

    def test_dry_run_changes_nothing(self):
        u = self.make_user()
        p, (c0, _) = self.make_project(u)
        t = self.make_task(p, c0, u)
        self.sd.soft_delete_task(t, u.id)
        self.db.session.commit()

        result = self.restore_user(u, dry_run=True)

        self.assertEqual(result["restored"], 2)
        self.db.session.refresh(t)
        self.assertTrue(t.deleted)
        self.assertEqual(self.log_rows(entity_type="task", entity_id=t.id)[0].status, "deleted")

    def test_restore_only_touches_requested_user(self):
        owner = self.make_user("owner")
        leaver = self.make_user("leaver")
        p, (c0, _) = self.make_project(owner)
        mine = self.make_task(p, c0, owner, "mine")
        theirs = self.make_task(p, c0, owner, "theirs")
        self.sd.soft_delete_task(mine, owner.id)
        self.sd.soft_delete_task(theirs, leaver.id)
        self.db.session.commit()

        self.restore_user(leaver)

        self.db.session.refresh(mine)
        self.db.session.refresh(theirs)
        self.assertTrue(mine.deleted)
        self.assertFalse(theirs.deleted)

    def test_restore_respects_period(self):
        u = self.make_user()
        p, (c0, _) = self.make_project(u)
        t = self.make_task(p, c0, u)
        self.sd.soft_delete_task(t, u.id, when=datetime.utcnow() - timedelta(days=10))
        self.db.session.commit()

        result = self.restore_user(u)  # вчера..сегодня — десятидневное удаление не попадает

        self.assertEqual(result["batches"], 0)
        self.db.session.refresh(t)
        self.assertTrue(t.deleted)

    def test_task_restore_skipped_when_project_deleted(self):
        u = self.make_user()
        p, (c0, _) = self.make_project(u)
        t = self.make_task(p, c0, u)
        self.sd.soft_delete_task(t, u.id)
        p.deleted = True
        self.db.session.commit()

        result = self.restore_user(u, types=["task"])

        self.assertEqual(result["restored"], 0)
        reasons = {e["reason"] for r in result["reports"] for e in r["entries"]}
        self.assertIn("project_deleted", reasons)
        self.db.session.refresh(t)
        self.assertTrue(t.deleted)

    def test_task_restore_falls_back_when_column_gone(self):
        u = self.make_user()
        p, (c0, c1) = self.make_project(u)
        t = self.make_task(p, c1, u)
        self.sd.soft_delete_task(t, u.id)
        c1.is_deleted = True
        self.db.session.commit()

        self.restore_user(u)

        self.db.session.refresh(t)
        self.assertFalse(t.deleted)
        self.assertEqual(t.column_id, c0.id)
        self.assertIn(str(t.id), c0.sort_array.split())

    # ------------------------------------------------------------------ колонки

    def test_empty_column_delete_and_restore(self):
        u = self.make_user()
        p, (c0, c1) = self.make_project(u)

        self.assertTrue(self.sd.soft_delete_column(c1, u.id))
        self.assertFalse(self.sd.soft_delete_column(c1, u.id))  # идемпотентно
        self.db.session.commit()
        self.assertTrue(c1.is_deleted)
        row, = self.log_rows(entity_type="column", entity_id=c1.id)
        self.assertEqual((row.deleted_by, row.cause, row.status), (u.id, "direct", "deleted"))

        result = self.restore_user(u)

        self.assertEqual((result["restored"], result["skipped"]), (1, 0))
        self.db.session.refresh(c1)
        self.assertFalse(c1.is_deleted)

    # ---------------------------------------------------------------- сообщения

    def test_message_delete_and_restore_recomputes_last_message(self):
        u = self.make_user()
        p, (c0, _) = self.make_project(u)
        t = self.make_task(p, c0, u)
        chat = self.task_chat(t)
        first = self.make_message(chat, u, "first")
        second = self.make_message(chat, u, "second")

        self.assertTrue(self.sd.soft_delete_message(second, u.id, project_id=p.id))
        self.assertFalse(self.sd.soft_delete_message(second, u.id))
        self.db.session.commit()
        self.assertTrue(second.deleted)

        self.restore_user(u)

        self.db.session.refresh(second)
        self.db.session.refresh(chat)
        self.assertFalse(second.deleted)
        self.assertEqual(chat.last_message_id, second.id)
        self.assertFalse(first.deleted)

    def test_message_restore_skipped_when_chat_deleted(self):
        u = self.make_user()
        p, (c0, _) = self.make_project(u)
        t = self.make_task(p, c0, u)
        chat = self.task_chat(t)
        msg = self.make_message(chat, u)
        self.sd.soft_delete_message(msg, u.id)
        chat.deleted = True
        self.db.session.commit()

        result = self.restore_user(u)

        self.assertEqual(result["restored"], 0)
        self.assertIn("chat_deleted", {e["reason"] for r in result["reports"] for e in r["entries"]})

    def test_reply_keeps_answer_id_to_deleted_parent(self):
        u = self.make_user()
        p, (c0, _) = self.make_project(u)
        chat = self.task_chat(self.make_task(p, c0, u))
        parent = self.make_message(chat, u, "parent")
        reply = self.make_message(chat, u, "reply")
        reply.answer_id = parent.id
        self.sd.soft_delete_message(parent, u.id)
        self.db.session.commit()
        self.db.session.refresh(reply)
        self.assertEqual(reply.answer_id, parent.id)

    # ------------------------------------------------------------------- встречи

    def test_project_restore_brings_members_and_task_links_back(self):
        m = self.m
        owner = self.make_user("owner")
        member = self.make_user("member")
        p, (c0, _) = self.make_project(owner)
        self.db.session.add(m.UserProjectLinkDbTable(user_id=member.id, project_id=p.id))
        t = self.make_task(p, c0, owner)
        self.db.session.commit()

        self.sd.soft_delete_project(p, owner.id)
        # то, что делает эндпоинт delete_project после пометки
        m.UserTaskLinkDbTable.query.filter_by(project_id=p.id).update({"active": False})
        m.UserProjectLinkDbTable.query.filter_by(project_id=p.id).delete()
        self.db.session.commit()
        self.assertEqual(m.UserProjectLinkDbTable.query.filter_by(project_id=p.id).count(), 0)

        self.restore_user(owner)

        self.db.session.refresh(p)
        self.assertFalse(p.deleted)
        self.assertEqual(
            {l.user_id for l in m.UserProjectLinkDbTable.query.filter_by(project_id=p.id)},
            {owner.id, member.id},
        )
        self.assertTrue(all(l.active for l in m.UserTaskLinkDbTable.query.filter_by(task_id=t.id)))

    # ------------------------------------------------- отображение через эндпоинты

    def http(self, user, method, url, **kwargs):
        from flask_jwt_extended import create_access_token

        token = create_access_token(identity=user)
        response = getattr(self.client, method)(
            url, headers={"Authorization": f"Bearer {token}"}, **kwargs
        )
        self.db.session.rollback()  # эндпоинт работал в своей транзакции
        return response

    def json_of(self, response):
        return response.get_json(silent=True)

    def test_http_deleted_task_disappears_from_board_column_and_card(self):
        u = self.make_user()
        p, (c0, _) = self.make_project(u)
        t1, t2 = self.make_task(p, c0, u, "stay"), self.make_task(p, c0, u, "gone")
        self.db.session.commit()
        pid, cid, gone, stay = p.id, c0.id, t2.id, t1.id

        self.assertEqual(self.http(u, "get", f"/api/load_task/{gone}").status_code, 200)
        r = self.http(u, "post", "/api/delete_task", json={"projectId": pid, "taskId": gone})
        self.assertEqual(r.status_code, 200, r.get_data(as_text=True))

        board = self.http(u, "get", f"/api/load_data_for_board/{pid}")
        self.assertEqual(board.status_code, 200)
        text = board.get_data(as_text=True)
        self.assertIn('"stay"', text)
        self.assertNotIn('"gone"', text)

        page = self.http(u, "get", f"/api/load_column_page/{pid}/{cid}/0")
        self.assertEqual(page.status_code, 200, page.get_data(as_text=True))
        self.assertIn('"stay"', page.get_data(as_text=True))
        self.assertNotIn('"gone"', page.get_data(as_text=True))

        card = self.http(u, "get", f"/api/load_task/{gone}")
        self.assertNotEqual(card.status_code, 200, card.get_data(as_text=True))
        meta = self.http(u, "get", f"/api/load_task_meta/{gone}")
        self.assertNotEqual(meta.status_code, 200)
        self.assertEqual(self.http(u, "get", f"/api/load_task/{stay}").status_code, 200)

        # повторный запрос идемпотентен
        again = self.http(u, "post", "/api/delete_task", json={"projectId": pid, "taskId": gone})
        self.assertEqual(again.status_code, 200)
        self.assertEqual(len(self.log_rows(entity_type="task", entity_id=gone)), 1)

    def test_http_public_task_link_stops_working(self):
        u = self.make_user()
        p, (c0, _) = self.make_project(u)
        t = self.make_task(p, c0, u)
        t.public_name = "publictoken" * 2
        self.db.session.commit()
        token, pid, tid = t.public_name, p.id, t.id

        self.assertEqual(self.client.get(f"/api/public/task/{token}").status_code, 200)
        self.http(u, "post", "/api/delete_task", json={"projectId": pid, "taskId": tid})
        self.assertNotEqual(self.client.get(f"/api/public/task/{token}").status_code, 200)

    def test_http_delete_multiple_tasks_is_one_batch(self):
        u = self.make_user()
        p, (c0, _) = self.make_project(u)
        ts = [self.make_task(p, c0, u, n) for n in "abc"]
        self.db.session.commit()
        ids = [t.id for t in ts]

        r = self.http(u, "post", "/api/delete_multiple_tasks",
                      json={"projectId": p.id, "taskIds": ids})
        self.assertEqual(r.status_code, 200, r.get_data(as_text=True))
        rows = [x for x in self.log_rows(entity_type="task") if x.entity_id in ids]
        self.assertEqual(len(rows), 3)
        self.assertEqual(len({x.batch_id for x in rows}), 1)

    def test_http_remove_column_refused_while_it_has_tasks(self):
        u = self.make_user()
        p, (c0, c1) = self.make_project(u)
        t = self.make_task(p, c1, u, "incol")
        self.db.session.commit()
        cid, tid = c1.id, t.id

        r = self.http(u, "post", "/api/remove_column", json={"columnId": cid})

        self.assertEqual(r.status_code, 400, r.get_data(as_text=True))
        body = self.json_of(r)
        self.assertEqual((body["error"], body["tasksCount"]), ("column_not_empty", 1))
        self.assertFalse(self.m.ColumnDbTable.query.get(cid).is_deleted)
        self.assertFalse(self.m.TaskDbTable.query.get(tid).deleted)
        self.assertEqual(self.log_rows(entity_type="column", entity_id=cid), [])

    def test_http_remove_column_allowed_once_tasks_are_deleted(self):
        u = self.make_user()
        p, (c0, c1) = self.make_project(u)
        t = self.make_task(p, c1, u, "incol")
        self.db.session.commit()
        cid, pid, tid = c1.id, p.id, t.id

        self.http(u, "post", "/api/delete_task", json={"projectId": pid, "taskId": tid})
        r = self.http(u, "post", "/api/remove_column", json={"columnId": cid})

        self.assertEqual(r.status_code, 200, r.get_data(as_text=True))
        self.assertTrue(self.m.ColumnDbTable.query.get(cid).is_deleted)
        # повторное удаление идемпотентно
        again = self.http(u, "post", "/api/remove_column", json={"columnId": cid})
        self.assertEqual(again.status_code, 200)
        self.assertEqual(len(self.log_rows(entity_type="column", entity_id=cid)), 1)

    def test_http_remove_empty_column_hides_it_from_board(self):
        u = self.make_user()
        p, (c0, c1) = self.make_project(u)
        self.db.session.commit()
        cid, pid = c1.id, p.id

        r = self.http(u, "post", "/api/remove_column", json={"columnId": cid})

        self.assertEqual(r.status_code, 200, r.get_data(as_text=True))
        board = self.http(u, "get", f"/api/load_data_for_board/{pid}").get_data(as_text=True)
        self.assertNotIn(f'"{cid}"', board.replace(" ", ""))

    def test_http_deleted_task_chat_leaves_chat_list_and_unread(self):
        u = self.make_user()
        p, (c0, _) = self.make_project(u)
        t = self.make_task(p, c0, u)
        chat = self.task_chat(t)
        self.make_message(chat, u, "hello")
        link = self.m.UserChatLinkDbTable.query.filter_by(chat_id=chat.id, user_id=u.id).first()
        if link is None:
            link, _c, _r = self.chat_helpers.ensure_user_chat_link(user_id=u.id, chat_id=chat.id)
        link.active = True
        link.message_ntfc = 5
        self.db.session.commit()
        cid, pid, tid = chat.id, p.id, t.id

        listing = self.http(u, "get", "/api/load_chats/1")
        self.assertIn(f'"chatId":{cid}', listing.get_data(as_text=True).replace(" ", ""))
        self.http(u, "post", "/api/delete_task", json={"projectId": pid, "taskId": tid})

        listing = self.http(u, "get", "/api/load_chats/1")
        self.assertNotIn(f'"chatId":{cid}', listing.get_data(as_text=True).replace(" ", ""))
        unread = self.json_of(self.http(u, "get", "/api/chat/unread_overview"))
        self.assertEqual(unread["total"], 0)
        by_chat = self.http(u, "get", f"/api/load_chat_messages/{cid}?by=chat")
        self.assertNotEqual(by_chat.status_code, 200)
        by_task = self.http(u, "get", f"/api/load_chat_messages/{tid}")
        self.assertNotEqual(by_task.status_code, 200)

    def test_exit_direct_keeps_messages_and_other_participant(self):
        a, b = self.make_user("exit_a"), self.make_user("exit_b")
        chat = self.chat_helpers.get_or_create_direct_chat(
            user_a_id=a.id, user_b_id=b.id, commit=False,
        )
        message = self.make_message(chat, a)
        self.db.session.commit()
        cid, mid = chat.id, message.id

        response = self.http(a, "post", "/api/chat/exit", json={"chatId": cid})
        self.assertEqual(response.status_code, 200, response.get_data(as_text=True))
        self.assertFalse(self.m.UserChatLinkDbTable.query.filter_by(chat_id=cid, user_id=a.id).first().active)
        self.assertTrue(self.m.UserChatLinkDbTable.query.filter_by(chat_id=cid, user_id=b.id).first().active)
        self.assertFalse(self.m.ChatDbTable.query.get(cid).deleted)
        self.assertIsNotNone(self.m.MessagesDbTable.query.get(mid))
        self.assertEqual(self.log_rows(entity_type="chat", entity_id=cid), [])

    def test_delete_direct_soft_deletes_then_allows_fresh_chat_and_purge(self):
        a, b = self.make_user("delete_a"), self.make_user("delete_b")
        chat = self.chat_helpers.get_or_create_direct_chat(
            user_a_id=a.id, user_b_id=b.id, commit=False,
        )
        message = self.make_message(chat, a)
        self.db.session.commit()
        old_id, message_id = chat.id, message.id

        response = self.http(a, "post", "/api/chat/delete", json={"chatId": old_id})
        self.assertEqual(response.status_code, 200, response.get_data(as_text=True))
        self.assertTrue(self.m.ChatDbTable.query.get(old_id).deleted)
        self.assertIsNotNone(self.m.MessagesDbTable.query.get(message_id))
        self.assertEqual(len(self.log_rows(entity_type="chat", entity_id=old_id)), 1)
        self.assertEqual(self.http(b, "post", "/api/chat/delete", json={"chatId": old_id}).status_code, 404)

        fresh = self.chat_helpers.get_or_create_direct_chat(
            user_a_id=a.id, user_b_id=b.id, commit=False,
        )
        self.db.session.commit()
        self.assertNotEqual(fresh.id, old_id)
        fresh_id = fresh.id
        report = self.restore_user(a, types=["chat"])
        self.assertEqual(report["reports"][0]["entries"][0]["reason"], "direct_chat_exists")

        self._age_log(200)
        self.db.session.expire_all()
        summary = self.purge.run_purge()
        self.assertEqual(summary["failed"], 0, summary)
        self.assertIsNone(self.m.ChatDbTable.query.get(old_id))
        self.assertIsNone(self.m.MessagesDbTable.query.get(message_id))
        self.assertIsNotNone(self.m.ChatDbTable.query.get(fresh_id))

    def test_only_group_admin_can_delete_and_task_chat_cannot_be_deleted(self):
        admin, member = self.make_user("group_admin"), self.make_user("group_member")
        group = self.chat_helpers.create_group(
            "G", creator_user_id=admin.id, participant_ids=[member.id], commit=False,
        )
        self.db.session.commit()
        group_id = group.id
        self.assertEqual(self.http(member, "post", "/api/chat/delete", json={"chatId": group_id}).status_code, 403)
        self.assertFalse(self.m.ChatDbTable.query.get(group_id).deleted)
        self.assertEqual(self.http(admin, "post", "/api/chat/delete", json={"chatId": group_id}).status_code, 200)
        self.assertTrue(self.m.ChatDbTable.query.get(group_id).deleted)

        project, (column, _) = self.make_project(admin)
        task_chat = self.task_chat(self.make_task(project, column, admin))
        task_message = self.make_message(task_chat, admin)
        self.db.session.commit()
        self.assertEqual(self.http(admin, "post", "/api/chat/delete", json={"chatId": task_chat.id}).status_code, 403)
        self.assertFalse(self.m.ChatDbTable.query.get(task_chat.id).deleted)
        self.assertEqual(self.http(admin, "post", "/api/chat/exit", json={"chatId": task_chat.id}).status_code, 200)
        self.chat_helpers.ensure_task_chat(self.chat_helpers.get_task_for_chat(task_chat.id).id)
        self.assertFalse(self.m.UserChatLinkDbTable.query.filter_by(chat_id=task_chat.id, user_id=admin.id).first().active)
        self.assertIsNotNone(self.m.MessagesDbTable.query.get(task_message.id))

    def test_reconcile_cached_message_ids_checks_access_and_deletions(self):
        user = self.make_user("reconcile_owner")
        outsider = self.make_user("reconcile_outsider")
        project, (column, _) = self.make_project(user)
        chat = self.task_chat(self.make_task(project, column, user))
        kept = self.make_message(chat, user, "kept")
        deleted = self.make_message(chat, user, "deleted")
        self.db.session.commit()
        chat_id, kept_id, deleted_id = chat.id, kept.id, deleted.id
        self.assertTrue(self.sd.soft_delete_message(deleted, user.id, project_id=project.id))
        self.db.session.commit()
        body = {"chatId": chat_id, "ids": [kept_id, deleted_id, 99999999]}
        result = self.http(user, "post", "/api/chat/reconcile_messages", json=body)
        self.assertEqual(result.status_code, 200, result.get_data(as_text=True))
        self.assertEqual(self.json_of(result)["missingIds"], [deleted_id, 99999999])
        forbidden = self.http(outsider, "post", "/api/chat/reconcile_messages", json=body)
        self.assertNotEqual(forbidden.status_code, 200)

    def test_http_deleted_message_hidden_but_reply_quotes_it(self):
        u = self.make_user()
        p, (c0, _) = self.make_project(u)
        chat = self.task_chat(self.make_task(p, c0, u))
        parent = self.make_message(chat, u, "quoted-text")
        reply = self.make_message(chat, u, "the-reply")
        reply.answer_id = parent.id
        self.db.session.commit()
        cid, pid_msg = chat.id, parent.id

        before = self.http(u, "get", f"/api/load_chat_messages/{cid}?by=chat")
        self.assertEqual(before.status_code, 200, before.get_data(as_text=True))

        r = self.http(u, "post", "/api/delete_message", json={"id": pid_msg, "chatId": cid})
        self.assertEqual(r.status_code, 200, r.get_data(as_text=True))

        after = self.http(u, "get", f"/api/load_chat_messages/{cid}?by=chat")
        self.assertEqual(after.status_code, 200)
        payload = self.json_of(after)
        msgs = payload.get("messages") or payload.get("result") or []
        ids = [m["id"] for m in msgs]
        self.assertNotIn(pid_msg, ids)
        quoted = [m for m in msgs if m.get("message") == "the-reply"]
        self.assertEqual(len(quoted), 1)
        self.assertEqual(quoted[0].get("answerMessage"), "quoted-text")
        # удаление физически ничего не стёрло
        self.assertIsNotNone(self.m.MessagesDbTable.query.get(pid_msg))
        # повтор идемпотентен
        again = self.http(u, "post", "/api/delete_message", json={"id": pid_msg, "chatId": cid})
        self.assertEqual(again.status_code, 200)

    def test_http_task_views_survive_sort_array_desync(self):
        """sort_array — текст и может рассинхронизироваться с флагом. Даже если
        id остался в колонке, доска, страница колонки и фильтры не показывают
        удалённую задачу."""
        u = self.make_user()
        p, (c0, _) = self.make_project(u)
        today = datetime.utcnow().date()
        keep = self.make_task(p, c0, u, "stay-task")
        ghost = self.make_task(p, c0, u, "ghost-task")
        for t in (keep, ghost):
            t.date_from = today - timedelta(days=5)
            t.date_to = today - timedelta(days=1)   # просрочена
        ghost.deleted = True                         # sort_array не трогаем
        self.db.session.commit()
        pid, cid = p.id, c0.id

        views = {
            "board": f"/api/load_data_for_board/{pid}",
            "column_page": f"/api/load_column_page/{pid}/{cid}/0",
            "overdue": f"/api/filter_tasks/{pid}?filter=overdue",
        }
        for name, url in views.items():
            r = self.http(u, "get", url)
            self.assertEqual(r.status_code, 200, f"{name}: {r.get_data(as_text=True)[:300]}")
            body = r.get_data(as_text=True)
            self.assertIn("stay-task", body, name)
            self.assertNotIn("ghost-task", body, name)

    def test_http_deleted_task_hidden_from_card_family(self):
        u = self.make_user()
        p, (c0, _) = self.make_project(u)
        t = self.make_task(p, c0, u)
        self.sd.soft_delete_task(t, u.id)
        self.db.session.commit()
        tid, pid = t.id, p.id
        for url in (
            f"/api/load_task/{tid}",
            f"/api/load_task_meta/{tid}",
            f"/api/load_task_changes/{tid}",
            f"/api/load_task_description/{tid}",
            f"/api/load_task_documents/{tid}",
            f"/api/load_linked_tasks/{tid}",
            f"/api/load_task_chart_data/{pid}/{tid}",
        ):
            r = self.http(u, "get", url)
            self.assertNotEqual(r.status_code, 200, f"{url}: {r.get_data(as_text=True)[:200]}")

    def test_http_deleted_task_leaves_changes_feed(self):
        m = self.m
        owner, other = self.make_user("o"), self.make_user("x")
        p, (c0, _) = self.make_project(owner)
        self.db.session.add(m.UserProjectLinkDbTable(user_id=other.id, project_id=p.id))
        t = self.make_task(p, c0, owner, "feed-task")
        self.db.session.add(m.ChangesDbTable(
            task_id=t.id, user_id=other.id, registration_datetime=datetime.utcnow(),
        ))
        self.db.session.commit()
        pid, tid = p.id, t.id

        def feed():
            r = self.http(owner, "get", f"/api/load_changes/{pid}/0/false")
            self.assertEqual(r.status_code, 200, r.get_data(as_text=True)[:300])
            return r.get_data(as_text=True)

        self.assertIn("feed-task", feed())
        self.sd.soft_delete_task(self.m.TaskDbTable.query.get(tid), owner.id)
        self.db.session.commit()
        self.assertNotIn("feed-task", feed())

    def test_http_delete_project_then_restore_end_to_end(self):
        m = self.m
        owner, member = self.make_user("owner"), self.make_user("member")
        p, (c0, _) = self.make_project(owner)
        self.db.session.add(m.UserProjectLinkDbTable(user_id=member.id, project_id=p.id))
        t = self.make_task(p, c0, owner, "inside")
        self.db.session.commit()
        pid, tid = p.id, t.id

        r = self.http(owner, "post", "/api/delete_project", json={"projectId": pid, "projectName": "P"})
        self.assertEqual(r.status_code, 200, r.get_data(as_text=True))
        self.assertTrue(m.ProjectDbTable.query.get(pid).deleted)
        self.assertEqual(m.UserProjectLinkDbTable.query.filter_by(project_id=pid).count(), 0)
        # проект пропал из списка владельца
        self.assertNotIn(f'"id":{pid}', self.http(owner, "get", "/api/load_project_list").get_data(as_text=True).replace(" ", ""))

        result = self.restore_user(owner)

        self.assertEqual(result["failed_batches"], [])
        self.db.session.expire_all()
        self.assertFalse(m.ProjectDbTable.query.get(pid).deleted)
        self.assertEqual(
            {l.user_id for l in m.UserProjectLinkDbTable.query.filter_by(project_id=pid)},
            {owner.id, member.id},
        )
        self.assertTrue(all(l.active for l in m.UserTaskLinkDbTable.query.filter_by(task_id=tid)))
        board = self.http(owner, "get", f"/api/load_data_for_board/{pid}")
        self.assertEqual(board.status_code, 200)
        self.assertIn("inside", board.get_data(as_text=True))

    def test_account_deletion_projects_are_logged_and_restorable(self):
        from services.account_deletion import mark_account_deleted

        owner = self.make_user("leaving")
        p, _ = self.make_project(owner)
        self.db.session.commit()

        mark_account_deleted(owner, [p])
        self.db.session.commit()
        row, = self.log_rows(entity_type="project", entity_id=p.id)
        self.assertEqual((row.deleted_by, row.status), (owner.id, "deleted"))

        self.restore_user(owner)
        self.db.session.expire_all()
        self.assertFalse(self.m.ProjectDbTable.query.get(p.id).deleted)

    # ------------------------------------------------ каскад удаления проекта

    def _project_with_content(self):
        m = self.m
        owner = self.make_user("owner")
        member = self.make_user("member")
        p, (c0, c1) = self.make_project(owner)
        self.db.session.add(m.UserProjectLinkDbTable(user_id=member.id, project_id=p.id))
        t1, t2 = self.make_task(p, c0, owner, "alive-task"), self.make_task(p, c1, owner, "second-task")
        early = self.make_task(p, c0, owner, "deleted-earlier")
        self.sd.soft_delete_task(early, owner.id)
        self.db.session.commit()
        return owner, member, p, (c0, c1), (t1, t2, early)

    def test_project_delete_cascades_flags_to_columns_tasks_chats(self):
        m = self.m
        owner, member, p, (c0, c1), (t1, t2, early) = self._project_with_content()
        sort_before = (c0.sort_array, c1.sort_array)
        chats = [self.task_chat(t).id for t in (t1, t2, early)]
        self.kafka.clear()

        cascade = self.sd.soft_delete_project(p, owner.id)
        self.db.session.commit()
        self.db.session.expire_all()

        self.assertEqual(sorted(cascade["task_ids"]), sorted([t1.id, t2.id]))  # early уже удалена
        self.assertTrue(all(m.ColumnDbTable.query.get(c).is_deleted for c in (c0.id, c1.id)))
        self.assertTrue(all(m.TaskDbTable.query.get(t).deleted for t in (t1.id, t2.id, early.id)))
        self.assertTrue(all(m.ChatDbTable.query.get(c).deleted for c in chats))
        # порядок колонок не тронут — проект скрыт целиком
        self.assertEqual(
            (m.ColumnDbTable.query.get(c0.id).sort_array, m.ColumnDbTable.query.get(c1.id).sort_array),
            sort_before,
        )

        rows = self.log_rows(batch_id=self.log_rows(entity_type="project", entity_id=p.id)[0].batch_id)
        by_type = {}
        for r in rows:
            by_type.setdefault(r.entity_type, []).append(r)
        self.assertEqual(len(by_type["project"]), 1)
        self.assertEqual(len(by_type["column"]), 2)
        self.assertEqual(len(by_type["task"]), 2)
        self.assertNotIn(early.id, [r.entity_id for r in by_type["task"]])
        self.assertTrue(all(r.cause == "cascade" and r.root_type == "project" and r.root_id == p.id
                            for r in rows if r.entity_type != "project"))
        self.assertTrue(all(r.meta["columnId"] for r in by_type["task"]))

        # индексы: по событию на задачу
        self.sd.publish_project_deletion_events(p.id, cascade)
        topics = [(t, v.get("source_type")) for t, v in self.kafka]
        self.assertEqual(topics.count(("delete-task", None)), 2)
        self.assertEqual(topics.count(("knowledge-delete", "task")), 2)

    def test_project_restore_brings_cascade_back_but_not_earlier_deletions(self):
        m = self.m
        owner, member, p, (c0, c1), (t1, t2, early) = self._project_with_content()
        sort_before = (m.ColumnDbTable.query.get(c0.id).sort_array, m.ColumnDbTable.query.get(c1.id).sort_array)
        chat_alive, chat_early = self.task_chat(t1).id, self.task_chat(early).id
        self.sd.soft_delete_project(p, owner.id)
        self.db.session.commit()

        result = self.restore_user(owner)

        self.assertEqual(result["failed_batches"], [])
        self.db.session.expire_all()
        self.assertFalse(m.ProjectDbTable.query.get(p.id).deleted)
        self.assertFalse(any(m.ColumnDbTable.query.get(c).is_deleted for c in (c0.id, c1.id)))
        self.assertFalse(m.TaskDbTable.query.get(t1.id).deleted)
        self.assertFalse(m.TaskDbTable.query.get(t2.id).deleted)
        self.assertFalse(m.ChatDbTable.query.get(chat_alive).deleted)
        # то, что удалили отдельно ещё до проекта, остаётся удалённым
        self.assertTrue(m.TaskDbTable.query.get(early.id).deleted)
        self.assertTrue(m.ChatDbTable.query.get(chat_early).deleted)
        # порядок в колонках и колонка задачи не изменились
        self.assertEqual(m.TaskDbTable.query.get(t2.id).column_id, c1.id)
        self.assertEqual(m.ColumnDbTable.query.get(c1.id).sort_array, sort_before[1])

    def test_http_deleted_project_content_hidden_without_project_checks(self):
        """Чат, счётчик и переписка удалённого проекта скрыты флагами самих
        сущностей — никаких проверок состояния проекта в местах чтения."""
        m = self.m
        u = self.make_user("probe")
        p, (c0, _) = self.make_project(u)
        t = self.make_task(p, c0, u, "probe-task")
        chat = self.task_chat(t)
        self.make_message(chat, u, "hello")
        link = m.UserChatLinkDbTable.query.filter_by(chat_id=chat.id, user_id=u.id).first()
        if link is None:
            link, _c, _r = self.chat_helpers.ensure_user_chat_link(user_id=u.id, chat_id=chat.id)
        link.active = True
        link.message_ntfc = 3
        self.db.session.commit()
        pid, tid, cid = p.id, t.id, chat.id

        self.assertIn(f'"chatId":{cid}', self.http(u, "get", "/api/load_chats/1").get_data(as_text=True).replace(" ", ""))
        r = self.http(u, "post", "/api/delete_project", json={"projectId": pid, "projectName": "P"})
        self.assertEqual(r.status_code, 200, r.get_data(as_text=True))

        self.assertNotIn(f'"chatId":{cid}', self.http(u, "get", "/api/load_chats/1").get_data(as_text=True).replace(" ", ""))
        self.assertEqual(self.json_of(self.http(u, "get", "/api/chat/unread_overview"))["total"], 0)
        self.assertNotEqual(self.http(u, "get", f"/api/load_chat_messages/{cid}?by=chat").status_code, 200)
        self.assertNotEqual(self.http(u, "get", f"/api/load_chat_messages/{tid}").status_code, 200)
        self.assertNotEqual(self.http(u, "get", f"/api/load_task/{tid}").status_code, 200)

    def test_account_deletion_cascades_too(self):
        from services.account_deletion import mark_account_deleted

        m = self.m
        owner = self.make_user("leaving")
        p, (c0, _) = self.make_project(owner)
        t = self.make_task(p, c0, owner)
        self.db.session.commit()

        cascades = mark_account_deleted(owner, [p])
        self.db.session.commit()

        self.assertEqual(cascades[0][0], p.id)
        self.assertEqual(cascades[0][1]["task_ids"], [t.id])
        self.db.session.expire_all()
        self.assertTrue(m.TaskDbTable.query.get(t.id).deleted)
        self.assertTrue(m.ChatDbTable.query.get(self.task_chat(t).id).deleted)

    # ------------------------------------------- удалённый аккаунт в общем проекте

    def test_deleted_account_leaves_member_lists(self):
        from services.account_deletion import mark_account_deleted

        m = self.m
        alice, bob = self.make_user("alice"), self.make_user("bob")
        alice.first_name, bob.first_name = "Alice", "Bob"
        p, (c0, _) = self.make_project(alice)
        self.db.session.add(m.UserProjectLinkDbTable(user_id=bob.id, project_id=p.id))
        t = self.make_task(p, c0, alice, "shared-task")
        self.db.session.add(m.UserTaskLinkDbTable(user_id=bob.id, project_id=p.id, task_id=t.id, active=True))
        chat = self.task_chat(t)
        self.make_message(chat, bob, "bob-said-this")
        self.db.session.commit()
        pid, tid, cid, bob_id = p.id, t.id, chat.id, bob.id

        names = lambda url, key=None: {
            (x.get("userName") or x.get("name"))
            for x in (self.json_of(self.http(alice, "get", url)) if key is None
                      else self.json_of(self.http(alice, "get", url))[key])
        }
        self.assertIn("Bob", names(f"/api/load_project_members/{pid}"))

        mark_account_deleted(m.UserDbTable.query.get(bob_id), [])   # проект общий — не удаляется
        self.db.session.commit()

        # список команды, пикеры, фильтры и выбор исполнителя больше не предлагают Боба
        self.assertEqual(names(f"/api/load_project_members/{pid}"), {"Alice"})
        self.assertEqual(names(f"/api/load_project_users/{pid}", "team"), {"Alice"})
        self.assertEqual(names(f"/api/load_filter_options/{pid}", "usersInfo"), {"Alice"})
        optional = self.json_of(self.http(alice, "get", f"/api/load_optional_users/{pid}/{tid}"))
        self.assertEqual([u["userName"] for u in optional], [])          # кроме себя в проекте никого
        # но его вклад остаётся, автор подписан как удалённый
        msgs = self.json_of(self.http(alice, "get", f"/api/load_chat_messages/{cid}?by=chat"))["messages"]
        self.assertEqual([(x["userName"], x["message"]) for x in msgs], [("Удалённый пользователь", "bob-said-this")])
        self.assertFalse(m.TaskDbTable.query.get(tid).deleted)
        self.assertEqual(m.UserProjectLinkDbTable.query.filter_by(user_id=bob_id, project_id=pid).count(), 1)

    # --------------------------------------------------------------------- чистка

    def _age_log(self, days):
        self.m.DeletionLogDbTable.query.update(
            {"deleted_at": datetime.utcnow() - timedelta(days=days)}
        )
        self.db.session.commit()

    def test_purge_respects_retention_and_zero_disables(self):
        u = self.make_user()
        p, (c0, _) = self.make_project(u)
        t = self.make_task(p, c0, u)
        self.sd.soft_delete_task(t, u.id)
        self.db.session.commit()
        tid = t.id
        self._age_log(200)
        self.db.session.expire_all()

        try:
            os.environ["PURGE_AFTER_DAYS"] = "0"           # 0 — чистка выключена
            self.assertEqual(self.purge.run_purge(), {"skipped": True})
            self.assertIsNotNone(self.m.TaskDbTable.query.get(tid))
            self.assertEqual(len(self.log_rows(entity_type="task", entity_id=tid)), 1)

            os.environ["PURGE_AFTER_DAYS"] = "abc"          # мусор не должен стирать данные
            self.assertEqual(self.purge.run_purge(), {"skipped": True})

            os.environ["PURGE_AFTER_DAYS"] = "300"          # свежее срока — не трогаем
            self.assertEqual(self.purge.run_purge()["batches"], 0)
            self.assertIsNotNone(self.m.TaskDbTable.query.get(tid))

            os.environ["PURGE_AFTER_DAYS"] = "100"          # старше срока — чистим
            self.assertEqual(self.purge.run_purge()["batches"], 1)
            self.assertIsNone(self.m.TaskDbTable.query.get(tid))
        finally:
            os.environ.pop("PURGE_AFTER_DAYS", None)

    def test_purge_default_is_90_days(self):
        os.environ.pop("PURGE_AFTER_DAYS", None)
        self.assertEqual(self.purge.purge_after_days(), 90)
        self.assertEqual(self.sd.purge_after_days(), 90)
        os.environ["PURGE_AFTER_DAYS"] = "0"
        try:
            self.assertEqual((self.purge.purge_after_days(), self.sd.purge_after_days()), (0, 0))
        finally:
            os.environ.pop("PURGE_AFTER_DAYS", None)

    def test_purge_task_removes_rows_files_and_cleans_log(self):
        m = self.m
        u = self.make_user()
        p, (c0, _) = self.make_project(u)
        keep = self.make_task(p, c0, u, "keep")
        t = self.make_task(p, c0, u, "gone")
        chat = self.task_chat(t)
        msg = self.make_message(chat, u)
        self.db.session.add(m.DescriptionDbTable(task_id=t.id, description="d", version=1))

        with tempfile.TemporaryDirectory() as tmp:
            task_dir = os.path.join(tmp, "task"); os.makedirs(task_dir)
            thumb_dir = os.path.join(tmp, "thumb"); os.makedirs(thumb_dir)
            for name in ("blob.bin",):
                open(os.path.join(task_dir, name), "w").write("x")
                open(os.path.join(thumb_dir, name), "w").write("x")
            f = m.FileDbTable(name="a", public_file_name="blob.bin", source="task", source_id=t.id, user_id=u.id)
            self.db.session.add(f)
            self.sd.soft_delete_task(t, u.id)
            self.db.session.commit()
            ids = dict(task=t.id, keep=keep.id, chat=chat.id, msg=msg.id, file=f.id)
            batch = self.log_rows(entity_type="task", entity_id=ids["task"])[0].batch_id
            self._age_log(40)
            self.db.session.expire_all()

            os.environ["TASK_FILES"], os.environ["TASK_THUMBS"] = task_dir, thumb_dir
            os.environ["PURGE_AFTER_DAYS"] = "30"
            try:
                summary = self.purge.run_purge()
            finally:
                for k in ("TASK_FILES", "TASK_THUMBS", "PURGE_AFTER_DAYS"):
                    os.environ.pop(k, None)

            self.assertEqual(summary["failed"], 0, summary)
            self.assertEqual(summary["batches"], 1)
            self.assertIsNone(m.TaskDbTable.query.get(ids["task"]))
            self.assertIsNone(m.ChatDbTable.query.get(ids["chat"]))
            self.assertIsNone(m.MessagesDbTable.query.get(ids["msg"]))
            self.assertIsNone(m.FileDbTable.query.get(ids["file"]))
            self.assertEqual(m.DescriptionDbTable.query.filter_by(task_id=ids["task"]).count(), 0)
            self.assertFalse(os.path.exists(os.path.join(task_dir, "blob.bin")))
            self.assertFalse(os.path.exists(os.path.join(thumb_dir, "blob.bin")))
            self.assertIsNotNone(m.TaskDbTable.query.get(ids["keep"]))  # соседняя задача цела
            # журнал очищен от фактически удалённого: ни задачи, ни её чата
            self.assertEqual(self.log_rows(batch_id=batch), [])
            self.assertEqual(summary["log_rows"], 2)

    def test_purged_batch_is_not_restorable(self):
        u = self.make_user()
        p, (c0, _) = self.make_project(u)
        t = self.make_task(p, c0, u)
        tid = t.id
        self.sd.soft_delete_task(t, u.id)
        self.db.session.commit()
        self._age_log(200)
        self.db.session.expire_all()
        self.purge.run_purge()

        result = self.restore_user(u)  # из журнала стёрто вместе с данными
        self.assertEqual(result["batches"], 0)
        self.assertEqual(self.log_rows(entity_type="task", entity_id=tid), [])
        self.assertIsNone(self.m.TaskDbTable.query.get(tid))

    def test_purge_message_keeps_shared_file_and_detaches_replies(self):
        m = self.m
        u = self.make_user()
        p, (c0, _) = self.make_project(u)
        chat = self.task_chat(self.make_task(p, c0, u))
        parent = self.make_message(chat, u, "parent")
        reply = self.make_message(chat, u, "reply")
        reply.answer_id = parent.id
        self.sd.soft_delete_message(parent, u.id)
        self.db.session.commit()
        pid, rid = parent.id, reply.id
        self._age_log(200)
        self.db.session.expire_all()

        summary = self.purge.run_purge()

        self.assertEqual(summary["failed"], 0, summary)
        self.assertIsNone(m.MessagesDbTable.query.get(pid))
        survivor = m.MessagesDbTable.query.get(rid)
        self.assertIsNotNone(survivor)
        self.assertIsNone(survivor.answer_id)

    def test_purge_column_and_project(self):
        m = self.m
        u = self.make_user()
        p, (c0, c1) = self.make_project(u)
        self.sd.soft_delete_column(c1, u.id)

        self.db.session.commit()
        col_id = c1.id
        self._age_log(200)
        self.db.session.expire_all()

        summary = self.purge.run_purge()

        self.assertEqual(summary["failed"], 0, summary)
        self.assertIsNone(m.ColumnDbTable.query.get(col_id))
        self.assertIsNotNone(m.ColumnDbTable.query.get(c0.id))

    def test_purge_failure_keeps_log_rows_and_entity(self):
        """Если стереть не удалось, строка журнала остаётся — откат возможен."""
        u = self.make_user()
        p, (c0, _) = self.make_project(u)
        t = self.make_task(p, c0, u)
        self.sd.soft_delete_task(t, u.id)
        self.db.session.commit()
        tid = t.id
        self._age_log(200)
        self.db.session.expire_all()

        original = self.purge.purge_tasks
        self.purge.purge_tasks = lambda *a, **k: (_ for _ in ()).throw(RuntimeError("boom"))
        os.environ["PURGE_AFTER_DAYS"] = "30"
        try:
            summary = self.purge.run_purge()
        finally:
            self.purge.purge_tasks = original
            os.environ.pop("PURGE_AFTER_DAYS", None)

        self.assertEqual((summary["batches"], summary["failed"]), (0, 1))
        self.db.session.expire_all()
        self.assertTrue(self.m.TaskDbTable.query.get(tid).deleted)
        self.assertEqual(len(self.log_rows(entity_type="task", entity_id=tid)), 1)
        # и откат по-прежнему работает (журнал состарен — берём широкий период)
        today = datetime.utcnow().date()
        result = self.restore.restore_user_deletions(u.id, today - timedelta(days=300), today)
        self.assertEqual(result["restored"], 2)

    def test_clean_log_removes_only_rows_of_vanished_entities(self):
        m = self.m
        u = self.make_user()
        p, (c0, _) = self.make_project(u)
        alive = self.make_task(p, c0, u, "alive")
        self.sd.soft_delete_task(alive, u.id)
        self.sd.log_deletion("task", 987654, user_id=u.id, batch_id=self.sd.new_batch_id())  # такой задачи нет
        restored = self.sd.log_deletion("task", 987655, user_id=u.id, batch_id=self.sd.new_batch_id())
        restored.status = "restored"                                                           # история откатов
        self.db.session.commit()
        self._age_log(200)

        stats = {"log_rows": 0}
        self.purge._clean_log(stats, cutoff=datetime.utcnow())
        self.db.session.commit()

        self.assertEqual(stats["log_rows"], 1)
        self.assertEqual(self.log_rows(entity_type="task", entity_id=987654), [])
        self.assertEqual(len(self.log_rows(entity_type="task", entity_id=alive.id)), 1)  # сущность ещё есть
        self.assertEqual(len(self.log_rows(entity_type="task", entity_id=987655)), 1)    # restored не трогаем

    def test_purge_project_cleans_everything_but_keeps_log(self):
        m = self.m
        owner = self.make_user()
        p, (c0, _) = self.make_project(owner)
        t = self.make_task(p, c0, owner)
        self.sd.soft_delete_project(p, owner.id)
        self.db.session.commit()
        pid, tid = p.id, t.id
        self._age_log(200)
        self.db.session.expire_all()

        summary = self.purge.run_purge()

        self.assertEqual(summary["failed"], 0, summary)
        self.assertIsNone(m.ProjectDbTable.query.get(pid))
        self.assertIsNone(m.TaskDbTable.query.get(tid))
        # журнал не уничтожен общим циклом «удалить всё с project_id», а его
        # строки стёртого проекта и каскада убраны самой чисткой журнала
        self.assertEqual(self.log_rows(entity_type="project", entity_id=pid), [])
        self.assertEqual(self.m.DeletionLogDbTable.query.filter_by(project_id=pid).count(), 0)


if __name__ == "__main__":
    unittest.main()
