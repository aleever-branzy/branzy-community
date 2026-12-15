import os
import sys
import types
import unittest
from datetime import datetime, timedelta
from unittest import mock


BASE_FLASK_APP_DIR = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "BaseFlaskApp"
)
if BASE_FLASK_APP_DIR not in sys.path:
    sys.path.insert(0, BASE_FLASK_APP_DIR)

# Чистая логика сервиса не требует БД: подменяем модели, чтобы тест шёл без Flask.
_stub = types.ModuleType("db_config.config")
_stub.MessagesDbTable = mock.MagicMock()
_stub.UserChatLinkDbTable = mock.MagicMock()
_stub.db = mock.MagicMock()
sys.modules.setdefault("db_config", types.ModuleType("db_config"))
sys.modules["db_config.config"] = _stub
sys.modules.pop("services.message_translation", None)

from services import message_translation as mt  # noqa: E402


class TranslationLogicTests(unittest.TestCase):
    def test_normalize_language(self):
        self.assertEqual(mt.normalize_language("RU"), "ru")
        self.assertEqual(mt.normalize_language("ka-GE"), "ka")
        self.assertIsNone(mt.normalize_language("xx"))
        self.assertIsNone(mt.normalize_language(None))

    def test_has_translatable_text(self):
        self.assertTrue(mt.has_translatable_text("<p>Привет, <b>мир</b></p>"))
        self.assertFalse(mt.has_translatable_text("<p>👍</p>"))
        self.assertFalse(mt.has_translatable_text("<p>12345</p>"))
        self.assertFalse(mt.has_translatable_text("<p>https://branzy.app/x</p>"))
        self.assertFalse(mt.has_translatable_text(""))

    def test_plan_is_empty_when_basket_empty(self):
        with mock.patch.object(mt, "compute_translation_basket", return_value=[]):
            self.assertEqual(mt.plan_translation(1, 2, "<p>hello</p>"), ([], None))

    def test_plan_skips_untranslatable_without_touching_db(self):
        with mock.patch.object(mt, "compute_translation_basket") as basket:
            self.assertEqual(mt.plan_translation(1, 2, "<p>🙂</p>"), ([], None))
            basket.assert_not_called()

    def test_plan_marks_every_language_pending(self):
        with mock.patch.object(mt, "compute_translation_basket", return_value=["en", "ru"]):
            langs, translations = mt.plan_translation(1, 2, "<p>hola</p>")
        self.assertEqual(langs, ["en", "ru"])
        self.assertEqual(set(translations), {"en", "ru"})
        self.assertTrue(all(v["status"] == "pending" for v in translations.values()))

    def test_visible_translations_slices_viewer_language(self):
        data = {
            "en": {"status": "done", "message": "hi"},
            "ru": {"status": "done", "message": "привет"},
        }
        self.assertEqual(
            mt.visible_translations(data, "ru"),
            {"ru": {"status": "done", "message": "привет"}},
        )
        self.assertIsNone(mt.visible_translations(data, "de"))
        self.assertIsNone(mt.visible_translations(None, "ru"))
        self.assertIsNone(mt.visible_translations(data, None))

    def test_stale_pending_reads_as_failed(self):
        fresh = datetime.utcnow().isoformat()
        stale = (datetime.utcnow() - timedelta(seconds=mt.PENDING_TTL_SECONDS + 5)).isoformat()
        self.assertEqual(
            mt.visible_translations({"en": {"status": "pending", "at": fresh}}, "en"),
            {"en": {"status": "pending"}},
        )
        self.assertEqual(
            mt.visible_translations({"en": {"status": "pending", "at": stale}}, "en"),
            {"en": {"status": "failed"}},
        )
        self.assertEqual(
            mt.visible_translations({"en": {"status": "pending"}}, "en"),
            {"en": {"status": "failed"}},
        )


class OutgoingTranslationTests(unittest.TestCase):
    def _link(self, **kw):
        base = dict(translate_to="ru", translate_from="en", translate_write=True)
        base.update(kw)
        return types.SimpleNamespace(**base)

    def test_target_language_when_everything_set(self):
        self.assertEqual(mt.outgoing_target_language(self._link(), "<p>Привет</p>"), "en")

    def test_no_target_when_write_off_or_unknown_peer(self):
        self.assertIsNone(mt.outgoing_target_language(self._link(translate_write=False), "<p>Привет</p>"))
        self.assertIsNone(mt.outgoing_target_language(self._link(translate_from=None), "<p>Привет</p>"))
        self.assertIsNone(mt.outgoing_target_language(None, "<p>Привет</p>"))

    def test_no_target_when_same_language_or_translator_off(self):
        self.assertIsNone(mt.outgoing_target_language(self._link(translate_from="ru"), "<p>Привет</p>"))
        self.assertIsNone(mt.outgoing_target_language(self._link(translate_to=None), "<p>Привет</p>"))

    def test_commands_and_untranslatable_text_are_skipped(self):
        self.assertIsNone(mt.outgoing_target_language(self._link(), "<p>/status</p>"))
        self.assertIsNone(mt.outgoing_target_language(self._link(), "<p>👍</p>"))

    def test_plan_passes_written_language_to_basket(self):
        with mock.patch.object(mt, "compute_translation_basket", return_value=[]) as basket:
            mt.plan_translation(1, 2, "<p>hello</p>", "en")
            basket.assert_called_once_with(1, 2, "en")


if __name__ == "__main__":
    unittest.main()
