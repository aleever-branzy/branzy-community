"""Заявки, согласованные по сроку: задачу из них создаёт API, планировщик только зовёт его.

Секрет общий: юнит планировщика подключает base_flask_app.env и берёт оттуда
BASE_FLASK_APP_SECRET. Формула — routes/api/request_routes.internal_token.
"""
import hashlib
import hmac
import logging
import os
import urllib.request

log = logging.getLogger("main_server")

DEFAULT_API_URL = "http://127.0.0.1:8000"


def materialize_requests():
    secret = (os.environ.get("BASE_FLASK_APP_SECRET") or "").strip()
    if not secret:
        log.error("BASE_FLASK_APP_SECRET is not set: requests are not materialized")
        return
    token = hmac.new(secret.encode("utf-8"), b"requests-materialize", hashlib.sha256).hexdigest()
    base = (os.environ.get("BRANZY_API_URL") or DEFAULT_API_URL).rstrip("/")
    request = urllib.request.Request(
        f"{base}/api/internal/requests/materialize",
        data=b"{}",
        headers={"Content-Type": "application/json", "X-Internal-Token": token},
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=50) as response:
        response.read()
