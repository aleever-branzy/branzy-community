import os
import sys
import unittest


BASE_FLASK_APP_DIR = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "BaseFlaskApp"
)
if BASE_FLASK_APP_DIR not in sys.path:
    sys.path.insert(0, BASE_FLASK_APP_DIR)

from classes.HtmlSanitizer import sanitize_task_description_html


class TaskDescriptionHtmlSanitizerTests(unittest.TestCase):
    def test_removes_invalid_data_color(self):
        html = '<span data-color="url(javascript:alert(1))">Text</span>'

        sanitized_html = sanitize_task_description_html(html)

        self.assertNotIn("data-color", sanitized_html)
        self.assertIn("Text", sanitized_html)

    def test_preserves_hex_data_color(self):
        html = '<span data-color="#aBc">Text</span>'

        self.assertEqual(
            sanitize_task_description_html(html),
            '<span data-color="#aBc">Text</span>',
        )


if __name__ == "__main__":
    unittest.main()
