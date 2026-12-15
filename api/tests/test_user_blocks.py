"""Block lists on user rows: pair writes, limit, idempotency, socket skip list."""

import importlib.util
import sys
import unittest
from pathlib import Path
from types import ModuleType, SimpleNamespace
from unittest.mock import Mock, patch

BASE_DIR = Path(__file__).resolve().parents[1] / "BaseFlaskApp"


def load_module(users):
    models = ModuleType("db_config.config")
    models.db = SimpleNamespace(session=Mock())
    models.UserDbTable = Mock()
    models.UserDbTable.id.in_ = Mock()
    ordered = models.UserDbTable.query.filter.return_value.order_by.return_value
    ordered.with_for_update.return_value.all.return_value = users
    spec = importlib.util.spec_from_file_location("user_blocks_under_test", BASE_DIR / "services" / "user_blocks.py")
    module = importlib.util.module_from_spec(spec)
    with patch.dict(sys.modules, {"db_config.config": models}):
        spec.loader.exec_module(module)
    return module, models


def user(uid, out=None, by=None):
    return SimpleNamespace(id=uid, blocked_user_ids=list(out or []), blocked_by_user_ids=list(by or []))


class BlockPairTests(unittest.TestCase):
    def test_block_writes_both_mirrors_in_one_commit(self):
        a, b = user(1), user(2)
        module, models = load_module([a, b])
        self.assertEqual(module.block_user_pair(1, 2), module.BLOCKED)
        self.assertEqual(a.blocked_user_ids, [2])
        self.assertEqual(b.blocked_by_user_ids, [1])
        models.db.session.commit.assert_called_once()

    def test_repeat_block_is_idempotent(self):
        a, b = user(1, out=[2]), user(2, by=[1])
        module, models = load_module([a, b])
        self.assertEqual(module.block_user_pair(1, 2), module.ALREADY_BLOCKED)
        self.assertEqual(a.blocked_user_ids, [2])
        models.db.session.commit.assert_not_called()

    def test_limit_is_enforced(self):
        a, b = user(1, out=list(range(100, 200))), user(2)
        module, _ = load_module([a, b])
        self.assertEqual(module.MAX_BLOCKED_USERS, 100)
        self.assertEqual(module.block_user_pair(1, 2), module.LIMIT_REACHED)
        self.assertEqual(b.blocked_by_user_ids, [])

    def test_self_block_and_unknown_user_are_refused(self):
        module, _ = load_module([user(1)])
        self.assertEqual(module.block_user_pair(1, 1), module.SELF_BLOCK)
        self.assertEqual(module.block_user_pair(1, 2), module.USER_NOT_FOUND)

    def test_unblock_clears_both_mirrors(self):
        a, b = user(1, out=[2, 3]), user(2, by=[1])
        module, _ = load_module([a, b])
        self.assertTrue(module.unblock_user_pair(1, 2))
        self.assertEqual(a.blocked_user_ids, [3])
        self.assertEqual(b.blocked_by_user_ids, [])
        self.assertFalse(module.unblock_user_pair(1, 2))

    def test_malformed_values_are_ignored(self):
        module, _ = load_module([])
        self.assertEqual(module.blocked_ids(SimpleNamespace(blocked_user_ids=[1, "x", None, "3"])), {1, 3})
        self.assertEqual(module.blocked_ids(SimpleNamespace(blocked_user_ids=None)), set())


class SkipSidTests(unittest.TestCase):
    def test_no_blockers_means_plain_broadcast(self):
        module, _ = load_module([])
        self.assertIsNone(module.merge_skip_sids(None, user(1)))
        self.assertEqual(module.merge_skip_sids("own", user(1)), "own")

    def test_blockers_sessions_are_skipped_with_own_socket(self):
        module, _ = load_module([])
        store = SimpleNamespace(user_session_ids=lambda uid: {f"sid-{uid}"})
        presence = ModuleType("services.presence_store")
        presence.get_presence_store = lambda: store
        with patch.dict(sys.modules, {"services.presence_store": presence}):
            result = module.merge_skip_sids("own", user(1, by=[7]))
        self.assertEqual(sorted(result), ["own", "sid-7"])


if __name__ == "__main__":
    unittest.main()
