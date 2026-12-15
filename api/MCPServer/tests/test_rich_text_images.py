import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'MCPServer'))
sys.path.insert(0, str(ROOT / 'BaseFlaskApp'))
from rich_text import html_to_markdown, markdown_to_description
from classes.HtmlSanitizer import sanitize_task_description_html


class ImageDescriptionTests(unittest.TestCase):
    def test_public_image_round_trip_through_sanitizer(self):
        source = '# Макет\n\n![Экран](https://example.com/image.png?a=1&b=2)\n\nТекст'
        html, raw = markdown_to_description(source)
        blocks = json.loads(raw)['blocks']
        self.assertEqual([b['type'] for b in blocks], ['heading', 'attachment', 'paragraph'])
        self.assertEqual(blocks[1]['previewUrl'], 'https://example.com/image.png?a=1&b=2')
        sanitized = sanitize_task_description_html(html)
        self.assertIn('data-kind="image"', sanitized)
        self.assertEqual(html_to_markdown(sanitized), source)

    def test_existing_file_survives_read_and_update(self):
        html = '<attachment data-id="42" data-url="/api/download_file/42" data-name="photo.png" data-mime="image/png"></attachment>'
        markdown = html_to_markdown(html)
        self.assertEqual(markdown, '![photo.png](/api/view_image/42)')
        rendered, raw = markdown_to_description(markdown)
        block = json.loads(raw)['blocks'][0]
        self.assertEqual(block['fileId'], 42)
        self.assertEqual(html_to_markdown(sanitize_task_description_html(rendered)), markdown)

    def test_unsafe_image_is_not_an_attachment(self):
        _, raw = markdown_to_description('![bad](javascript:alert)')
        self.assertNotEqual(json.loads(raw)['blocks'][0]['type'], 'attachment')
        html = sanitize_task_description_html('<attachment data-kind="image" data-url="javascript:alert" data-preview-url="//example.com/a"></attachment>')
        self.assertNotIn('data-url=', html)
        self.assertNotIn('data-preview-url=', html)

    def test_image_syntax_in_code_is_text(self):
        _, raw = markdown_to_description('```\n![x](https://example.com/a.png)\n```')
        self.assertEqual(json.loads(raw)['blocks'][0]['type'], 'paragraph')


if __name__ == '__main__':
    unittest.main()
