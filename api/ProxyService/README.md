OpenAI Proxy Service

Purpose
- OpenAI-compatible proxy used by the monolith.
- Supports /v1/chat/completions, /v1/responses (including stream=True),
  /v1/images/generations, and /v1/audio/transcriptions.

Env
- OPENAI_API_KEY (required)
- OPENAI_PROXY_INTERNAL_TOKEN (required)
- OPENAI_UPSTREAM_BASE_URL (optional, default https://api.openai.com)
- OPENAI_PROXY_TIMEOUT (optional, default 120)
- LOG_LEVEL (optional)

Run (local)
- python -m venv .venv
- . .venv/bin/activate
- pip install -r requirements.txt
- OPENAI_API_KEY=... OPENAI_PROXY_INTERNAL_TOKEN=... uvicorn main:app --host 0.0.0.0 --port 8001
