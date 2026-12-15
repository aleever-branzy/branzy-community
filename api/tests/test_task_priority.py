"""Database-free coverage of legacy compatibility and strict priority writes."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "BaseFlaskApp"))
from services.task_priority import (  # noqa: E402
    PRIORITY_INT_TO_TEXT, PRIORITY_LABELS_RU, VALID_PRIORITY_INTS,
    normalize_task_priority, parse_task_priority,
)


class TaskPriorityTests(unittest.TestCase):
    def test_old_absence_becomes_standard(self):
        for value in (None, 0, "0", "none", " NONE ", "", " ", "low", 1):
            with self.subTest(value=value):
                self.assertEqual(parse_task_priority(value), 1)

    def test_higher_priorities_keep_their_values(self):
        for key, number in (("medium", 2), ("high", 3), ("critical", 4)):
            for value in (key, number, str(number), f" {key.upper()} "):
                with self.subTest(value=value):
                    self.assertEqual(parse_task_priority(value), number)

    def test_invalid_writes_are_rejected(self):
        for value in (True, False, -1, 5, 2.5, "urgent", "2.5", {}, []):
            with self.subTest(value=value):
                self.assertIsNone(parse_task_priority(value))

    def test_read_fallback_and_canonical_labels(self):
        self.assertEqual(normalize_task_priority("unknown"), 1)
        self.assertEqual(VALID_PRIORITY_INTS, {1, 2, 3, 4})
        self.assertEqual(PRIORITY_INT_TO_TEXT[1], "low")
        self.assertEqual(PRIORITY_LABELS_RU[1], "Стандартный")


if __name__ == "__main__":
    unittest.main()
