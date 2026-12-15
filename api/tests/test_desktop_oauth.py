"""Десктопный OAuth-клиент: проверка redirect_uri (без БД и Redis)."""
import os
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "BaseFlaskApp"))
os.environ.setdefault("BASE_FLASK_APP_SECRET", "t" * 40)

try:
    from routes import oauth_routes as o
except Exception as exc:  # pragma: no cover - окружение без зависимостей приложения
    o = None


@unittest.skipIf(o is None, "oauth_routes не импортируется в этом окружении")
class DesktopRedirectTests(unittest.TestCase):
    def test_allowed(self):
        for uri in (
            "http://127.0.0.1:53124/callback",
            "http://localhost:8765/callback",
            "http://[::1]:9000/callback",
        ):
            self.assertTrue(o._desktop_redirect_allowed(uri), uri)

    def test_rejected(self):
        for uri in (
            "https://evil.example/callback",
            "http://evil.example:80/callback",
            "http://127.0.0.1/callback",
            "http://127.0.0.1:53124/other",
            "http://127.0.0.1:53124/callback?x=1",
            "http://127.0.0.1:999999/callback",
            "javascript:alert(1)",
            "",
        ):
            self.assertFalse(o._desktop_redirect_allowed(uri), uri)

    def test_static_client(self):
        client = o._get_client(o.DESKTOP_CLIENT_ID)
        self.assertTrue(o._redirect_uri_allowed(client, "http://127.0.0.1:1234/callback"))
        self.assertFalse(o._redirect_uri_allowed(client, "https://branzy.app/x"))


if __name__ == "__main__":
    unittest.main()
