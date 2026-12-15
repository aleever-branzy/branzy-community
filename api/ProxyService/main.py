import json
import logging
import os
from typing import AsyncIterator

import httpx
import time
from fastapi import FastAPI, Request
from fastapi.responses import Response, StreamingResponse

LOG_LEVEL = os.environ.get("LOG_LEVEL", "INFO").upper()
logging.basicConfig(level=LOG_LEVEL, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger("openai-proxy")

APP_NAME = "openai-proxy"

INTERNAL_TOKEN = (os.environ.get("OPENAI_PROXY_INTERNAL_TOKEN") or "").strip()
OPENAI_API_KEY = (os.environ.get("OPENAI_API_KEY") or "").strip()
UPSTREAM_BASE_URL = (os.environ.get("OPENAI_UPSTREAM_BASE_URL") or "https://api.openai.com").strip()
BRANZY_BASE_URL = (os.environ.get("BRANZY_BASE_URL") or "https://branzy.app").strip().rstrip("/")
REQUEST_CONNECT_TIMEOUT = float(os.environ.get("OPENAI_PROXY_CONNECT_TIMEOUT", "15"))
REQUEST_READ_TIMEOUT = float(os.environ.get("OPENAI_PROXY_READ_TIMEOUT", "600"))
REQUEST_WRITE_TIMEOUT = float(os.environ.get("OPENAI_PROXY_WRITE_TIMEOUT", "300"))

ALLOWED_PATHS = {
    "/v1/chat/completions",
    "/v1/responses",
    "/v1/images/generations",
    "/v1/audio/transcriptions",
}

app = FastAPI(title=APP_NAME)


def _extract_bearer_token(request: Request) -> str:
    auth = request.headers.get("authorization") or ""
    if auth.lower().startswith("bearer "):
        return auth[7:].strip()
    return ""


def _is_authorized(request: Request) -> bool:
    if not INTERNAL_TOKEN:
        return False
    token = (request.headers.get("x-internal-token") or "").strip()
    if not token:
        token = _extract_bearer_token(request)
    return bool(token) and token == INTERNAL_TOKEN


def _filter_response_headers(headers: httpx.Headers) -> dict:
    passthrough = {}
    for key in (
        "x-request-id",
        "openai-processing-ms",
        "openai-version",
    ):
        if key in headers:
            passthrough[key] = headers[key]
    return passthrough


async def _proxy_post(request: Request, path: str) -> Response:
    if not INTERNAL_TOKEN:
        return Response(
            content="OPENAI_PROXY_INTERNAL_TOKEN is not configured",
            status_code=500,
        )
    if not _is_authorized(request):
        return Response(content="Unauthorized", status_code=401)
    if not OPENAI_API_KEY:
        return Response(content="OPENAI_API_KEY is not configured", status_code=503)

    raw_body = await request.body()
    if not raw_body:
        raw_body = b"{}"

    content_type = request.headers.get("content-type", "application/json")
    is_multipart = content_type.lower().startswith("multipart/")
    if is_multipart:
        payload = {}
    else:
        try:
            payload = json.loads(raw_body)
        except json.JSONDecodeError:
            return Response(content="Invalid JSON", status_code=400)

    stream = bool(payload.get("stream"))

    upstream_url = UPSTREAM_BASE_URL.rstrip("/") + path
    headers = {
        "authorization": f"Bearer {OPENAI_API_KEY}",
        "content-type": content_type,
    }

    # Pass through OpenAI-specific headers if present
    for key in ("openai-organization", "openai-project", "openai-beta", "accept"):
        if key in request.headers:
            headers[key] = request.headers[key]

    timeout = httpx.Timeout(
        connect=REQUEST_CONNECT_TIMEOUT,
        read=REQUEST_READ_TIMEOUT,
        write=REQUEST_WRITE_TIMEOUT,
        pool=REQUEST_CONNECT_TIMEOUT,
    )

    if stream:
        client = httpx.AsyncClient(timeout=timeout, follow_redirects=False)
        request_obj = client.build_request("POST", upstream_url, headers=headers, content=raw_body)
        upstream = await client.send(request_obj, stream=True)
        if upstream.status_code >= 400:
            content = await upstream.aread()
            resp_headers = _filter_response_headers(upstream.headers)
            await upstream.aclose()
            await client.aclose()
            return Response(
                content=content,
                status_code=upstream.status_code,
                media_type=upstream.headers.get("content-type", "application/json"),
                headers=resp_headers,
            )

        async def iter_bytes() -> AsyncIterator[bytes]:
            try:
                async for chunk in upstream.aiter_bytes():
                    if chunk:
                        yield chunk
            finally:
                await upstream.aclose()
                await client.aclose()

        resp_headers = _filter_response_headers(upstream.headers)
        return StreamingResponse(
            iter_bytes(),
            status_code=upstream.status_code,
            media_type=upstream.headers.get("content-type", "text/event-stream"),
            headers=resp_headers,
        )

    try:
        async with httpx.AsyncClient(timeout=timeout, follow_redirects=False) as client:
            req = client.build_request("POST", upstream_url, headers=headers, content=raw_body)
            upstream = await client.send(req, stream=True)
            body = await upstream.aread()
            resp_headers = _filter_response_headers(upstream.headers)
            return Response(
                content=body,
                status_code=upstream.status_code,
                media_type=upstream.headers.get("content-type", "application/json"),
                headers=resp_headers,
            )
    except (httpx.ReadError, httpx.ReadTimeout, httpx.WriteTimeout, httpx.RemoteProtocolError) as exc:
        logger.warning("Upstream read error: %s", exc)
        return Response(content="Upstream timeout or connection error", status_code=504)


async def _proxy_get(request: Request, path: str) -> Response:
    if not INTERNAL_TOKEN:
        return Response(
            content="OPENAI_PROXY_INTERNAL_TOKEN is not configured",
            status_code=500,
        )
    if not _is_authorized(request):
        return Response(content="Unauthorized", status_code=401)
    if not OPENAI_API_KEY:
        return Response(content="OPENAI_API_KEY is not configured", status_code=503)

    upstream_url = UPSTREAM_BASE_URL.rstrip("/") + path
    headers = {
        "authorization": f"Bearer {OPENAI_API_KEY}",
        "accept": request.headers.get("accept", "application/json"),
    }
    for key in ("openai-organization", "openai-project", "openai-beta"):
        if key in request.headers:
            headers[key] = request.headers[key]

    timeout = httpx.Timeout(
        connect=REQUEST_CONNECT_TIMEOUT,
        read=REQUEST_READ_TIMEOUT,
        write=REQUEST_WRITE_TIMEOUT,
        pool=REQUEST_CONNECT_TIMEOUT,
    )
    try:
        async with httpx.AsyncClient(timeout=timeout, follow_redirects=False) as client:
            req = client.build_request("GET", upstream_url, headers=headers)
            upstream = await client.send(req, stream=True)
            body = await upstream.aread()
            resp_headers = _filter_response_headers(upstream.headers)
            return Response(
                content=body,
                status_code=upstream.status_code,
                media_type=upstream.headers.get("content-type", "application/json"),
                headers=resp_headers,
            )
    except (httpx.ReadError, httpx.ReadTimeout, httpx.WriteTimeout, httpx.RemoteProtocolError) as exc:
        logger.warning("Upstream read error: %s", exc)
        return Response(content="Upstream timeout or connection error", status_code=504)


def _is_allowed_path(path: str) -> bool:
    if path in ALLOWED_PATHS:
        return True
    if path.startswith("/v1/responses/"):
        return True
    if path.startswith("/telegram/"):
        return True
    if path.startswith("/tg-relay/"):
        return True
    if path.startswith("/telegram-file/"):
        return True
    return False


@app.get("/health")
async def health() -> dict:
    return {"status": "ok"}


# ─── Telegram Bot API proxy ────────────────────────────────────────────────────

TG_BASE = "https://api.telegram.org"

@app.post("/tg-relay/{token}")
async def telegram_relay(token: str, request: Request) -> Response:
    """Принимает webhook от Telegram и пересылает в branzy.app."""
    raw_body = await request.body()
    target_url = f"{BRANZY_BASE_URL}/api/integrations/telegram-bot/webhook/{token}"
    timeout = httpx.Timeout(connect=10, read=15, write=15, pool=10)
    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            resp = await client.post(
                target_url,
                content=raw_body,
                headers={"content-type": "application/json"},
            )
            logger.info("tg-relay token=%s... -> %s %s", token[:8], target_url, resp.status_code)
            return Response(content=resp.content, status_code=resp.status_code, media_type="application/json")
    except Exception as exc:
        logger.warning("tg-relay error: %s", exc)
        return Response(content="relay error", status_code=504)


@app.get("/telegram-file/{token}/{file_path:path}")
async def telegram_file_proxy(token: str, file_path: str, request: Request) -> Response:
    if not _is_authorized(request):
        return Response(content="Unauthorized", status_code=401)

    upstream_url = f"{TG_BASE}/file/bot{token}/{file_path}"
    timeout = httpx.Timeout(connect=15, read=60, write=15, pool=15)
    try:
        async with httpx.AsyncClient(timeout=timeout, follow_redirects=True) as client:
            upstream = await client.get(upstream_url)
            return Response(
                content=upstream.content,
                status_code=upstream.status_code,
                media_type=upstream.headers.get("content-type", "application/octet-stream"),
            )
    except Exception as exc:
        logger.warning("Telegram file proxy error: %s", exc)
        return Response(content="Telegram file upstream error", status_code=504)


@app.post("/telegram/{token}/{method}")
async def telegram_proxy(token: str, method: str, request: Request) -> Response:
    if not _is_authorized(request):
        return Response(content="Unauthorized", status_code=401)

    raw_body = await request.body()
    upstream_url = f"{TG_BASE}/bot{token}/{method}"
    timeout = httpx.Timeout(connect=15, read=30, write=30, pool=15)
    try:
        async with httpx.AsyncClient(timeout=timeout, follow_redirects=False) as client:
            req = client.build_request(
                "POST", upstream_url,
                headers={"content-type": request.headers.get("content-type", "application/json")},
                content=raw_body or b"{}",
            )
            upstream = await client.send(req)
            return Response(
                content=await upstream.aread(),
                status_code=upstream.status_code,
                media_type=upstream.headers.get("content-type", "application/json"),
            )
    except Exception as exc:
        logger.warning("Telegram proxy error: %s", exc)
        return Response(content="Telegram upstream error", status_code=504)


@app.post("/v1/chat/completions")
async def chat_completions_proxy(request: Request) -> Response:
    return await _proxy_post(request, "/v1/chat/completions")


@app.post("/v1/responses")
async def responses_proxy(request: Request) -> Response:
    return await _proxy_post(request, "/v1/responses")


@app.post("/v1/images/generations")
async def images_generations_proxy(request: Request) -> Response:
    return await _proxy_post(request, "/v1/images/generations")


@app.post("/v1/audio/transcriptions")
async def audio_transcriptions_proxy(request: Request) -> Response:
    return await _proxy_post(request, "/v1/audio/transcriptions")


@app.get("/v1/responses/{response_id}")
async def response_retrieve_proxy(response_id: str, request: Request) -> Response:
    return await _proxy_get(request, f"/v1/responses/{response_id}")


@app.middleware("http")
async def log_requests(request: Request, call_next):
    if not _is_allowed_path(request.url.path) and request.url.path != "/health":
        return Response(content="Not found", status_code=404)

    start_ts = time.monotonic()
    response = await call_next(request)
    duration_ms = (time.monotonic() - start_ts) * 1000
    logger.info(
        "%s %s -> %s (%.0f ms)",
        request.method,
        request.url.path,
        response.status_code,
        duration_ms,
    )
    return response
