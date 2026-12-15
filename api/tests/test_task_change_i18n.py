"""Small, database-free checks for stored task-change events and rendering."""

import os
import sys
import types
import unittest
from datetime import datetime
from string import Formatter
from unittest.mock import patch

BASE_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "BaseFlaskApp")
sys.path.insert(0, BASE_DIR)

from services.task_change_i18n import (  # noqa: E402
    CHANGE_TEMPLATES,
    make_task_change,
    render_task_change,
)


class TaskChangeI18nTests(unittest.TestCase):
    def test_catalog_has_same_keys_and_named_parameters_in_both_languages(self):
        self.assertEqual(set(CHANGE_TEMPLATES["ru"]), set(CHANGE_TEMPLATES["en"]))
        for key in CHANGE_TEMPLATES["ru"]:
            fields = []
            for locale in ("ru", "en"):
                fields.append({name for _, name, _, _ in Formatter().parse(
                    CHANGE_TEMPLATES[locale][key]
                ) if name})
            self.assertEqual(fields[0], fields[1], key)

    def test_render_uses_viewer_language_and_keeps_parameter_verbatim(self):
        params = {"column_name": "В работе"}
        self.assertEqual(
            render_task_change("change_column", params, None, "en"),
            "Moved to column В работе",
        )
        self.assertEqual(
            render_task_change("change_column", params, None, "ru"),
            "Перенесена в колонку В работе",
        )
        self.assertEqual(
            render_task_change("add_subscriber", {"user_name": "Алексей"}, None, "en"),
            "Алексей added to the task",
        )
        self.assertEqual(
            render_task_change("change_budget", {"amount": "1500.00"}, None, "en"),
            "Budget changed to 1500.00",
        )

    def test_legacy_and_unknown_language_fallback(self):
        self.assertEqual(render_task_change(None, None, "Старый текст", "en"), "Старый текст")
        self.assertEqual(render_task_change("create", {}, None, "unknown"), "Задача создана")
        self.assertEqual(
            render_task_change("change_column", {}, None, "en"), "Task changed"
        )

    def test_new_row_contains_only_key_and_parameter_snapshot(self):
        class FakeChangesDbTable:
            def __init__(self, **values):
                self.values = values

        config = types.ModuleType("db_config.config")
        config.ChangesDbTable = FakeChangesDbTable
        package = types.ModuleType("db_config")
        package.__path__ = []
        now = datetime(2026, 9, 28)
        with patch.dict(sys.modules, {"db_config": package, "db_config.config": config}):
            row = make_task_change(
                task_id=1, user_id=2, change_key="add_subscriber",
                change_params={"user_name": "Алексей"}, registration_datetime=now,
            )
        self.assertEqual(row.values["change_key"], "add_subscriber")
        self.assertEqual(row.values["change_params"], {"user_name": "Алексей"})
        self.assertNotIn("change", row.values)
        self.assertEqual(row.values["registration_datetime"], now)
        with patch.dict(sys.modules, {"db_config": package, "db_config.config": config}):
            with self.assertRaises(ValueError):
                make_task_change(task_id=1, user_id=2, change_key="missing_key")


if __name__ == "__main__":
    unittest.main()
