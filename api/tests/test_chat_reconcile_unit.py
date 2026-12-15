"""Isolated authorization and visibility checks for cached-message reconciliation."""
import ast
import pathlib
import types
import unittest

SOURCE = pathlib.Path(__file__).resolve().parents[1] / "BaseFlaskApp/routes/api/message_routes.py"


class Field:
    def __init__(self, name):
        self.name = name
    def __eq__(self, value):
        return lambda row: getattr(row, self.name) == value
    def in_(self, values):
        return lambda row: getattr(row, self.name) in values


class Query:
    def __init__(self, rows):
        self.rows = list(rows)
    def with_entities(self, *_args):
        return self
    def filter_by(self, **kwargs):
        return Query(row for row in self.rows if all(getattr(row, k, None) == v for k, v in kwargs.items()))
    def filter(self, *predicates):
        return Query(row for row in self.rows if all(predicate(row) for predicate in predicates))
    def first(self):
        return next(iter(self.rows), None)
    def all(self):
        return self.rows


def route(data, *, authorized=True):
    tree = ast.parse(SOURCE.read_text())
    node = next(node for node in tree.body if isinstance(node, ast.FunctionDef) and node.name == "reconcile_chat_messages")
    node.decorator_list = []
    module = ast.fix_missing_locations(ast.Module(body=[node], type_ignores=[]))
    messages = [
        types.SimpleNamespace(id=1, chat_id=7, deleted=False, thread_id=None, user_id=10),
        types.SimpleNamespace(id=2, chat_id=7, deleted=True, thread_id=None, user_id=10),
        types.SimpleNamespace(id=3, chat_id=8, deleted=False, thread_id=None, user_id=10),
        types.SimpleNamespace(id=4, chat_id=7, deleted=False, thread_id=None, user_id=11),
        types.SimpleNamespace(id=5, chat_id=7, deleted=False, thread_id=None, user_id=10),
    ]
    message_model = types.SimpleNamespace(query=Query(messages), **{name: Field(name) for name in ('id', 'chat_id', 'deleted', 'thread_id')})
    context = {
        'request': types.SimpleNamespace(get_json=lambda **_: data),
        'ChatDbTable': types.SimpleNamespace(query=Query([types.SimpleNamespace(id=7, deleted=False)])),
        'UserChatLinkDbTable': types.SimpleNamespace(query=Query([types.SimpleNamespace(chat_id=7, user_id=42)])),
        'MessagesDbTable': message_model,
        'api_current_user': types.SimpleNamespace(id=42),
        'user_has_effective_chat_access': lambda **_: authorized,
        'get_reported_message_ids': lambda _: [5],
        'blocked_ids': lambda _: {11},
        '_hidden_authors_filter': lambda hidden: lambda row: row.user_id not in hidden,
        'make_response': lambda body, status: (body, status),
        'jsonify': lambda value: value,
    }
    exec(compile(module, str(SOURCE), 'exec'), context)
    return context['reconcile_chat_messages']()


class ChatReconciliationTests(unittest.TestCase):
    def test_deleted_other_chat_blocked_and_reported_ids_are_missing(self):
        result = route({'chatId': 7, 'ids': [1, 2, 3, 4, 5, 99]})
        self.assertEqual(result, {'missingIds': [2, 3, 4, 5, 99]})

    def test_denies_access_before_disclosing_ids(self):
        self.assertEqual(route({'chatId': 7, 'ids': [1]}, authorized=False)[1], 400)

    def test_rejects_invalid_and_oversized_input(self):
        self.assertEqual(route([1, 2])[1], 400)
        self.assertEqual(route({'chatId': 7, 'ids': list(range(501))})[1], 400)
        self.assertEqual(route({'chatId': 7, 'ids': [-1]})[1], 400)
        self.assertEqual(route({'chatId': 7, 'ids': [2**100]})[1], 400)
        self.assertEqual(route({'chatId': 7, 'ids': ['bad']})[1], 400)


if __name__ == '__main__':
    unittest.main()
