import os
import sys
import unittest
from datetime import date

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "BaseFlaskApp"))

from services.import_parser import (  # noqa: E402
    ImportFileError,
    description_html,
    order_parents_first,
    parse_csv,
)

# Заголовки CSV-экспорта проекта Asana; данные выдуманные.
ASANA = (
    "Task ID,Created At,Completed At,Last Modified,Name,Section/Column,Assignee,"
    "Assignee Email,Start Date,Due Date,Tags,Notes,Projects,Parent task,Estimate\n"
    '3,2026-01-02,,2026-01-02,Child,,,,,,,,,Launch,\n'
    '1,2026-01-02,,2026-01-02,Launch,Doing,Ann Lee,Ann@Example.com,2026-02-01,2026-02-10,'
    '"web, urgent","line one\nline two",Site,,5h\n'
    "2,2026-01-02,2026-01-05,2026-01-05,Old,Doing,,,,,Web,,Site,,\n"
)


class AsanaExportTests(unittest.TestCase):
    def setUp(self):
        self.parsed = parse_csv(ASANA.encode("utf-8-sig"))
        self.rows = {row.name: row for row in self.parsed.rows}

    def test_detected(self):
        self.assertEqual(self.parsed.source, "asana")
        self.assertEqual(self.parsed.date_format, "ymd")
        self.assertEqual(self.parsed.sections, ["Doing"])
        self.assertEqual(self.parsed.warnings, [])

    def test_fields(self):
        row = self.rows["Launch"]
        self.assertEqual((row.start_date, row.due_date), (date(2026, 2, 1), date(2026, 2, 10)))
        self.assertEqual(row.assignee, "ann@example.com")
        self.assertEqual(row.tags, ["web", "urgent"])
        self.assertEqual(row.extra, [("Estimate", "5h")])
        self.assertEqual(row.source_id, "1")
        self.assertTrue(self.rows["Old"].completed)

    def test_parent_by_name_is_ordered_first(self):
        self.assertIs(self.rows["Child"].parent, self.rows["Launch"])
        names = [r.name for r in order_parents_first(self.parsed.rows)]
        self.assertLess(names.index("Launch"), names.index("Child"))


class JiraExportTests(unittest.TestCase):
    # Заголовки CSV-экспорта Jira; данные выдуманные.
    DATA = (
        "Summary,Issue key,Issue id,Status,Priority,Resolved,Due date,Labels,Labels,Parent key,Parent id\n"
        "Epic,AB-1,10001,In Progress,Highest,,07/Dec/26 12:00 AM,web,ux,,\n"
        "Story,AB-2,10002,Done,Low,05/Jan/26 3:45 PM,,,,AB-1,\n"
        "Sub,AB-3,10003,Done,,,,,,,10002\n"
    ).encode()

    def test_fields_and_hierarchy(self):
        parsed = parse_csv(self.DATA)
        epic, story, sub = parsed.rows
        self.assertEqual((parsed.source, parsed.date_format), ("jira", "dmy"))
        self.assertEqual(parsed.sections, ["In Progress", "Done"])
        self.assertEqual((epic.due_date, epic.priority), (date(2026, 12, 7), 4))
        self.assertEqual(epic.tags, ["web", "ux"])
        self.assertTrue(story.completed)
        self.assertIs(story.parent, epic)

    def test_parent_by_numeric_id(self):
        parsed = parse_csv(self.DATA, mapping={
            "name": "Summary", "id": "Issue key", "parent": "Parent id",
        })
        self.assertIs(parsed.rows[2].parent, parsed.rows[1])


class PlainCsvTests(unittest.TestCase):
    def test_cp1251_semicolon_and_dmy(self):
        data = "Название;Статус;Срок;Приоритет\nЗадача;В работе;31.12.2026;Высокий\n".encode("cp1251")
        parsed = parse_csv(data)
        row = parsed.rows[0]
        self.assertEqual((parsed.delimiter, parsed.date_format), (";", "dmy"))
        self.assertEqual((row.name, row.section), ("Задача", "В работе"))
        self.assertEqual((row.due_date, row.priority), (date(2026, 12, 31), 3))

    def test_source_id_is_stable_and_unique(self):
        data = b"name\nA\nA\n"
        first = [r.source_id for r in parse_csv(data).rows]
        self.assertEqual(first, [r.source_id for r in parse_csv(data).rows])
        self.assertEqual(len(set(first)), 2)

    def test_manual_mapping_and_date_format(self):
        parsed = parse_csv(b"what,when\nA,03/04/2026\n",
                           mapping={"name": "what", "dueDate": "when"}, date_format="mdy")
        self.assertEqual(parsed.rows[0].due_date, date(2026, 3, 4))

    def test_problems_are_reported(self):
        parsed = parse_csv(b"name,due date,parent task\n,2026-01-01,\nA,soon,Nope\nB,,C\nC,,B\n")
        codes = [w["code"] for w in parsed.warnings]
        self.assertEqual(codes, ["no_name", "bad_date", "parent_not_found", "parent_cycle"])
        self.assertEqual(len(order_parents_first(parsed.rows)), 3)

    def test_bad_files(self):
        for data, code in ((b"", "empty_file"), (b"name\n", "no_rows"), (b"a\x00b\n1\n", "not_csv")):
            with self.assertRaises(ImportFileError) as ctx:
                parse_csv(data)
            self.assertEqual(ctx.exception.code, code)

    def test_description_is_escaped(self):
        self.assertEqual(
            description_html("<b>x</b>\ny", [("k", "<i>")]),
            "<p>&lt;b&gt;x&lt;/b&gt;<br>y</p><ul><li><p>k: &lt;i&gt;</p></li></ul>",
        )


if __name__ == "__main__":
    unittest.main()
