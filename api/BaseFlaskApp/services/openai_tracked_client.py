from __future__ import annotations

import os

from services.openai_client import client
from services.proxy_config import is_openai_proxy_active

class OpenAIUnavailableError(RuntimeError):
    pass


def is_openai_configured() -> bool:
    proxy_url = (os.environ.get("OPENAI_PROXY_URL") or "").strip()
    if is_openai_proxy_active() and proxy_url:
        return bool((os.environ.get("OPENAI_PROXY_KEY") or "").strip())
    return bool((os.environ.get("OPENAI_API_KEY") or "").strip())


class TrackedOpenAIClient:
    def __init__(self, openai_client):
        self._client = openai_client

    def _ensure_configured(self) -> None:
        if not is_openai_configured():
            raise OpenAIUnavailableError("OPENAI_API_KEY is not configured")

    def chat_completions_create(self, *args, **kwargs):
        self._ensure_configured()
        completion = self._client.chat.completions.create(*args, **kwargs)
        return completion

    def responses_create(self, *args, **kwargs):
        self._ensure_configured()
        response = self._client.responses.create(*args, **kwargs)
        return response

    def audio_transcriptions_create(self, *args, **kwargs):
        self._ensure_configured()
        response = self._client.audio.transcriptions.create(*args, **kwargs)
        return response

    def responses_stream(self, *args, **kwargs):
        self._ensure_configured()
        kwargs = dict(kwargs)
        kwargs["stream"] = True
        stream = self._client.responses.create(*args, **kwargs)

        for event in stream:
            yield event

    def images_generate(self, *args, **kwargs):
        self._ensure_configured()
        response = self._client.images.generate(*args, **kwargs)
        return response

    def moderations_create(self, *args, **kwargs):
        self._ensure_configured()
        response = self._client.moderations.create(*args, **kwargs)
        return response


tracked_client = TrackedOpenAIClient(client)
