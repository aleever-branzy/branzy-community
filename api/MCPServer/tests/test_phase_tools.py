"""Contracts for phase tools and moving tasks between projects."""
import ast
import json
from pathlib import Path
from unittest import TestCase

NAMES = {
    '_tool_response', '_tool_text', '_error_body', '_normalized_name', '_load_task_context',
    '_resolve_task_status', '_load_phases', '_match_phase', '_resolve_phase', '_positive_ids',
    '_manage_phases_tool', '_move_tasks_tool',
}

COLUMNS = [{'id': 1, 'name': 'Задачи'}, {'id': 2, 'name': 'Разработка'}, {'id': 3, 'name': 'Готово'}]
PHASES = [{'id': 40, 'name': 'Asana-паритет'}]


class FakeApi:
    def __init__(self):
        self.tasks = {
            10: {'projectId': 5, 'name': 'parent', 'columnName': 'В работе', 'labels': [{'name': 'x'}]},
            11: {'projectId': 5, 'name': 'child', 'columnName': 'Готово'},
        }
        self.links = {
            10: [{'id': 11, 'name': 'child', 'role': 'child'}],
            11: [{'id': 10, 'name': 'parent', 'role': 'parent'}],
        }
        self.posts = []

    def __call__(self, method, path, payload=None):
        if method == 'POST':
            self.posts.append((path, payload))
            return True, {'status': 'ok'}, 200
        if path.startswith('/api/load_task/'):
            return True, self.tasks[int(path.rsplit('/', 1)[1])], 200
        if path.startswith('/api/load_linked_tasks/'):
            return True, {'tasks': self.links[int(path.rsplit('/', 1)[1])]}, 200
        if path.startswith('/api/load_columns/'):
            return True, COLUMNS, 200
        if path.startswith('/api/phases/'):
            return True, {'phases': PHASES}, 200
        raise AssertionError(path)


class PhaseToolTests(TestCase):
    def setUp(self):
        path = Path(__file__).resolve().parents[1] / 'app.py'
        tree = ast.parse(path.read_text())
        functions = [n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name in NAMES]
        self.api = FakeApi()
        ns = {
            'Any': object, 'json': json, 'MAX_BATCH_TASKS': 100, '_upstream': self.api,
            '_resolve_project': lambda args: (args['project_id'], None),
        }
        exec(compile(ast.Module(body=functions, type_ignores=[]), str(path), 'exec'), ns)
        self.move = ns['_move_tasks_tool']
        self.phases = ns['_manage_phases_tool']

    def body(self, result):
        return json.loads(result['content'][0]['text'])

    def test_move_maps_statuses_parent_first_and_sets_phase(self):
        result = self.move({'task_ids': [11, 10], 'project_id': 6,
                            'status_map': {'в работе': 'Разработка'}, 'phase': 'asana-паритет'})
        self.assertFalse(result['isError'])
        self.assertEqual([p for p, _ in self.api.posts], [
            '/api/migrate_tasks', '/api/update_task_column', '/api/update_task_column', '/api/set_task_phase'])
        self.assertEqual([(d['taskId'], d['targetColumnId']) for p, d in self.api.posts
                          if p == '/api/update_task_column'], [(10, 2), (11, 3)])
        self.assertEqual(self.api.posts[-1][1]['phaseId'], 40)
        self.assertEqual(self.body(result)['results'][0]['dropped_labels'], ['x'])

    def test_move_changes_nothing_when_a_status_has_no_match(self):
        result = self.move({'task_ids': [10, 11], 'project_id': 6})
        self.assertTrue(result['isError'])
        self.assertEqual(self.body(result)['error'], 'unmapped_statuses')
        self.assertEqual(self.api.posts, [])

    def test_move_reports_subtasks_left_behind(self):
        result = self.move({'task_ids': [10], 'project_id': 6, 'status_map': {'В работе': 2}})
        self.assertEqual(self.body(result)['subtasks_left_behind'][0]['id'], 11)

    def test_move_with_unknown_phase_changes_nothing(self):
        result = self.move({'task_ids': [11], 'project_id': 6, 'phase': 'нет такого'})
        self.assertEqual(self.body(result)['error'], 'phase_not_found')
        self.assertEqual(self.api.posts, [])

    def test_assign_requires_explicit_phase(self):
        result = self.phases({'action': 'assign_tasks', 'project_id': 6, 'task_ids': [10]})
        self.assertTrue(result['isError'])
        self.assertEqual(self.api.posts, [])
        self.phases({'action': 'assign_tasks', 'project_id': 6, 'task_ids': [10], 'phase': None})
        self.assertEqual(self.api.posts[-1][1]['phaseId'], None)

    def test_update_forwards_dates_in_api_names(self):
        self.phases({'action': 'update', 'project_id': 6, 'phase': 40, 'due_date': '2026-12-31'})
        self.assertEqual(self.api.posts[-1], ('/api/phases/update',
                         {'projectId': 6, 'phaseId': 40, 'dateTo': '2026-12-31'}))
