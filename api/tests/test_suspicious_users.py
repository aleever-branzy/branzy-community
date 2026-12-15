"""Queueing of suspicious users at request time (block / report)."""

import importlib.util
import sys
import unittest
from datetime import datetime, timedelta
from pathlib import Path
from types import ModuleType, SimpleNamespace
from unittest.mock import Mock, patch

BASE_DIR = Path(__file__).resolve().parents[1] / "BaseFlaskApp"
NOW = datetime(2026, 10, 7, 5, 0)


def load():
    models = ModuleType("db_config.config")
    models.db = SimpleNamespace(session=Mock())
    for name in ("ContentReportDbTable", "MessagesDbTable", "SuspiciousUserDbTable", "UserDbTable"):
        setattr(models, name, Mock())
    spec = importlib.util.spec_from_file_location("suspicious_under_test", BASE_DIR / "services" / "suspicious_users.py")
    module = importlib.util.module_from_spec(spec)
    with patch.dict(sys.modules, {"db_config.config": models}):
        spec.loader.exec_module(module)
    return module, models


def row(**overrides):
    values = dict(user_id=7, score=0.2, status="pending", last_checked_message_id=0,
                  last_checked_at=None, next_check_at=NOW, last_check_summary=None)
    values.update(overrides)
    return SimpleNamespace(**values)


class PreCheckScoreTests(unittest.TestCase):
    def test_blocks_alone_cannot_exceed_the_cap(self):
        module, models = load()
        models.db.session.get.return_value = SimpleNamespace(blocked_by_user_ids=list(range(30)))
        subject = row(score=0.0)
        models.SuspiciousUserDbTable.query.filter_by.return_value.with_for_update.return_value.first.return_value = subject
        module.register_block(7, 1)
        self.assertEqual(subject.score, module.PRE_CHECK_SCORE_CAP)

    def test_report_never_lowers_a_score_that_is_above_the_cap(self):
        module, models = load()
        subject = row(score=0.8, next_check_at=NOW + timedelta(days=5))
        models.SuspiciousUserDbTable.query.filter_by.return_value.with_for_update.return_value.first.return_value = subject
        module.register_report(7, 1)
        self.assertEqual(subject.score, 0.8)
        self.assertLessEqual(subject.next_check_at, datetime.utcnow())

    def test_self_report_is_ignored(self):
        module, models = load()
        module.register_report(7, 7)
        models.db.session.commit.assert_not_called()


if __name__ == "__main__":
    unittest.main()
