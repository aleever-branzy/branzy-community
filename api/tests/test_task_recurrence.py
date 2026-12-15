"""Database-free checks for recurring task rules and next-due calculation."""

import os
import sys
import unittest
from datetime import date, timedelta

BASE_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "BaseFlaskApp")
sys.path.insert(0, BASE_DIR)

from services.task_recurrence import (  # noqa: E402
    anchored_rule,
    next_due_date,
    normalize_rule,
    reset_checklists,
    shift_date,
    shift_period,
)

LONG_AGO = date(2000, 1, 1)


class NormalizeRuleTests(unittest.TestCase):
    def test_empty_means_off(self):
        self.assertIsNone(normalize_rule(None))
        self.assertIsNone(normalize_rule({}))

    def test_defaults_and_cleanup(self):
        self.assertEqual(
            normalize_rule({"freq": "WEEKLY", "weekdays": [4, 0, 4]}),
            {"freq": "weekly", "interval": 1, "mode": "on_close", "weekdays": [0, 4]},
        )

    def test_invalid_rules_are_rejected(self):
        for raw in (
            "daily",
            {"freq": "hourly"},
            {"freq": "daily", "interval": 0},
            {"freq": "daily", "interval": 100},
            {"freq": "weekly", "weekdays": [7]},
            {"freq": "monthly", "month_day": 32},
            {"freq": "daily", "mode": "calendar"},
        ):
            with self.assertRaises(ValueError, msg=raw):
                normalize_rule(raw)


class NextDueDateTests(unittest.TestCase):
    def test_daily_interval(self):
        rule = {"freq": "daily", "interval": 3}
        self.assertEqual(next_due_date(rule, date(2026, 12, 6), LONG_AGO), date(2026, 12, 9))

    def test_weekly_defaults_to_weekday_of_due_date(self):
        rule = {"freq": "weekly"}
        # 2026-12-04 — пятница
        self.assertEqual(next_due_date(rule, date(2026, 12, 4), LONG_AGO), date(2026, 12, 11))

    def test_weekly_picks_next_selected_weekday(self):
        rule = {"freq": "weekly", "weekdays": [0, 4]}  # пн, пт
        self.assertEqual(next_due_date(rule, date(2026, 12, 4), LONG_AGO), date(2026, 12, 7))
        self.assertEqual(next_due_date(rule, date(2026, 12, 7), LONG_AGO), date(2026, 12, 11))

    def test_weekly_every_second_week(self):
        rule = {"freq": "weekly", "interval": 2, "weekdays": [0]}
        self.assertEqual(next_due_date(rule, date(2026, 12, 7), LONG_AGO), date(2026, 12, 21))

    def test_monthly_clamps_to_month_end(self):
        rule = {"freq": "monthly"}
        self.assertEqual(next_due_date(rule, date(2026, 1, 31), LONG_AGO), date(2026, 2, 28))
        # число берётся от исходного срока, а не от прижатого
        self.assertEqual(next_due_date(rule, date(2026, 2, 28), LONG_AGO), date(2026, 3, 28))

    def test_monthly_fixed_day(self):
        rule = {"freq": "monthly", "month_day": 31}
        self.assertEqual(next_due_date(rule, date(2026, 1, 15), LONG_AGO), date(2026, 2, 28))

    def test_yearly_leap_day(self):
        rule = {"freq": "yearly"}
        self.assertEqual(next_due_date(rule, date(2028, 2, 29), LONG_AGO), date(2029, 2, 28))

    def test_overdue_catches_up_to_today(self):
        rule = {"freq": "daily"}
        self.assertEqual(
            next_due_date(rule, date(2026, 11, 1), date(2026, 12, 6)), date(2026, 12, 6)
        )

    def test_due_today_is_kept(self):
        rule = {"freq": "weekly", "weekdays": [0]}
        # 2026-12-07 — понедельник
        self.assertEqual(
            next_due_date(rule, date(2026, 11, 30), date(2026, 12, 7)), date(2026, 12, 7)
        )

    def test_missing_rule_raises(self):
        with self.assertRaises(ValueError):
            next_due_date(None, date(2026, 12, 6))


class AnchorDayTests(unittest.TestCase):
    """Копии создаются одна из другой: опорное число не должно теряться."""

    def chain(self, rule, due, steps):
        rule = normalize_rule(rule)
        dates = []
        for _ in range(steps):
            following = next_due_date(rule, due, LONG_AGO)
            rule = anchored_rule(rule, due)
            due = following
            dates.append(due)
        return dates

    def test_monthly_returns_to_31(self):
        self.assertEqual(
            self.chain({"freq": "monthly"}, date(2027, 1, 31), 3),
            [date(2027, 2, 28), date(2027, 3, 31), date(2027, 4, 30)],
        )

    def test_yearly_returns_to_leap_day(self):
        self.assertEqual(
            self.chain({"freq": "yearly"}, date(2028, 2, 29), 4)[-1], date(2032, 2, 29)
        )

    def test_moved_due_date_wins_over_anchor(self):
        rule = {"freq": "monthly", "anchor_day": 31}
        self.assertEqual(next_due_date(rule, date(2027, 2, 15), LONG_AGO), date(2027, 3, 15))

    def test_anchor_only_for_monthly_and_yearly(self):
        self.assertNotIn("anchor_day", normalize_rule({"freq": "daily", "anchor_day": 5}))
        self.assertNotIn("anchor_day", anchored_rule(normalize_rule({"freq": "weekly"}), date(2027, 1, 1)))


class ShiftPeriodTests(unittest.TestCase):
    def test_keeps_length(self):
        self.assertEqual(
            shift_period(date(2026, 12, 1), date(2026, 12, 5), date(2026, 12, 19)),
            date(2026, 12, 15),
        )

    def test_without_start_date(self):
        self.assertIsNone(shift_period(None, date(2026, 12, 5), date(2026, 12, 19)))


class SubtaskDateTests(unittest.TestCase):
    def test_moves_with_parent(self):
        delta = date(2027, 1, 10) - date(2026, 12, 10)
        self.assertEqual(shift_date(date(2026, 12, 5), delta), date(2027, 1, 5))

    def test_without_date_or_parent_due(self):
        self.assertIsNone(shift_date(None, timedelta(days=7)))
        self.assertIsNone(shift_date(date(2026, 12, 5), None))


class ResetChecklistsTests(unittest.TestCase):
    def test_unchecks_both_formats(self):
        html, content_json = reset_checklists(
            '<li data-type="taskItem" data-checked="true">Сверить</li>',
            '{"version":1,"blocks":[{"type":"to_do","checked":true,"content":[{"text":"Сверить"}]}]}',
        )
        self.assertIn('data-checked="false"', html)
        self.assertIn('"checked": false', content_json)
        self.assertIn("Сверить", content_json)

    def test_empty_and_broken_stay(self):
        self.assertEqual(reset_checklists(None, None), (None, None))
        self.assertEqual(reset_checklists("", "not json"), ("", "not json"))


if __name__ == "__main__":
    unittest.main()
