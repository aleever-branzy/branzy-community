"""Правила напоминаний совят: python -m unittest tests.test_task_nudges -v"""
import os
import sys
import unittest
from datetime import date, datetime, timedelta

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "BaseFlaskApp"))

from services.task_nudges import classify, normalize_settings, own_tasks  # noqa: E402

TODAY = date(2026, 12, 14)


def ago(days):
    return TODAY - timedelta(days=days)


def check(due=None, moved=None, created=None, column=1, **changes):
    return classify(due, moved, created, column, TODAY, normalize_settings(None, changes))


class ClassifyTests(unittest.TestCase):
    def test_only_own_tasks_responsible_wins_over_participants(self):
        links = [(1, 10, True), (1, 20, False), (2, 10, False), (2, 20, False), (3, 30, False)]
        self.assertEqual(own_tasks(links, 10), {1, 2})
        self.assertEqual(own_tasks(links, 20), {2})

    def test_dated_task_is_only_checked_for_overdue(self):
        self.assertEqual(check(due=ago(3), moved=ago(40)), ("overdue", 3))
        self.assertIsNone(check(due=TODAY, moved=ago(40)))
        self.assertIsNone(check(due=ago(3), moved=ago(40), overdue=False))

    def test_undated_task_is_stale_after_the_chosen_days(self):
        self.assertIsNone(check(moved=ago(14)))
        self.assertEqual(check(moved=ago(15)), ("stale", 15))
        self.assertIsNone(check(moved=ago(15), staleDays=30))
        self.assertIsNone(check(moved=ago(15), stale=False))

    def test_muted_column_is_silent(self):
        self.assertIsNone(check(due=ago(3), column=7, mutedColumnIds=[7]))

    def test_falls_back_to_creation_date(self):
        created = datetime.combine(ago(20), datetime.min.time())
        self.assertEqual(check(created=created), ("stale", 20))

    def test_garbage_settings_fall_back_to_defaults(self):
        settings = normalize_settings({"frequency": "sometimes", "staleDays": 0, "overdue": "no"})
        self.assertEqual((settings["frequency"], settings["staleDays"], settings["overdue"]), ("day", 14, True))


if __name__ == "__main__":
    unittest.main()
