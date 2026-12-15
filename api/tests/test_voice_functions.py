"""Функции анализа и команды голосового агента, чистая логика: python3 -m unittest tests.test_voice_functions -v"""
import os
import sys
import unittest
from datetime import date

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "BaseFlaskApp"))

from services import voice_analysis as analysis  # noqa: E402
from services import voice_apply as apply  # noqa: E402
from services import voice_command as command  # noqa: E402
from services import voice_draft as draft  # noqa: E402
from services import voice_inputs as voice  # noqa: E402
from services import voice_tasks as tasks_lib  # noqa: E402

TODAY = date(2026, 12, 15)


class FactsTests(unittest.TestCase):
    def test_strip_and_shorten(self):
        self.assertEqual(tasks_lib.strip_html("<p>Привет&nbsp;<b>мир</b></p>\n<p>ещё</p>"), "Привет мир ещё")
        self.assertEqual(len(tasks_lib.shorten("а" * 600, 100)), 100)

    def test_format_facts_marks_empty(self):
        task = {"id": 5, "name": "Баннер КИОН", "project": "Маркетинг", "column": "В работе", "date_to": None}
        text = tasks_lib.format_facts(task, [], [])
        for expected in ("Срок: нет", "никто не назначен", "Описание: пусто", "Сообщений в чате задачи нет"):
            self.assertIn(expected, text)

    def test_format_facts_with_messages(self):
        task = {"id": 5, "name": "Баннер", "project": "М", "column": "Готово", "date_to": date(2026, 12, 20)}
        text = tasks_lib.format_facts(task, ["Иван Петров"], [{"author": "Иван", "date": "14.12", "text": "<p>Макет отдали</p>"}], "<p>ТЗ</p>")
        self.assertIn("Срок: 20.12.2026", text)
        self.assertIn("Иван, 14.12: Макет отдали", text)
        self.assertIn("Описание: ТЗ", text)


class DraftTests(unittest.TestCase):
    def test_parse_draft(self):
        data = draft.parse_draft('{"title": " Подготовить  макет ", "description": "## Цель\\nСделать"}')
        self.assertEqual(data["title"], "Подготовить макет")
        self.assertIsNone(draft.parse_draft('{"title": "", "description": "x"}'))
        self.assertIsNone(draft.parse_draft("мусор"))

    def test_parse_revision_keeps_optional_fields_empty(self):
        data = draft.parse_revision('{"title": "Т", "description": "Д", "project": "", "person": "", "date": ""}', TODAY)
        self.assertEqual((data["project"], data["person"], data["date"], data["clear_date"]), ("", "", None, False))

    def test_parse_revision_date_rules(self):
        self.assertEqual(draft.parse_revision('{"title": "Т", "date": "2026-12-19"}', TODAY)["date"], date(2026, 12, 19))
        self.assertIsNone(draft.parse_revision('{"title": "Т", "date": "2026-12-01"}', TODAY)["date"])
        self.assertTrue(draft.parse_revision('{"title": "Т", "date": "clear"}', TODAY)["clear_date"])

    def test_plain_markdown_fallback_escapes(self):
        html = draft.plain_markdown_to_html("## Цель\nСделать <b>х</b>\n- [ ] пункт")
        self.assertIn("<h3>Цель</h3>", html)
        self.assertIn("&lt;b&gt;", html)
        self.assertIn("<p>• пункт</p>", html)

    def test_description_html_returns_markup(self):
        self.assertIn("Цель", draft.description_html("## Цель\nТекст"))

    def test_related_summary_and_action(self):
        related = draft.related_summary([{"id": 5, "name": "Похожая"}])
        action = command.create_action({"id": 6, "name": "B"}, "Т", None, None, "Д", related)
        self.assertEqual(action["related"], [{"id": 5, "name": "Похожая"}])
        self.assertEqual(voice.draft_action({"actions": [action]})["taskName"], "Т")
        self.assertIsNone(voice.draft_action({"actions": [{**action, "status": "applied"}]}))
        self.assertIsNone(voice.draft_action(None))

    def test_revise_kind_is_known(self):
        self.assertEqual(voice.parse_kind('{"kind": "revise"}'), "revise")


class SearchFallbackTests(unittest.TestCase):
    def test_stems_drop_endings_and_short_words(self):
        self.assertEqual(tasks_lib.search_stems("поставке оборудования"), ["постав", "оборудован"])
        self.assertEqual(tasks_lib.search_stems("по у КИОН"), ["кио"])
        self.assertEqual(tasks_lib.search_stems(""), [])

    def test_rank_orders_by_hits_and_drops_misses(self):
        names = {1: "Поставка оборудования", 2: "Поставка мебели", 3: "Баннер"}
        self.assertEqual(tasks_lib.rank_by_stems(names, ["постав", "оборудован"]), [1, 2])


