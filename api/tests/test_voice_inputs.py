"""Чистая логика голосового ввода (без базы и сети): python3 -m unittest tests.test_voice_inputs -v"""
import os
import sys
import unittest
from datetime import datetime, timedelta
from types import SimpleNamespace

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "BaseFlaskApp"))

from services import voice_inputs as voice  # noqa: E402


class ParseKindTests(unittest.TestCase):
    def test_json_answer(self):
        self.assertEqual(voice.parse_kind('{"kind": "news"}'), "news")
        self.assertEqual(voice.parse_kind('{"kind": "Command"}'), "command")

    def test_bare_word_with_noise(self):
        self.assertEqual(voice.parse_kind(' "analysis". '), "analysis")

    def test_garbage_is_unclear(self):
        for raw in (None, "", "{", '{"kind": "delete_everything"}', "[1]", '{"kind": null}'):
            self.assertEqual(voice.parse_kind(raw), "unclear", raw)


class VocabularyTests(unittest.TestCase):
    def test_order_dedup_and_limit(self):
        groups = [["КИОН", "Новый офис"], ["Иван Петров", "кион"], ["Оснащение", "  "]]
        self.assertEqual(voice.trim_vocabulary(groups), ["КИОН", "Новый офис", "Иван Петров", "Оснащение"])
        self.assertEqual(voice.trim_vocabulary(groups, limit=2), ["КИОН", "Новый офис"])

    def test_too_short_and_none_are_skipped(self):
        self.assertEqual(voice.trim_vocabulary([[None, "a", "", "Мо"]]), ["Мо"])

    def test_long_term_is_cut(self):
        term = voice.trim_vocabulary([["я" * 500]])[0]
        self.assertEqual(len(term), voice.VOCABULARY_ITEM_LENGTH)


class TextTests(unittest.TestCase):
    def test_whitespace_collapsed(self):
        self.assertEqual(voice.clean_text("  Поставка \n переносится   на 24-е "), "Поставка переносится на 24-е")

    def test_empty_and_none(self):
        self.assertEqual(voice.clean_text(None), "")
        self.assertEqual(voice.clean_text("   "), "")

    def test_limit(self):
        self.assertEqual(len(voice.clean_text("а" * 10000)), voice.MAX_TEXT_LENGTH)


class SerializeTests(unittest.TestCase):
    def row(self, **kw):
        base = dict(
            id=5, source="voice", text="t", kind=None, status="queued", reply=None,
            created_at=datetime(2026, 12, 15, 9, 0), updated_at=datetime(2026, 12, 15, 9, 0),
        )
        base.update(kw)
        return SimpleNamespace(**base)

    def test_empty_reply(self):
        data = voice.serialize(self.row())
        self.assertEqual((data["summary"], data["actions"]), ("", []))
        self.assertEqual(data["createdAt"], "2026-12-15T09:00:00")

    def test_reply_passthrough(self):
        data = voice.serialize(self.row(reply={"summary": "ок", "actions": [{"type": "x"}]}))
        self.assertEqual((data["summary"], data["actions"]), ("ок", [{"type": "x"}]))

    def test_stale_only_when_queued_and_old(self):
        now = datetime(2026, 12, 15, 9, 10)
        self.assertTrue(voice.is_stale(self.row(), now))
        self.assertFalse(voice.is_stale(self.row(status="done"), now))
        self.assertFalse(voice.is_stale(self.row(updated_at=now - timedelta(minutes=1)), now))


class StreamConfigTests(unittest.TestCase):
    def test_terms_go_to_context(self):
        config = voice.stream_config(["КИОН"])
        self.assertEqual(config["context"]["terms"], ["КИОН"])
        self.assertEqual(config["model"], voice.SONIOX_MODEL)
        self.assertIn("ru", config["language_hints"])


class TemporaryKeyTests(unittest.TestCase):
    def test_no_key_configured(self):
        saved = os.environ.pop("SONIOX_API_KEY", None)
        try:
            with self.assertRaises(voice.VoiceUnavailableError):
                voice.issue_temporary_key(1)
        finally:
            if saved is not None:
                os.environ["SONIOX_API_KEY"] = saved


if __name__ == "__main__":
    unittest.main()
