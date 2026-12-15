"""Contact search keeps chat priority across merged people and group pages."""

import ast
import unittest
from pathlib import Path
from unittest.mock import Mock


class SearchContactOrderTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        source = Path(__file__).resolve().parents[1] / "BaseFlaskApp/routes/api/search_routes.py"
        module = ast.parse(source.read_text())
        function = next(
            node for node in module.body
            if isinstance(node, ast.FunctionDef) and node.name == "_search_contacts"
        )
        namespace = {"SEARCH_LIMIT": 20}
        exec(compile(ast.Module(body=[function], type_ignores=[]), str(source), "exec"), namespace)
        cls.search_contacts = staticmethod(namespace["_search_contacts"])
        cls.namespace = namespace

    def test_chat_contacts_precede_other_people_across_pages(self):
        people = [
            {"id": 1, "fullName": "Anna", "hasChat": True, "sameCompany": False},
            {"id": 2, "fullName": "Zoe", "hasChat": False, "sameCompany": True},
            {"id": 3, "fullName": "Bella", "hasChat": False, "sameCompany": False},
        ]
        groups = [{"id": 10, "title": "Team"}]

        self.namespace["_search_people"] = Mock(side_effect=lambda q, offset, limit: people[:limit])
        self.namespace["_search_groups"] = Mock(side_effect=lambda q, offset, limit: groups[:limit])
        first = self.search_contacts("a", offset=0, limit=2)
        second = self.search_contacts("a", offset=2, limit=2)

        self.assertEqual([(item["kind"], item["id"]) for item in first + second], [
            ("person", 1), ("group", 10), ("person", 2), ("person", 3),
        ])
        self.assertTrue(first[1]["hasChat"])
        self.assertFalse(second[0]["hasChat"])


if __name__ == "__main__":
    unittest.main()