class AnalysisTests(unittest.TestCase):
    def test_answer_prompt_formats(self):
        # Литеральные скобки JSON в шаблоне ломали .format(): KeyError '"answer"'.
        text = analysis.ANSWER_PROMPT.format(text="вопрос", facts="факты")
        self.assertIn('{"answer": "..."}', text)

    def test_extraction(self):
        self.assertEqual(analysis.parse_extraction('{"mode": "task", "subject": "баннер КИОН"}')["mode"], "task")
        data = analysis.parse_extraction('{"mode": "deadlines", "days": 500}')
        self.assertEqual((data["mode"], data["days"]), ("deadlines", analysis.MAX_DAYS))
        self.assertIsNone(analysis.parse_extraction('{"mode": "task", "subject": ""}'))
        self.assertIsNone(analysis.parse_extraction("мусор"))

    def test_answer(self):
        self.assertEqual(analysis.parse_answer('{"answer": " Да,  сделали. "}'), "Да, сделали.")
        self.assertIsNone(analysis.parse_answer('{"answer": ""}'))
        self.assertIsNone(analysis.parse_answer("плохо"))

    def test_deadlines_summary(self):
        self.assertIn("нет", analysis.deadlines_summary([], TODAY, 7))
        tasks = [
            {"name": "Старая", "project": "А", "date_to": date(2026, 12, 12)},
            {"name": "Сегодня", "project": "А", "date_to": TODAY},
            {"name": "Позже", "project": "Б", "date_to": date(2026, 12, 18)},
        ]
        text = analysis.deadlines_summary(tasks, TODAY, 7)
        self.assertIn("Просрочено 1: «Старая» (А) — просрочено на 3 дн.", text)
        self.assertIn("«Сегодня» (А) — сегодня", text)
        self.assertIn("«Позже» (Б) — 18.12", text)


class ParseCommandTests(unittest.TestCase):
    def test_status(self):
        data = command.parse_command('{"op": "set_status", "subject": "баннер", "status": "Готово"}', TODAY)
        self.assertEqual((data["op"], data["status"]), ("set_status", "Готово"))

    def test_missing_field_becomes_other(self):
        self.assertEqual(command.parse_command('{"op": "set_status", "subject": "баннер"}', TODAY)["op"], "other")
        self.assertEqual(command.parse_command('{"op": "assign", "subject": "", "person": "Иван"}', TODAY)["op"], "other")

    def test_due_date_past_or_broken_is_other(self):
        self.assertEqual(command.parse_command('{"op": "set_due_date", "subject": "x", "date": "2026-12-01"}', TODAY)["op"], "other")
        self.assertEqual(command.parse_command('{"op": "set_due_date", "subject": "x", "date": "пятница"}', TODAY)["op"], "other")
        self.assertEqual(command.parse_command('{"op": "set_due_date", "subject": "x", "date": "2026-12-19"}', TODAY)["date"], date(2026, 12, 19))

    def test_garbage(self):
        self.assertIsNone(command.parse_command("нет", TODAY))


class CreateTaskTests(unittest.TestCase):
    def test_parse_create(self):
        data = command.parse_command('{"op": "create_task", "title": "Позвонить подрядчику", "date": "2026-12-19", "person": "Иван", "project": ""}', TODAY)
        self.assertEqual((data["op"], data["title"], data["date"], data["person"]), ("create_task", "Позвонить подрядчику", date(2026, 12, 19), "Иван"))

    def test_create_without_title_is_other(self):
        self.assertEqual(command.parse_command('{"op": "create_task", "title": ""}', TODAY)["op"], "other")

    def test_create_past_date_dropped_but_task_kept(self):
        data = command.parse_command('{"op": "create_task", "title": "X", "date": "2026-12-01"}', TODAY)
        self.assertEqual((data["op"], data["date"]), ("create_task", None))

    def test_apply_create_payload(self):
        action = command.create_action({"id": 6, "name": "Branzy"}, "Позвонить", date(2026, 12, 19), {"id": 7, "name": "Иван"}, None)
        calls = []
        result = apply.apply_actions([action], ["cmd"], 3, setter=None, load_due=lambda t: None, send_message=lambda a: True,
                                     post=lambda path, payload: calls.append((path, payload)) or True)
        self.assertEqual(result[0]["status"], "applied")
        self.assertEqual(calls[0], ("/api/add_task", {"projectId": 6, "taskObj": {"name": "Позвонить", "dateTo": "2026-12-19", "assigneeId": 7}}))

    def test_created_task_id_is_kept_for_opening(self):
        action = command.create_action({"id": 6, "name": "B"}, "Позвонить", None, None, None)
        result = apply.apply_actions([action], ["cmd"], 3, setter=None, load_due=lambda t: None, send_message=lambda a: True,
                                     post=lambda path, payload: {"status": "ok", "taskData": {"id": 321}})
        self.assertEqual((result[0]["status"], result[0]["resultTaskId"]), ("applied", 321))

    def test_minimal_payload(self):
        action = command.create_action({"id": 6, "name": "B"}, "Позвонить", None, None, None)
        calls = []
        apply.apply_actions([action], ["cmd"], 3, setter=None, load_due=lambda t: None, send_message=lambda a: True,
                            post=lambda path, payload: calls.append(payload) or True)
        self.assertEqual(calls[0]["taskObj"], {"name": "Позвонить"})


