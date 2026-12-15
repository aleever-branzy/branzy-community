"""Функция новостей голосового агента, чистая логика: python3 -m unittest tests.test_voice_news -v"""
import os
import sys
import unittest
from datetime import date

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "BaseFlaskApp"))

from services import voice_apply as apply  # noqa: E402
from services import voice_news as news  # noqa: E402
from services import voice_tasks as tasks_lib  # noqa: E402

TODAY = date(2026, 12, 15)


class ExtractionTests(unittest.TestCase):
    def test_due_date_change(self):
        raw = '{"change": "due_date", "subject": "поставка оборудования", "new_date": "2026-12-24", "reason": "задержка на таможне"}'
        data = news.parse_extraction(raw, TODAY)
        self.assertEqual(data["change"], "due_date")
        self.assertEqual(data["new_date"], date(2026, 12, 24))
        self.assertEqual(data["reason"], "задержка на таможне")

    def test_past_date_is_not_a_change(self):
        data = news.parse_extraction('{"change": "due_date", "subject": "поставка", "new_date": "2026-12-01"}', TODAY)
        self.assertEqual(data["change"], "other")
        self.assertIsNone(data["new_date"])

    def test_due_date_without_usable_date_becomes_update_note(self):
        data = news.parse_extraction('{"change": "due_date", "subject": "x", "new_date": "24.12", "reason": "таможня"}', TODAY)
        self.assertEqual((data["change"], data["note"]), ("update", "таможня"))

    def test_update_needs_subject_and_note(self):
        data = news.parse_extraction('{"change": "update", "subject": "стартовый набор", "note": "Решено не генерировать набор", "status": ""}', TODAY)
        self.assertEqual((data["change"], data["note"]), ("update", "Решено не генерировать набор"))
        self.assertEqual(news.parse_extraction('{"change": "update", "subject": "", "note": "x"}', TODAY)["change"], "other")
        self.assertEqual(news.parse_extraction('{"change": "update", "subject": "x", "note": ""}', TODAY)["change"], "other")

    def test_garbage(self):
        for raw in (None, "", "не json", "[1]", "{"):
            self.assertIsNone(news.parse_extraction(raw, TODAY), raw)


class PickTests(unittest.TestCase):
    def test_confident_known_id(self):
        self.assertEqual(tasks_lib.parse_pick('{"task_id": 7, "confidence": 0.9}', [5, 7]), 7)

    def test_low_confidence_unknown_or_null(self):
        self.assertIsNone(tasks_lib.parse_pick('{"task_id": 7, "confidence": 0.3}', [7]))
        self.assertIsNone(tasks_lib.parse_pick('{"task_id": 99, "confidence": 0.9}', [7]))
        self.assertIsNone(tasks_lib.parse_pick('{"task_id": null, "confidence": 0.9}', [7]))
        self.assertIsNone(tasks_lib.parse_pick("плохо", [7]))


class DependentsTests(unittest.TestCase):
    def deps(self):
        return [
            {"id": 1, "projectId": 6, "name": "Монтаж", "date_to": date(2026, 12, 20)},
            {"id": 2, "projectId": 6, "name": "Запуск", "date_to": date(2026, 12, 30)},
            {"id": 3, "projectId": 6, "name": "Без срока", "date_to": None},
        ]

    def test_only_those_ending_before_new_due_move_by_same_delta(self):
        result = news.plan_dependents(date(2026, 12, 18), date(2026, 12, 24), self.deps())
        self.assertEqual([item["id"] for item in result], [1])
        self.assertEqual(result[0]["new_date_to"], date(2026, 12, 26))

    def test_due_equal_to_new_due_also_moves(self):
        result = news.plan_dependents(date(2026, 12, 18), date(2026, 12, 20), self.deps())
        self.assertEqual([item["id"] for item in result], [1])

    def test_moving_earlier_shifts_nothing(self):
        self.assertEqual(news.plan_dependents(date(2026, 12, 24), date(2026, 12, 18), self.deps()), [])


class ActionsTests(unittest.TestCase):
    task = {"id": 10, "projectId": 6, "name": "Поставка серверов"}

    def test_message_text(self):
        text = news.message_text("Поставка серверов", date(2026, 12, 18), date(2026, 12, 24), "задержка на таможне.")
        self.assertEqual(text, "Срок по задаче «Поставка серверов» переносится с 18.12 на 24.12. Причина: задержка на таможне.")
        self.assertNotIn("с None", news.message_text("X", None, date(2026, 12, 24), ""))

    def test_actions_with_chat_and_shift(self):
        shifted = [{"id": 11, "projectId": 6, "name": "Монтаж", "date_to": date(2026, 12, 20), "new_date_to": date(2026, 12, 26)}]
        actions = news.build_actions(self.task, date(2026, 12, 18), date(2026, 12, 24), "", shifted, 55)
        self.assertEqual([a["id"] for a in actions], ["due", "dep0", "msg"])
        self.assertEqual((actions[0]["from"], actions[0]["to"]), ("2026-12-18", "2026-12-24"))
        self.assertEqual(actions[2]["chatId"], 55)

    def test_no_chat_no_message(self):
        actions = news.build_actions(self.task, None, date(2026, 12, 24), "", [], None)
        self.assertEqual([a["id"] for a in actions], ["due"])
        self.assertIsNone(actions[0]["from"])


