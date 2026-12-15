"""Правила согласования без базы: cd api && python -m unittest tests.test_approval_flow -v"""
import importlib.util
import os
import unittest
from datetime import datetime, timedelta
from types import SimpleNamespace

_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "BaseFlaskApp", "services", "approval_flow.py",
)
_spec = importlib.util.spec_from_file_location("approval_flow_under_test", _PATH)
flow = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(flow)

MONDAY = datetime(2026, 12, 7, 10, 0)


def build(*stage_users, days=2):
    """build([1, 2], [3]) — два этапа; id строки участника равен id пользователя."""
    approval = SimpleNamespace(status=None, round=1, finished_at=None)
    stages, members = [], []
    for position, users in enumerate(stage_users):
        stages.append(SimpleNamespace(
            id=position + 100, position=position, days=days, status=flow.WAITING,
            started_at=None, due_at=None, finished_at=None,
        ))
        members.extend(member(uid, position + 100) for uid in users)
    flow.start(approval, stages, members, MONDAY)
    return approval, stages, members


def member(uid, stage_id, parent_id=None, due_at=None):
    return SimpleNamespace(
        id=uid, stage_id=stage_id, user_id=uid, parent_id=parent_id, due_at=due_at,
        decision=None, decided_at=None, reminded_at=None,
    )


def decisions(members):
    return {item.user_id: item.decision for item in members}


class WorkingDays(unittest.TestCase):
    def test_weekend_is_skipped(self):
        friday = datetime(2026, 12, 11, 18, 0)
        self.assertEqual(flow.add_working_days(friday, 1), datetime(2026, 12, 14, 18, 0))
        self.assertEqual(flow.add_working_days(friday, 3), datetime(2026, 12, 16, 18, 0))

    def test_start_on_weekend_gives_a_full_monday(self):
        saturday = datetime(2026, 12, 12, 15, 0)
        self.assertEqual(flow.add_working_days(saturday, 1), datetime(2026, 12, 15, 0, 0))


class Route(unittest.TestCase):
    def test_stages_go_one_after_another(self):
        approval, stages, members = build([1, 2], [3], [4])
        with self.assertRaises(flow.ApprovalError):
            flow.decide(approval, stages, members, 3, flow.APPROVED, MONDAY)

        _, notices = flow.decide(approval, stages, members, 1, flow.APPROVED, MONDAY)
        self.assertEqual(notices, [])
        _, notices = flow.decide(approval, stages, members, 2, flow.APPROVED, MONDAY)
        self.assertEqual(notices, [flow.Notice("assigned", 3)])
        flow.decide(approval, stages, members, 3, flow.APPROVED, MONDAY)
        _, notices = flow.decide(approval, stages, members, 4, flow.APPROVED, MONDAY)

        self.assertEqual(notices, [flow.Notice("approved", None)])
        self.assertEqual(approval.status, flow.APPROVED)

    def test_rejection_waits_for_the_rest_of_the_stage(self):
        approval, stages, members = build([1, 2], [3])
        flow.decide(approval, stages, members, 1, flow.REJECTED, MONDAY)
        self.assertEqual(approval.status, flow.ACTIVE)

        _, notices = flow.decide(approval, stages, members, 2, flow.APPROVED, MONDAY)

        self.assertEqual(notices, [flow.Notice("rejected", None)])
        self.assertEqual(approval.status, flow.REJECTED)
        self.assertEqual(stages[1].status, flow.WAITING)

    def test_resend_continues_from_rejected_stage(self):
        approval, stages, members = build([1], [2, 3], [4])
        flow.decide(approval, stages, members, 1, flow.APPROVED, MONDAY)
        flow.decide(approval, stages, members, 2, flow.APPROVED, MONDAY)
        flow.decide(approval, stages, members, 3, flow.REJECTED, MONDAY)

        notices = flow.resend(approval, stages, members, MONDAY)

        self.assertEqual(notices, [flow.Notice("assigned", 3)])
        self.assertEqual(approval.round, 2)
        self.assertEqual(decisions(members), {1: flow.APPROVED, 2: flow.APPROVED, 3: None, 4: None})

    def test_withdrawn_accepts_no_decisions(self):
        approval, stages, members = build([1])
        flow.withdraw(approval, MONDAY)
        with self.assertRaises(flow.ApprovalError):
            flow.decide(approval, stages, members, 1, flow.APPROVED, MONDAY)


