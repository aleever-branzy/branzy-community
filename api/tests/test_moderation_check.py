"""Nightly moderation in the scheduler: thresholds, decay, growth, ban."""

import importlib.util
import sys
import unittest
from datetime import datetime, timedelta
from pathlib import Path
from types import ModuleType, SimpleNamespace
from unittest.mock import Mock, patch

SCHEDULER_DIR = Path(__file__).resolve().parents[1] / "SchedulerFlaskApp"
NOW = datetime(2026, 10, 7, 5, 0)


def load():
    sqlalchemy = ModuleType("sqlalchemy")
    sqlalchemy.text = lambda sql: sql
    models = ModuleType("db_config.config")
    models.db = SimpleNamespace(session=Mock())
    extensions = ModuleType("extensions")
    extensions.log = Mock()
    spec = importlib.util.spec_from_file_location("moderation_check_under_test", SCHEDULER_DIR / "moderation_check.py")
    module = importlib.util.module_from_spec(spec)
    with patch.dict(sys.modules, {"sqlalchemy": sqlalchemy, "db_config.config": models, "extensions": extensions}):
        spec.loader.exec_module(module)
    return module


def entry(**overrides):
    values = dict(id=1, user_id=7, score=0.2, last_checked_message_id=0)
    values.update(overrides)
    return values


def result(**scores):
    return SimpleNamespace(category_scores=SimpleNamespace(model_dump=lambda: dict(scores)))


def messages(count, start=1):
    return [{"id": start + i, "message": f"<p>text {i}</p>"} for i in range(count)]


CLEAN = result(harassment=0.1)
INSULT = result(harassment=0.95)


class ThresholdTests(unittest.TestCase):
    def test_only_real_violations_count(self):
        module = load()
        results = [
            result(harassment=0.6),                     # похоже на оскорбление, но ниже порога
            result(**{"harassment/threatening": 0.8}),  # API-имена с косой чертой
            result(harassment=0.9),
            result(sexual=0.99),                        # вне белого списка
            result(**{"self-harm/intent": 0.99}),       # вне белого списка
            result(**{"sexual/minors": 0.6}),
            CLEAN,
        ]
        confirmed, summary = module.count_violations(results)
        self.assertEqual(confirmed, 3)
        self.assertEqual(summary["checked"], 7)
        self.assertEqual(summary["categories"], ["harassment", "harassment_threatening", "sexual_minors"])


class CheckUserTests(unittest.TestCase):
    def run_check(self, module, subject, batch, results, reported=(), ban_ok=True):
        patches = {
            "_latest_new_messages": Mock(return_value=batch),
            "_reported_messages": Mock(return_value=list(reported)),
            "_moderate": Mock(return_value=results),
            "_save_entry": Mock(),
            "_delete_entry": Mock(),
            "_ban_user": Mock(return_value=ban_ok),
            "_mark_banned": Mock(),
            "_disconnect_user": Mock(),
        }
        with patch.multiple(module, **patches):
            outcome = module.check_user(subject, NOW)
        return outcome, patches

    def test_clean_check_halves_and_clears_below_threshold(self):
        module = load()
        outcome, calls = self.run_check(module, entry(score=0.1), messages(3), [CLEAN] * 3)
        self.assertEqual(outcome, "cleared")
        calls["_delete_entry"].assert_called_once_with(1)
        calls["_save_entry"].assert_not_called()

    def test_clean_check_keeps_user_while_score_is_high_enough(self):
        module = load()
        outcome, calls = self.run_check(module, entry(score=0.6), messages(3), [CLEAN] * 3)
        self.assertEqual(outcome, "decayed")
        kwargs = calls["_save_entry"].call_args.kwargs
        self.assertAlmostEqual(kwargs["score"], 0.3)
        self.assertEqual(kwargs["next_check_at"], NOW + timedelta(days=7))
        calls["_delete_entry"].assert_not_called()

    def test_no_new_messages_is_a_clean_week(self):
        module = load()
        outcome, calls = self.run_check(module, entry(score=0.4), [], [])
        self.assertEqual(outcome, "decayed")
        calls["_moderate"].assert_not_called()
        self.assertAlmostEqual(calls["_save_entry"].call_args.kwargs["score"], 0.2)

    def test_violations_add_a_tenth_each(self):
        module = load()
        results = [INSULT] * 5 + [CLEAN] * 45
        outcome, calls = self.run_check(module, entry(score=0.2), messages(50), results)
        self.assertEqual(outcome, "raised")
        kwargs = calls["_save_entry"].call_args.kwargs
        self.assertAlmostEqual(kwargs["score"], 0.7)
        self.assertEqual(kwargs["cursor"], 50)
        calls["_ban_user"].assert_not_called()

    def test_every_second_message_bans_the_first_night(self):
        module = load()
        results = [INSULT, CLEAN] * 25
        outcome, calls = self.run_check(module, entry(score=0.1), messages(50), results)
        self.assertEqual(outcome, "banned")
        self.assertEqual(calls["_save_entry"].call_args.kwargs["score"], 1.0)
        calls["_ban_user"].assert_called_once_with(7, NOW)
        calls["_mark_banned"].assert_called_once_with(1)

    def test_refused_ban_leaves_user_in_the_queue(self):
        module = load()
        outcome, calls = self.run_check(module, entry(score=0.1), messages(50), [INSULT] * 50, ban_ok=False)
        self.assertEqual(outcome, "raised")
        calls["_mark_banned"].assert_not_called()

    def test_reported_old_message_goes_in_the_same_batch_without_duplicates(self):
        module = load()
        batch = messages(3, start=100)
        reported = [batch[0], {"id": 5, "message": "<p>old reported</p>"}]
        outcome, calls = self.run_check(module, entry(), batch, [CLEAN] * 4, reported=reported)
        self.assertEqual(len(calls["_moderate"].call_args.args[0]), 4)
        self.assertEqual(calls["_save_entry"].call_args.kwargs["cursor"], 102)


class RunTests(unittest.TestCase):
    def test_one_failure_does_not_stop_the_rest(self):
        module = load()
        with patch.object(module, "_due_entries", return_value=[entry(id=1), entry(id=2, user_id=8)]), \
                patch.object(module, "check_user", side_effect=[RuntimeError("openai down"), "cleared"]):
            stats = module.run_moderation_check()
        self.assertEqual(stats["failed"], 1)
        self.assertEqual(stats["cleared"], 1)


if __name__ == "__main__":
    unittest.main()
