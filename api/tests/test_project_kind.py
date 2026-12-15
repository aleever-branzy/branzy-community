"""Project-kind compatibility and authorization without a live database."""
import ast
from pathlib import Path
from types import SimpleNamespace
from unittest import TestCase, main
from unittest.mock import MagicMock, Mock

ROOT = Path(__file__).resolve().parents[1] / "BaseFlaskApp"


def load_functions(path, names, namespace):
    tree = ast.parse(path.read_text())
    functions = [node for node in tree.body if isinstance(node, ast.FunctionDef) and node.name in names]
    for node in functions:
        node.decorator_list = []
    exec(compile(ast.fix_missing_locations(ast.Module(body=functions, type_ignores=[])), str(path), "exec"), namespace)


class KindStorageTests(TestCase):
    def setUp(self):
        self.db = MagicMock()
        self.ns = {"db": self.db, "text": lambda value: value}
        load_functions(ROOT / "services/project_kind.py", {"project_kind_storage_ready", "get_project_kind", "set_project_kind"}, self.ns)

    def test_missing_migration_defaults_to_manual_without_querying_table(self):
        self.db.session.execute.return_value.scalar.return_value = None
        self.assertEqual(self.ns["get_project_kind"](7), "manual")
        self.assertEqual(self.db.session.execute.call_count, 1)

    def test_existing_project_defaults_manual_and_track_is_returned(self):
        self.db.session.execute.return_value.scalar.side_effect = ["project_kind_db_table", None, "project_kind_db_table", "track"]
        self.assertEqual(self.ns["get_project_kind"](7), "manual")
        self.assertEqual(self.ns["get_project_kind"](8), "track")

    def test_writes_require_migration_and_valid_kind(self):
        self.db.session.execute.return_value.scalar.return_value = None
        with self.assertRaises(RuntimeError): self.ns["set_project_kind"](7, "track")
        with self.assertRaises(ValueError): self.ns["set_project_kind"](7, "other")
        self.assertEqual(self.db.session.execute.call_count, 1)


class KindRouteTests(TestCase):
    def setUp(self):
        self.data = {"projectId": 7, "projectKind": "track"}
        self.project = SimpleNamespace(is_my_tasks=False)
        query = MagicMock()
        query.filter_by.return_value.first.return_value = self.project
        self.access = Mock(return_value=True)
        self.save = Mock()
        self.db = MagicMock()
        self.ns = {"request": SimpleNamespace(get_json=lambda **kw: self.data), "api_current_user": SimpleNamespace(id=2),
                   "ProjectDbTable": SimpleNamespace(query=query), "check_user_access_to_project": self.access,
                   "project_kind_storage_ready": Mock(return_value=True), "set_project_kind": self.save,
                   "db": self.db, "socketio": Mock(), "log": Mock(), "jsonify": lambda value: value,
                   "make_response": lambda body, status: (body, status)}
        load_functions(ROOT / "routes/api/project_routes.py", {"update_project_kind"}, self.ns)
        self.route = self.ns["update_project_kind"]

    def test_permission_required_and_no_write_on_denial(self):
        self.access.return_value = False
        self.assertEqual(self.route()[1], 403)
        self.save.assert_not_called()
        self.db.session.commit.assert_not_called()

    def test_kind_is_saved_and_broadcast(self):
        self.assertEqual(self.route()[1], 200)
        self.access.assert_called_once_with(user_id=2, project_id=7, permission="p_project_settings_entrance", require_write=True)
        self.save.assert_called_once_with(7, "track")
        self.db.session.commit.assert_called_once()
        self.ns["socketio"].emit.assert_called_once()

    def test_notification_failure_does_not_report_a_failed_save(self):
        self.ns["socketio"].emit.side_effect = RuntimeError("socket unavailable")
        self.assertEqual(self.route()[1], 200)
        self.db.session.commit.assert_called_once()

    def test_personal_project_and_missing_storage_cannot_be_changed(self):
        self.project.is_my_tasks = True
        self.assertEqual(self.route()[1], 400)
        self.project.is_my_tasks = False
        self.ns["project_kind_storage_ready"].return_value = False
        self.assertEqual(self.route()[1], 503)
        self.save.assert_not_called()


if __name__ == "__main__": main()