class Deadlines(unittest.TestCase):
    def test_silence_is_consent_and_next_stage_gets_its_own_term(self):
        approval, stages, members = build([1], [2])
        later = stages[0].due_at + timedelta(minutes=1)

        decided, notices = flow.expire(approval, stages, members, later)

        self.assertEqual([item.user_id for item in decided], [1])
        self.assertEqual(notices, [flow.Notice("auto", 1), flow.Notice("assigned", 2)])
        self.assertEqual(members[0].decision, flow.AUTO)
        self.assertEqual(stages[1].due_at, flow.add_working_days(later, 2))

    def test_nothing_happens_before_the_term_and_on_second_run(self):
        approval, stages, members = build([1])
        self.assertEqual(flow.expire(approval, stages, members, MONDAY), ([], []))
        later = stages[0].due_at
        flow.expire(approval, stages, members, later)
        self.assertEqual(flow.expire(approval, stages, members, later), ([], []))

    def test_explicit_rejection_beats_silence(self):
        approval, stages, members = build([1, 2], [3])
        flow.decide(approval, stages, members, 1, flow.REJECTED, MONDAY)

        flow.expire(approval, stages, members, stages[0].due_at)

        self.assertEqual(members[1].decision, flow.AUTO)
        self.assertEqual(approval.status, flow.REJECTED)

    def test_reminder_once_and_not_right_after_assignment(self):
        approval, stages, members = build([1], days=1)
        self.assertEqual(flow.due_reminders(approval, stages, members, MONDAY), [])
        later = stages[0].due_at - timedelta(hours=3)
        self.assertEqual(flow.due_reminders(approval, stages, members, later), members)
        members[0].reminded_at = later
        self.assertEqual(flow.due_reminders(approval, stages, members, later), [])


class Delegation(unittest.TestCase):
    def delegate(self, approval, stages, members, parent, user_ids, days=None):
        new_ids, due_at = flow.delegation_due(
            approval, stages, members, parent, user_ids, days, MONDAY
        )
        members.extend(member(uid, parent.stage_id, parent.id, due_at) for uid in new_ids)
        return due_at

    def test_term_cannot_exceed_the_delegator_term(self):
        approval, stages, members = build([1], days=2)
        due_at = self.delegate(approval, stages, members, members[0], [5], days=10)
        self.assertEqual(due_at, members[0].due_at)

    def test_delegator_has_the_final_word(self):
        approval, stages, members = build([1], [2])
        self.delegate(approval, stages, members, members[0], [5])
        flow.decide(approval, stages, members, 5, flow.REJECTED, MONDAY)
        self.assertEqual(approval.status, flow.ACTIVE)

        flow.decide(approval, stages, members, 1, flow.APPROVED, MONDAY)

        self.assertEqual(stages[0].status, flow.APPROVED)

    def test_silent_delegator_inherits_refusal(self):
        approval, stages, members = build([1])
        self.delegate(approval, stages, members, members[0], [5])
        self.delegate(approval, stages, members, members[1], [6])
        flow.decide(approval, stages, members, 6, flow.REJECTED, MONDAY)

        flow.expire(approval, stages, members, stages[0].due_at)

        self.assertEqual(decisions(members), {1: "auto_rejected", 5: "auto_rejected", 6: "rejected"})
        self.assertEqual(approval.status, flow.REJECTED)

    def test_limits(self):
        approval, stages, members = build([1, 2])
        with self.assertRaises(flow.ApprovalError):
            self.delegate(approval, stages, members, members[0], [2])


class Fingerprint(unittest.TestCase):
    def test_changes_with_content_not_with_order(self):
        docs = [(1, None, "a"), (2, "Plan", "b")]
        first = flow.content_fingerprint("t", None, None, docs, [])
        self.assertEqual(first, flow.content_fingerprint("t", None, None, docs[::-1], []))
        self.assertNotEqual(first, flow.content_fingerprint("t", None, None, docs, [(3, "x", None, None)]))


if __name__ == "__main__":
    unittest.main()
