"""Подпись access-токенов LiveKit.

SDK `livekit-api` не нужен: токен LiveKit — обычный HS256 JWT, PyJWT уже в
зависимостях. Медиапоток через Flask не идёт, бэкенд только выдаёт токены.

Конфигурация только через env:
    LIVEKIT_URL         wss://branzy.app/livekit
    LIVEKIT_API_KEY
    LIVEKIT_API_SECRET  тот же, что в LIVEKIT_KEYS контейнера LiveKit
"""

from __future__ import annotations

import json
import os
import secrets
import time

import jwt


# Токен нужен только на момент connect.
TOKEN_TTL = 600
# Запас назад по nbf: часы клиента и сервера расходятся на секунды.
NBF_SKEW = 10


class LiveKitNotConfigured(RuntimeError):
    """LIVEKIT_URL / LIVEKIT_API_KEY / LIVEKIT_API_SECRET не заданы."""


def _env(name: str) -> str:
    return (os.environ.get(name) or "").strip()


def livekit_url() -> str:
    """WS-адрес SFU для клиента."""
    return _env("LIVEKIT_URL")


def identity_for_user(user_id: int) -> str:
    return f"user_{int(user_id)}"


def identity_for_guest() -> str:
    """У гостя нет аккаунта: каждый вход — новая случайная identity."""
    return f"guest_{secrets.token_hex(8)}"


def build_access_token(
    *, room: str, identity: str, display_name: str = "", metadata: dict | None = None
) -> str:
    """JWT на вход в комнату `room` от лица `identity`."""
    key, secret = _env("LIVEKIT_API_KEY"), _env("LIVEKIT_API_SECRET")
    if not key or not secret or not livekit_url():
        raise LiveKitNotConfigured(
            "LIVEKIT_URL / LIVEKIT_API_KEY / LIVEKIT_API_SECRET are not set"
        )

    now = int(time.time())
    payload = {
        "iss": key,
        "sub": str(identity),
        "nbf": now - NBF_SKEW,
        "exp": now + TOKEN_TTL,
        "name": display_name or "",
        "video": {
            "room": room,
            "roomJoin": True,
            "canPublish": True,
            "canSubscribe": True,
            "canPublishData": True,
        },
    }
    if metadata:
        # LiveKit хранит metadata строкой и раздаёт её остальным участникам.
        payload["metadata"] = json.dumps(metadata, ensure_ascii=False)

    return jwt.encode(payload, secret, algorithm="HS256")