class UpdateActionsTests(unittest.TestCase):
    task = {"id": 10, "projectId": 6, "name": "Контент при создании"}

    def test_note_without_chat_keeps_chat_id_empty(self):
        actions = news.update_actions(self.task, "Решено не генерировать набор.", None)
        self.assertEqual([a["id"] for a in actions], ["note"])
        self.assertIsNone(actions[0]["chatId"])
        self.assertEqual(actions[0]["text"], "Заметка: Решено не генерировать набор.")

    def test_status_action_is_appended(self):
        actions = news.update_actions(self.task, "Отменено", 5, {"id": "cmd", "type": "set_status", "to": "Отменено"})
        self.assertEqual([a["id"] for a in actions], ["note", "status"])


class ApplyTests(unittest.TestCase):
    def actions(self):
        return news.build_actions(
            {"id": 10, "projectId": 6, "name": "Поставка"}, date(2026, 12, 18), date(2026, 12, 24), "",
            [{"id": 11, "projectId": 6, "name": "Монтаж", "date_to": date(2026, 12, 20), "new_date_to": date(2026, 12, 26)}], 55,
        )

    def run_apply(self, ids, dues=None, setter_fails=(), message_ok=True):
        dues = dues or {10: date(2026, 12, 18), 11: date(2026, 12, 20)}
        calls, sent = [], []

        def setter(**kwargs):
            if kwargs["task_id"] in setter_fails:
                raise RuntimeError("boom")
            calls.append((kwargs["task_id"], kwargs["date_to"]))

        def send(action):
            sent.append(action["id"])
            return message_ok

        result = apply.apply_actions(self.actions(), ids, 3, setter=setter, load_due=lambda task_id: dues.get(task_id, False), send_message=send)
        return {a["id"]: a["status"] for a in result}, calls, sent

    def test_everything_selected(self):
        statuses, calls, sent = self.run_apply(["due", "dep0", "msg"])
        self.assertEqual(statuses, {"due": "applied", "dep0": "applied", "msg": "applied"})
        self.assertEqual(calls, [(10, date(2026, 12, 24)), (11, date(2026, 12, 26))])
        self.assertEqual(sent, ["msg"])

    def test_unselected_stay_pending_and_unknown_ids_ignored(self):
        statuses, calls, _ = self.run_apply(["due", "нет-такого"])
        self.assertEqual(statuses, {"due": "applied", "dep0": "pending", "msg": "pending"})
        self.assertEqual(calls, [(10, date(2026, 12, 24))])

    def test_changed_after_proposal_is_conflict_not_overwritten(self):
        statuses, calls, sent = self.run_apply(["due", "msg"], dues={10: date(2026, 12, 19)})
        self.assertEqual(statuses["due"], "conflict")
        self.assertEqual(statuses["msg"], "skipped")
        self.assertEqual((calls, sent), ([], []))

    def test_failed_main_due_skips_message(self):
        statuses, _, sent = self.run_apply(["due", "msg"], setter_fails=(10,))
        self.assertEqual((statuses["due"], statuses["msg"]), ("failed", "skipped"))
        self.assertEqual(sent, [])

    def test_failed_dependent_does_not_block_others(self):
        statuses, _, _ = self.run_apply(["due", "dep0", "msg"], setter_fails=(11,))
        self.assertEqual((statuses["due"], statuses["dep0"], statuses["msg"]), ("applied", "failed", "applied"))

    def test_message_failure_is_recorded(self):
        statuses, _, _ = self.run_apply(["msg"], message_ok=False)
        self.assertEqual(statuses["msg"], "failed")

    def test_second_apply_does_not_repeat(self):
        first = apply.apply_actions(self.actions(), ["due"], 3, setter=lambda **k: None, load_due=lambda t: date(2026, 12, 18), send_message=lambda a: True)
        again = apply.select_actions(first, ["due", "msg"])
        self.assertEqual([a["id"] for a in again], ["msg"])

    def test_message_html_escapes(self):
        self.assertEqual(apply.message_html("a <b>\nc"), "<p>a &lt;b&gt;</p><p>c</p>")


if __name__ == "__main__":
    unittest.main()
