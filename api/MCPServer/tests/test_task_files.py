"""Attachments survive Markdown editing; the file tool never moves bytes through the model."""
import ast
import json
import sys
from pathlib import Path
from unittest import TestCase

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from rich_text import (  # noqa: E402
    blocks_to_html, file_block, html_to_markdown, markdown_to_description, markdown_to_document,
)

DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
NAME = "Договор (v2) [final]_1.docx"


class AttachmentRoundTripTests(TestCase):
    def test_file_survives_read_and_write(self):
        original = file_block(NAME, 42, DOCX, 1234)
        stored = json.dumps({"version": 1, "blocks": [original]})
        markdown = html_to_markdown("<p>До</p>" + blocks_to_html([original]) + "<p>После</p>")
        self.assertIn(f"[{NAME}](/api/download_file/42)", markdown)

        html, content_json = markdown_to_description(markdown, stored)
        blocks = json.loads(content_json)["blocks"]
        self.assertEqual([b["type"] for b in blocks], ["paragraph", "attachment", "paragraph"])
        self.assertEqual(blocks[1], original)
        self.assertIn('data-id="42"', html)
        self.assertIn('data-kind="file"', html)

    def test_new_reference_gets_type_from_name(self):
        block = markdown_to_document("[схема.drawio](/api/download_file/7)")["blocks"][0]
        self.assertEqual((block["fileId"], block["kind"], block["editor"]), (7, "file", "drawio"))

    def test_removed_line_removes_attachment_and_ordinary_link_stays_text(self):
        stored = json.dumps({"version": 1, "blocks": [file_block(NAME, 42)]})
        blocks = markdown_to_document("[сайт](https://example.com)", stored)["blocks"]
        self.assertEqual([b["type"] for b in blocks], ["paragraph"])


class FileToolTests(TestCase):
    def setUp(self):
        path = Path(__file__).resolve().parents[1] / "app.py"
        names = {"_tool_response", "_tool_text", "_load_task_context", "_manage_task_files_tool"}
        tree = ast.parse(path.read_text())
        functions = [n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name in names]
        self.posts = []
        self.description = (True, {"descriptionObj": {
            "content": "<p>Текст</p>",
            "contentJson": json.dumps({"version": 1, "blocks": [{"id": "a", "type": "paragraph"}]}),
        }}, 200)
        namespace = {
            "json": json, "Any": object, "_upstream": self.upstream,
            "file_block": file_block, "blocks_to_html": blocks_to_html,
        }
        exec(compile(ast.Module(body=functions, type_ignores=[]), str(path), "exec"), namespace)
        self.tool = namespace["_manage_task_files_tool"]

    def upstream(self, method, path, payload=None, params=None):
        if path.startswith("/api/load_task_description/"):
            return self.description
        if path.startswith("/api/load_task/"):
            return True, {"projectId": 5, "files": [{"id": 42, "name": NAME}]}, 200
        self.posts.append((path, payload))
        if payload.get("action") == "info":
            return True, {"fileName": NAME, "mime": DOCX, "size": 10}, 200
        return True, {"url": "https://x/api/file_link/t", "expiresInSeconds": 600}, 200

    def call(self, **arguments):
        result = self.tool({"task_id": 9, **arguments})
        return result["isError"], json.loads(result["content"][0]["text"])

    def test_links_come_with_commands(self):
        self.assertIn("curl", self.call(action="download", file_id=42)[1]["command"])
        self.assertIn("uploadFile=@", self.call(action="upload", file_name="new.docx")[1]["command"])

    def test_foreign_file_is_refused(self):
        failed, data = self.call(action="download", file_id=99)
        self.assertTrue(failed)
        self.assertEqual(data["error"], "file_not_in_task")
        self.assertEqual(self.posts, [])

    def test_attach_appends_and_keeps_text(self):
        self.assertEqual(self.call(action="attach", file_id=42)[1]["status"], "attached")
        path, payload = self.posts[-1]
        self.assertEqual(path, "/api/update_task_description")
        self.assertTrue(payload["content"].startswith("<p>Текст</p><attachment"))
        self.assertEqual([b["type"] for b in json.loads(payload["contentJson"])["blocks"]],
                         ["paragraph", "attachment"])

    def test_attach_does_not_overwrite_text_when_load_fails(self):
        self.description = (False, {"error": "upstream_unavailable"}, 502)
        self.assertTrue(self.call(action="attach", file_id=42)[0])
        self.assertNotIn("/api/update_task_description", [p for p, _ in self.posts])
