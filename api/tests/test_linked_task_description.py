import json
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(__file__)), "BaseFlaskApp"))
from services.linked_task_description import add_linked_tasks_block
from classes.HtmlSanitizer import sanitize_task_description_html


class LinkedTaskDescriptionTests(unittest.TestCase):
    def test_legacy_html_is_preserved_and_marker_is_idempotent(self):
        html, content_json = add_linked_tasks_block("<p>Existing text</p>", None)
        self.assertEqual(content_json, None)
        self.assertTrue(html.startswith("<p>Existing text</p>"))
        self.assertEqual(sanitize_task_description_html(html), html)
        self.assertEqual(add_linked_tasks_block(html, None)[0], html)

    def test_structured_document_retains_blocks_and_column_widths(self):
        original = {"version": 1, "blocks": [{"id": "p", "type": "paragraph", "content": [{"text": "Hello"}]}]}
        html, raw = add_linked_tasks_block("<p>Hello</p>", json.dumps(original))
        doc = json.loads(raw)
        self.assertEqual(doc["blocks"][0], original["blocks"][0])
        doc["blocks"][1]["columnWidths"] = [200, 120, 130, 140, 150]
        html2, raw2 = add_linked_tasks_block(html, json.dumps(doc))
        self.assertEqual(json.loads(raw2), doc)
        self.assertEqual(html2, html)

    def test_unrelated_div_type_is_removed(self):
        self.assertNotIn('data-type', sanitize_task_description_html('<div data-type="unexpected">x</div>'))


if __name__ == "__main__":
    unittest.main()
