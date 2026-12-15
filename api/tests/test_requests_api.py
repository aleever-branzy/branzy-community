"""Путь заявки: черновик, согласование, задача, доступ и срок — на настоящем PostgreSQL.

Стенд и мир компании — из test_request_forms_api, таблицы создаются из миграций:

    createdb branzy_requests_test
    cd api
    SOFT_DELETE_TEST_DB_URL=postgresql://user@localhost:5432/branzy_requests_test \
        python -m unittest tests.test_requests_api -v
"""
import io
import os
import tempfile
import unittest
from datetime import timedelta

from tests import test_approvals_api as approval_tests
from tests import test_request_forms_api as forms
from tests import test_soft_delete as base


@unittest.skipUnless(base.DB_URL, "SOFT_DELETE_TEST_DB_URL не задан")
class RequestApiTests(unittest.TestCase):
    tearDownClass = classmethod(base.SoftDeleteTests.tearDownClass.__func__)
    setUp = base.SoftDeleteTests.setUp
    make_user = base.SoftDeleteTests.make_user
    make_project = base.SoftDeleteTests.make_project
    world = forms.RequestFormApiTests.world
    call = forms.RequestFormApiTests.call
    payload = forms.RequestFormApiTests.payload

    @classmethod
    def setUpClass(cls):
        approval_tests.ApprovalApiTests.setUpClass.__func__(cls)
        root = tempfile.mkdtemp(prefix="branzy-requests-")
        for key in ("TASK_FILES", "TASK_THUMBS"):
            cls.app.config[key] = os.path.join(root, key)

        from routes.api import approval_routes, request_routes
        from services import company_requests

        cls.requests = company_requests
        cls.internal_token = staticmethod(request_routes.internal_token)
        cls.events = []
        company_requests._safe_kafka_send = lambda topic, value: cls.events.append(value)
        approval_routes._safe_kafka_send = lambda topic, value: cls.events.append(value)

    # ------------------------------------------------------------------ помощники

    def make_form(self, **changes):
        self.events.clear()
        self.world()
        # Заявитель — не администратор и не участник проекта.
        self.author = self.make_user("author")
        self.db.session.add(self.m.UserCompanyLinkDbTable(user_id=self.author.id, company_id=self.company.id))
        self.author.company_id = self.company.id
        self.db.session.commit()
        data = self.payload(**changes)
        code, body = self.call(self.admin, "POST", "/api/request_forms", **data)
        self.assertEqual(code, 201, body)
        return body["form"]["id"]

    def draft(self, form_id, **answers):
        answers = {"kind": "Ноутбук", "os": "macOS", **answers}
        code, body = self.call(self.author, "POST", "/api/requests", formId=form_id, answers=answers)
        self.assertEqual(code, 201, body)
        return body["request"]["id"]

    def submit(self, request_id):
        return self.call(self.author, "POST", f"/api/requests/{request_id}/submit")

    def get(self, user, request_id):
        return self.call(user, "GET", f"/api/requests/{request_id}")

    def decide(self, user, request, decision="approved"):
        url = f"/api/approvals/{request['approval']['id']}/decide"
        code, body = self.call(user, "POST", url, decision=decision)
        self.assertEqual(code, 200, body)
        return body["approval"]

    def upload(self, user, request_id):
        from flask_jwt_extended import create_access_token

        return self.client.post(
            "/api/add_file",
            headers={"Authorization": f"Bearer {create_access_token(identity=user)}"},
            data={"source": "request", "sourceId": str(request_id),
                  "uploadFile": (io.BytesIO(b"invoice"), "invoice.pdf")},
            content_type="multipart/form-data",
        )

    def download(self, user, file_id):
        from flask_jwt_extended import create_access_token

        headers = {"Authorization": f"Bearer {create_access_token(identity=user)}"}
        response = self.client.get(f"/api/download_file/{file_id}", headers=headers)
        response.close()
        return response.status_code

    def request_task(self, request_id):
        self.db.session.expire_all()
        row = self.db.session.get(self.m.RequestDbTable, request_id)
        return self.db.session.get(self.m.TaskDbTable, row.task_id) if row.task_id else None

    def members_of(self, task):
        rows = self.m.UserTaskLinkDbTable.query.filter_by(task_id=task.id).all()
        return {row.user_id: row.is_responsible for row in rows}

    # ------------------------------------------------------------------ тесты

    def test_free_text_answer(self):
        questions = forms.tree() + [{"id": "why", "type": "text", "label": "Обоснование"}]
        form_id = self.make_form(questions=questions, route=[])
        # пробелы вместо текста — не ответ
        empty = self.draft(form_id, why="   ")
        self.assertEqual(self.submit(empty)[1]["error"], "answer_required")

        request_id = self.draft(form_id, why="  Отчёты по продажам\n<каждую неделю>  ")
        code, body = self.submit(request_id)
        self.assertEqual(code, 200, body)
        request = self.get(self.author, request_id)[1]["request"]
        self.assertEqual(request["answers"][-1]["value"], "Отчёты по продажам\n<каждую неделю>")
        self.assertEqual(request["title"], "Ноутбук: Ноутбук / macOS")
        document = self.m.DescriptionDbTable.query.filter_by(task_id=request["taskId"]).one()
        self.assertIn("Отчёты по продажам<br>&lt;каждую неделю&gt;", document.description)

        code, body = self.call(self.author, "POST", "/api/requests", formId=form_id, answers={"why": "x" * 2001})
        self.assertEqual(body["error"], "bad_answer", body)

    def test_approval_turns_request_into_task(self):
        form_id = self.make_form()
        request_id = self.draft(form_id)
        upload = self.upload(self.author, request_id)
        self.assertEqual(upload.status_code, 200, upload.get_json(silent=True))
        file_id = self.get(self.author, request_id)[1]["request"]["files"][0]["fileId"]
        self.call(self.author, "POST", f"/api/requests/{request_id}",
                  answers={"kind": "Ноутбук", "os": "macOS"})
        # черновик не виден никому, кроме автора
        self.assertEqual(self.get(self.admin, request_id)[0], 404)

        code, body = self.submit(request_id)
        self.assertEqual((code, body["request"]["status"]), (200, "on_approval"), body)
        self.assertIsNone(self.request_task(request_id))
        # согласующий видит заявку и файл, посторонний — нет
        self.assertEqual(self.get(self.worker, request_id)[0], 200)
        self.assertEqual(self.download(self.worker, file_id), 200)
        self.assertEqual(self.get(self.stranger, request_id)[0], 404)
        self.assertNotEqual(self.download(self.stranger, file_id), 200)
        pending = self.call(self.worker, "GET", "/api/approvals?scope=pending&include=requests")[1]
        self.assertEqual([(i["requestId"], i["taskId"]) for i in pending["items"]], [(request_id, None)])
        self.assertEqual(self.call(self.worker, "GET", "/api/approvals?scope=pending")[1]["items"], [])
        self.assertEqual(self.upload(self.worker, request_id).status_code, 400)

        approval = self.decide(self.worker, body["request"])
        self.assertEqual(approval["status"], "approved")
        task = self.request_task(request_id)
        self.assertEqual((task.name, task.count_files), ("Ноутбук: Ноутбук / macOS", 1))
        self.assertEqual(self.members_of(task), {self.courier.id: False})
        document = self.m.DescriptionDbTable.query.filter_by(task_id=task.id, is_main=True).one()
        self.assertIn("Источник", document.description)
        self.assertIn(f"/web_app/requests?request={request_id}", document.description)
        self.assertIn("Система &lt;b&gt;", document.description)
        self.assertEqual(self.get(self.author, request_id)[1]["request"]["status"], "approved")
        self.assertEqual(self.get(self.courier, request_id)[0], 200)
        kinds = {(e["type"], e["user_id"]) for e in self.events}
        self.assertIn(("request_assigned", self.courier.id), kinds)
        self.assertIn(("request_task_created", self.author.id), kinds)
        # повторный вызов вторую задачу не создаёт
        self.requests.materialize(request_id)
        self.assertEqual(self.m.TaskDbTable.query.filter_by(project_id=self.project.id).count(), 1)

    def test_empty_route_creates_task_on_submit(self):
        form_id = self.make_form(route=[])
        request_id = self.draft(form_id)
        code, body = self.submit(request_id)
        self.assertEqual((code, body["request"]["status"]), (200, "approved"), body)
        self.assertEqual(body["request"]["taskId"], self.request_task(request_id).id)
        self.assertEqual(self.submit(request_id)[0], 409)

    def test_author_sees_term_and_progress(self):
        form_id = self.make_form(route=[], termDays=3)
        request_id = self.draft(form_id)
        request = self.submit(request_id)[1]["request"]
        task = self.request_task(request_id)
        submitted = self.db.session.get(self.m.RequestDbTable, request_id).submitted_at
        due = self.requests.flow.add_working_days(submitted, 3).date()
        self.assertEqual(task.date_to, due)
        progress = request["task"]
        self.assertEqual((progress["dueDate"], progress["done"]), (due.isoformat(), False))
        self.assertGreaterEqual(progress["daysLeft"], 3)
        self.assertTrue(progress["status"])
        task.completed_at = submitted
        self.db.session.commit()
        progress = self.get(self.author, request_id)[1]["request"]["task"]
        self.assertEqual((progress["done"], progress["daysLeft"]), (True, None))
        url = f"/api/request_forms/{form_id}"
        self.assertEqual(self.call(self.admin, "POST", url, termDays=0)[0], 400)

    def test_rejected_returns_to_author_without_task(self):
        form_id = self.make_form()
        request_id = self.draft(form_id)
        request = self.submit(request_id)[1]["request"]
        url = f"/api/requests/{request_id}"
        self.assertEqual(self.call(self.author, "POST", url, answers={})[0], 409)
        self.assertEqual(self.decide(self.worker, request, "rejected")["status"], "rejected")
        self.assertIsNone(self.request_task(request_id))
        self.assertEqual(self.get(self.author, request_id)[1]["request"]["status"], "rejected")
        code, body = self.call(self.author, "POST", url, answers={"kind": "Монитор", "count": "2"})
        self.assertEqual(code, 200, body)
        approval_url = f"/api/approvals/{request['approval']['id']}/resend"
        self.assertEqual(self.call(self.author, "POST", approval_url)[0], 200)
        self.decide(self.worker, request)
        self.assertEqual(self.request_task(request_id).name, "Ноутбук: Монитор / 2")

    def test_only_chosen_branch_is_answered(self):
        form_id = self.make_form()
        # Ответ из чужой ветки отбрасывается, а не попадает в заявку.
        request_id = self.draft(form_id, kind="Монитор", count=3)
        answers = self.get(self.author, request_id)[1]["request"]["answers"]
        laptop, monitor = answers[0]["options"]
        self.assertIsNone(laptop["questions"][0]["value"])
        self.assertEqual(monitor["questions"][0]["value"], 3)
        self.assertEqual(self.get(self.author, request_id)[1]["request"]["title"], "Ноутбук: Монитор / 3")
        for wrong in ({"kind": "Стол"}, {"kind": "Монитор", "count": "2.5"}):
            code, body = self.call(self.author, "POST", f"/api/requests/{request_id}", answers=wrong)
            self.assertEqual(body["error"], "bad_answer", wrong)

    def test_withdrawn_can_be_sent_again(self):
        form_id = self.make_form()
        request_id = self.draft(form_id)
        request = self.submit(request_id)[1]["request"]
        self.call(self.author, "POST", f"/api/approvals/{request['approval']['id']}/withdraw")
        self.assertEqual(self.get(self.author, request_id)[1]["request"]["status"], "withdrawn")
        self.assertEqual(self.requests.materialize_pending(), 0)
        again = self.submit(request_id)[1]["request"]
        self.assertEqual(again["status"], "on_approval")
        self.decide(self.worker, again)
        self.assertIsNotNone(self.request_task(request_id))

    def test_required_answers_and_broken_form(self):
        form_id = self.make_form()
        request_id = self.draft(form_id, os="")
        self.assertEqual(self.submit(request_id)[1]["error"], "answer_required")
        self.db.session.query(self.m.TeamMemberDbTable).delete()
        self.db.session.commit()
        self.assertEqual(self.submit(request_id)[1]["error"], "form_broken")
        self.assertIn(("request_form_broken", self.admin.id), {(e["type"], e["user_id"]) for e in self.events})

    def test_deadline_approval_is_picked_up_by_scheduler_endpoint(self):
        form_id = self.make_form()
        request_id = self.draft(form_id)
        request = self.submit(request_id)[1]["request"]
        approval = self.db.session.get(self.m.ApprovalDbTable, request["approval"]["id"])
        sent = []
        deadlines = approval_tests._load_deadlines(self.m, sent)
        deadlines.process_approval_deadlines(approval.created_at + timedelta(days=10))
        self.assertIsNone(self.request_task(request_id))
        self.assertIn(request_id, [value.get("request_id") for _, value in sent])

        url = "/api/internal/requests/materialize"
        self.assertEqual(self.client.post(url, headers={"X-Internal-Token": "x"}).status_code, 404)
        response = self.client.post(url, headers={"X-Internal-Token": self.internal_token()})
        self.assertEqual(response.status_code, 200)
        self.assertIsNotNone(self.request_task(request_id))


if __name__ == "__main__":
    unittest.main()