class ResolveTests(unittest.TestCase):
    columns = [{"id": 1, "name": "Идеи"}, {"id": 2, "name": "В работе"}, {"id": 3, "name": "Готово"}, {"id": 4, "name": "Готово к выпуску"}]

    def test_column_exact_beats_contains(self):
        self.assertEqual(command.resolve_column("готово", self.columns)[0]["id"], 3)

    def test_column_contains_and_ambiguous(self):
        self.assertEqual(command.resolve_column("в работу", self.columns)[0]["id"], 2)
        self.assertEqual(command.resolve_column("выпуск", self.columns)[0]["id"], 4)
        self.assertEqual(command.resolve_column("гото", [{"id": 1, "name": "Готовится"}, {"id": 2, "name": "Готово"}])[1], "ambiguous")

    def test_column_not_found(self):
        self.assertEqual(command.resolve_column("архив", self.columns), (None, "not_found"))
        self.assertEqual(command.resolve_column("", self.columns), (None, "no_name"))

    people = [{"id": 1, "name": "Иван Петров"}, {"id": 2, "name": "Иван Сидоров"}, {"id": 3, "name": "Мария Козлова"}]

    def test_person_declension_and_ambiguity(self):
        self.assertEqual(command.resolve_person("Марию", self.people)[0]["id"], 3)
        self.assertEqual(command.resolve_person("Ивана Петрова", self.people)[0]["id"], 1)
        self.assertEqual(command.resolve_person("Ивана", self.people), (None, "ambiguous"))
        self.assertEqual(command.resolve_person("Олег", self.people), (None, "not_found"))


class ApplyCommandTests(unittest.TestCase):
    task = {"id": 10, "projectId": 6, "name": "Баннер", "column": "В работе", "columnId": 2, "date_to": None}

    def run_apply(self, action, current_column=2, post_ok=True):
        calls = []

        def post(path, payload):
            calls.append((path, payload))
            return post_ok

        result = apply.apply_actions(
            [action], ["cmd"], 3, setter=None, load_due=lambda t: None, send_message=lambda a: True,
            post=post, load_column=lambda t: current_column,
        )
        return result[0]["status"], calls

    def test_status_applied_with_expected_payload(self):
        status, calls = self.run_apply(command.status_action(self.task, {"id": 3, "name": "Готово"}))
        self.assertEqual(status, "applied")
        self.assertEqual(calls[0][0], "/api/update_task_column")
        self.assertEqual(calls[0][1], {"projectId": 6, "taskId": 10, "targetColumnId": 3, "destinationPosition": 0, "currentColumnId": 2})

    def test_status_conflict_when_moved_meanwhile(self):
        status, calls = self.run_apply(command.status_action(self.task, {"id": 3, "name": "Готово"}), current_column=4)
        self.assertEqual((status, calls), ("conflict", []))

    def test_status_failure(self):
        self.assertEqual(self.run_apply(command.status_action(self.task, {"id": 3, "name": "Готово"}), post_ok=False)[0], "failed")

    def test_assign(self):
        status, calls = self.run_apply(command.assign_action(self.task, {"id": 7, "name": "Мария"}))
        self.assertEqual(status, "applied")
        self.assertEqual(calls[0], ("/api/assign_task_responsible", {"projectId": 6, "taskId": 10, "userId": 7, "isResponsible": True}))


if __name__ == "__main__":
    unittest.main()
