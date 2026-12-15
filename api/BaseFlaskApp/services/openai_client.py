import os

from openai import OpenAI
from services.proxy_config import is_openai_proxy_active

# Все текстовые вызовы идут на GPT-6 Luna. Это модель с рассуждением: параметра
# temperature у неё нет, глубина задаётся reasoning_effort (none|low|medium|high),
# а токены рассуждений тарифицируются как выходные.
GPT_MODEL = "gpt-6-luna"
GPT_ROUTER_MODEL = "gpt-6-luna"

_proxy_url = (os.environ.get("OPENAI_PROXY_URL") or "").strip()
_proxy_key = (os.environ.get("OPENAI_PROXY_KEY") or "").strip()
_direct_key = (os.environ.get("OPENAI_API_KEY") or "").strip()

if is_openai_proxy_active() and _proxy_url and _proxy_key:
    if not _proxy_url.startswith(("http://", "https://")):
        _proxy_url = "https://" + _proxy_url
    if not _proxy_url.rstrip("/").endswith("/v1"):
        _proxy_url = _proxy_url.rstrip("/") + "/v1"
    client = OpenAI(
        api_key=_proxy_key,
        base_url=_proxy_url,
    )
else:
    client = OpenAI(
        api_key=_direct_key,
    )
