"""
GET /api/link-preview?url=<url>
Извлекает og:/twitter:/базовые meta-теги и возвращает { title, description, image, url, siteName }.
"""
import re
from html.parser import HTMLParser
from urllib.parse import urlparse, urljoin

import urllib3
import requests as http_requests

urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)
from flask import request, jsonify, make_response
from flask_jwt_extended import jwt_required

from .api_routes import api, api_safe_route, log

_CACHE: dict[str, dict] = {}  # url → meta (in-process cache, достаточно для начала)
_CACHE_MAX = 256

ALLOWED_SCHEMES = {"http", "https"}
TIMEOUT = 8
HEADERS = {
    "User-Agent": "Mozilla/5.0 (compatible; BranzyBot/1.0; +https://branzy.app)",
    "Accept": "text/html,application/xhtml+xml",
    "Accept-Language": "ru,en;q=0.9",
}


class _MetaParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.meta: dict[str, str] = {}
        self.title: str = ""
        self._in_title = False
        self._done = False  # остановиться после </head>

    def handle_starttag(self, tag, attrs):
        if self._done:
            return
        attr = dict(attrs)
        if tag == "title":
            self._in_title = True
        if tag == "meta":
            prop = attr.get("property") or attr.get("name") or ""
            content = attr.get("content") or ""
            if prop and content:
                self.meta[prop.lower()] = content

    def handle_endtag(self, tag):
        if tag == "title":
            self._in_title = False
        if tag == "head":
            self._done = True

    def handle_data(self, data):
        if self._in_title and not self.title:
            self.title = data.strip()


def _fetch_meta(url: str) -> dict:
    parsed = urlparse(url)
    if parsed.scheme not in ALLOWED_SCHEMES:
        return {}

    try:
        resp = http_requests.get(url, headers=HEADERS, timeout=TIMEOUT, allow_redirects=True)
    except http_requests.exceptions.SSLError:
        try:
            resp = http_requests.get(url, headers=HEADERS, timeout=TIMEOUT, allow_redirects=True, verify=False)
        except Exception:
            log.warning("link-preview fetch failed (ssl fallback): %s", url)
            return {}
    except Exception:
        log.warning("link-preview fetch failed: %s", url)
        return {}

    try:
        ct = resp.headers.get("Content-Type", "")
        if "text/html" not in ct:
            return {}
        html = resp.text[:80_000]
    except Exception:
        return {}

    parser = _MetaParser()
    try:
        parser.feed(html)
    except Exception:
        pass

    m = parser.meta

    def _pick(*keys):
        for k in keys:
            v = m.get(k, "").strip()
            if v:
                return v
        return ""

    image = _pick("og:image", "twitter:image", "og:image:url")
    # Если image — относительный путь, делаем абсолютным
    if image and not image.startswith(("http://", "https://")):
        image = urljoin(url, image)

    return {
        "title": _pick("og:title", "twitter:title") or parser.title,
        "description": _pick("og:description", "twitter:description", "description"),
        "image": image,
        "siteName": _pick("og:site_name"),
        "url": url,
    }


@api.route("/api/link-preview", methods=["GET"])
@jwt_required()
@api_safe_route
def link_preview():
    url = (request.args.get("url") or "").strip()
    if not url:
        return make_response(jsonify({"status": "error", "message": "url required"}), 400)

    parsed = urlparse(url)
    if parsed.scheme not in ALLOWED_SCHEMES:
        return make_response(jsonify({"status": "error", "message": "invalid url"}), 400)

    if url in _CACHE:
        return make_response(jsonify({"status": "ok", **_CACHE[url]}), 200)

    meta = _fetch_meta(url)

    if not meta.get("title") and not meta.get("image"):
        return make_response(jsonify({"status": "empty"}), 200)

    if len(_CACHE) >= _CACHE_MAX:
        # удаляем самый старый ключ
        oldest = next(iter(_CACHE))
        del _CACHE[oldest]
    _CACHE[url] = meta

    return make_response(jsonify({"status": "ok", **meta}), 200)
