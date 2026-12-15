"""Правки нескольких задач отчитываются таблицей «что и где изменено»."""
import copy
import json
import sys
from pathlib import Path
from unittest import TestCase, mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


def import_server():
    """Flask и requests тесту не нужны: сеть подменяется, маршруты не вызываются."""
    stubs = {}
    for name in ("flask", "requests"):
        try:
            __import__(name)
        except ImportError:
            stubs[name] = mock.MagicMock()
            if name == "flask":
                stubs[name].Flask.return_value.route = lambda *a, **k: lambda function: function
    with mock.patch.dict(sys.modules, stubs):
        import app
    return app


server = import_server()


def description(text):
    return {"content": f"<p>{text}</p>", "contentJson": None}


class FakeApi:
    def __init__(self):
        self.tasks = {
            10: {"projectId": 5, "name": "Баннеры", "columnName": "В работе", "dateTo": "2026-12-20",
                 "description": description("Распродажа для клиентов: скидка 20% на все тарифы."),
                 "documents": [{"id": 71, "isMain": False, "title": "Бриф"}],
                 "subscribers": [{"userId": 1, "userName": "Анна", "isResponsible": True}, {"userId": 2, "userName": "Олег"}]},
            11: {"projectId": 5, "name": "Скрипты", "columnName": "В работе", "description": description("Без скидки"),
                 "subscribers": []},
        }
        self.documents = {71: {"id": 71, "title": "Бриф", "content": "<p>Старт 20 декабря</p>"}}

    def __call__(self, method, path, payload=None, params=None):
        if path.startswith("/api/load_task/"):
            task_id = int(path.rsplit("/", 1)[1])
            if task_id not in self.tasks:
                return False, {"error": "not_found"}, 404
            return True, copy.deepcopy(self.tasks[task_id]), 200
        if path.startswith("/api/load_task_description/"):
            task_id = int(path.rsplit("/", 1)[1])
            document_id = (params or {}).get("documentId")
            source = self.documents[document_id] if document_id else self.tasks[task_id]["description"]
            return True, {"descriptionObj": copy.deepcopy(source)}, 200
        if path == "/api/update_task_description":
            target = (self.documents[payload["documentId"]] if payload.get("documentId")
                      else self.tasks[payload["taskId"]]["description"])
            target["content"] = payload["content"]
            return True, {"status": "ok"}, 200
        if path == "/api/update_task_date_to":
            self.tasks[payload["taskId"]]["dateTo"] = payload["dateTo"]
            return True, {"status": "ok"}, 200
        raise AssertionError(path)


class ChangeReportTests(TestCase):
    def setUp(self):
        patcher = mock.patch.object(server, "_upstream", FakeApi())
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_single_update_returns_before_and_after(self):
        result = server._run_tool("branzy_update_task", {"task_id": 10, "due_date": "2026-12-15"})
        body = json.loads(result["content"][0]["text"])
        self.assertFalse(result["isError"])
        self.assertEqual(body["changes"], [{"where": "Срок", "before": "2026-12-20", "after": "2026-12-15"}])
        self.assertEqual(body["task"]["owners"], "Анна")

    def test_batch_builds_table_and_keeps_going_after_failure(self):
        result = server._run_tool("branzy_update_tasks", {"updates": [
            {"task_id": 10, "description": "Распродажа для клиентов: скидка 30% на все тарифы.",
             "documents": [{"document_id": 71, "markdown": "Старт 15 декабря"}]},
            {"task_id": 99, "due_date": "2026-12-15"},
            {"task_id": 11, "due_date": "2026-12-15"},
        ]})
        body = json.loads(result["content"][0]["text"])
        table = result["content"][1]["text"]
        self.assertTrue(result["isError"])
        self.assertEqual((body["succeeded"], body["failed"]), (2, 1))
        self.assertIn("[Баннеры](https://branzy.app/web_app/tasks?project=5&task=10)", table)
        self.assertIn("скидка 20% на все тарифы. → …для клиентов: скидка 30%", table)
        self.assertIn("| | Документ «Бриф»: Старт 20 декабря → Старт 15 декабря | |", table)
        self.assertIn("Ошибка: not_found", table)
        self.assertIn("Срок: — → 2026-12-15", table)
