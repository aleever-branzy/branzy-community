import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "BaseFlaskApp"))

from services.task_dependencies import creates_cycle  # noqa: E402


class CreatesCycleTests(unittest.TestCase):
    def test_self_link(self):
        self.assertTrue(creates_cycle([], 1, 1))

    def test_independent_tasks(self):
        self.assertFalse(creates_cycle([], 1, 2))

    def test_direct_reverse(self):
        self.assertTrue(creates_cycle([(1, 2)], 2, 1))

    def test_chain_closes(self):
        self.assertTrue(creates_cycle([(1, 2), (2, 3)], 3, 1))

    def test_chain_extends(self):
        self.assertFalse(creates_cycle([(1, 2), (2, 3)], 3, 4))

    def test_diamond_is_not_a_cycle(self):
        self.assertFalse(creates_cycle([(1, 2), (1, 3), (2, 4)], 3, 4))

    def test_existing_loop_elsewhere_does_not_hang(self):
        self.assertFalse(creates_cycle([(5, 6), (6, 5)], 1, 2))


if __name__ == "__main__":
    unittest.main()
