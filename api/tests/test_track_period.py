"""Regression checks for Roadmap period updates, isolated from live services."""
import ast
from datetime import date, datetime
from pathlib import Path
from types import SimpleNamespace
from unittest import TestCase, main
from unittest.mock import MagicMock, Mock


def load_route(namespace):
    path = Path(__file__).resolve().parents[1] / "BaseFlaskApp/routes/api/task_mutation_routes.py"
    tree = ast.parse(path.read_text())
    fn = next(n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == "update_track_period_api")
    fn.decorator_list = []
    exec(compile(ast.fix_missing_locations(ast.Module(body=[fn], type_ignores=[])), str(path), "exec"), namespace)
    return namespace["update_track_period_api"]


class TrackPeriodTests(TestCase):
    def setUp(self):
        self.payload = {"projectId": 8, "taskId": 9, "startDate": "2026-11-01", "endDate": "2026-11-20", "expectedStartDate": "2026-10-01", "expectedEndDate": "2026-11-15"}
        self.task = SimpleNamespace(date_to=date(2026, 11, 15), date_from=date(2026, 10, 1), due_time=None, notify_sent_at="sent")
        query = MagicMock()
        query.filter_by.return_value.with_for_update.return_value.first.return_value = self.task
        self.db = MagicMock()
        self.access = Mock(return_value=True)
        self.socket = Mock()
        self.ns = {"request": SimpleNamespace(get_json=lambda **kwargs: self.payload), "datetime": datetime, "date": date,
                   "api_current_user": SimpleNamespace(id=2), "TaskDbTable": SimpleNamespace(query=query),
                   "check_user_access_to_project": self.access, "db": self.db, "socketio": self.socket,
                   "make_task_change": Mock(return_value=object()), "touch_board": Mock(), "_safe_kafka_send": Mock(),
                   "jsonify": lambda value: value, "make_response": lambda body, status: (body, status)}
        self.route = load_route(self.ns)

    def test_period_updates_start_and_due_date(self):
        body, status = self.route()
        self.assertEqual(status, 200)
        self.assertEqual(self.task.date_from, date(2026, 11, 1))
        self.assertEqual(self.task.date_to, date(2026, 11, 20))
        self.assertIsNone(self.task.notify_sent_at)
        self.access.assert_called_once_with(user_id=2, project_id=8, permission="p_update_dates", require_write=True)
        self.socket.emit.assert_called_once()

    def test_conflict_never_overwrites_newer_dates(self):
        self.task.date_to = date(2026, 11, 16)
        body, status = self.route()
        self.assertEqual(status, 409)
        self.assertEqual(self.task.date_from, date(2026, 10, 1))
        self.db.session.commit.assert_not_called()
        self.socket.emit.assert_not_called()

    def test_reversed_period_and_permission_denial_do_not_write(self):
        self.payload["startDate"] = "2026-11-21"
        self.assertEqual(self.route()[1], 400)
        self.payload["startDate"] = "2026-11-01"
        self.access.return_value = False
        self.assertEqual(self.route()[1], 403)
        self.db.session.commit.assert_not_called()

    def test_start_only_and_due_only_are_allowed(self):
        self.payload.update(startDate="2026-11-01", endDate=None)
        self.assertEqual(self.route()[1], 200)
        self.assertIsNone(self.task.date_to)
        self.assertEqual(self.task.date_from, date(2026, 11, 1))


if __name__ == "__main__":
    main()
