import os


_TRUE_VALUES = {"1", "true", "yes", "on"}


def is_openai_proxy_active() -> bool:
    """Return whether the shared OpenAI/Telegram proxy is explicitly enabled."""
    value = (os.environ.get("OPENAI_PROXY_ACTIVE") or "").strip().lower()
    return value in _TRUE_VALUES
