#!/usr/bin/env bash
# Smoke-check: security headers + sensitive paths.
# Usage: security_smoke_check.sh <base_url>
set -uo pipefail

BASE_URL="${1:-}"
if [ -z "$BASE_URL" ]; then
  echo "Usage: $0 <base_url>" >&2
  exit 2
fi
BASE_URL="${BASE_URL%/}"

fail=0

headers="$(curl -sS -I -L --max-time 20 "$BASE_URL/")" || { echo "::error::Cannot reach $BASE_URL"; exit 1; }

require_header() {
  if ! printf '%s\n' "$headers" | grep -qi "^$1:"; then
    echo "::error::Missing security header: $1"
    fail=1
  else
    echo "OK header: $1"
  fi
}

require_header "Strict-Transport-Security"
require_header "X-Content-Type-Options"
require_header "Referrer-Policy"
require_header "Content-Security-Policy"
if ! printf '%s\n' "$headers" | grep -qiE '^(X-Frame-Options:|Content-Security-Policy:.*frame-ancestors)'; then
  echo "::error::Missing clickjacking protection (X-Frame-Options / frame-ancestors)"
  fail=1
fi

# SPA-фолбэк отдаёт 200 text/html на любой путь, поэтому считаем утечкой только
# 200 с не-HTML типом содержимого.
paths=(
  /.env /.git/config /.git/HEAD /.DS_Store /backup.sql /dump.sql
  /config.py /docker-compose.yml /requirements.txt /id_rsa /.htpasswd
)
for p in "${paths[@]}"; do
  out="$(curl -sS -o /dev/null --max-time 20 -w '%{http_code} %{content_type}' "$BASE_URL$p")" || continue
  code="${out%% *}"
  ctype="${out#* }"
  if [ "$code" = "200" ] && ! printf '%s' "$ctype" | grep -qi 'text/html'; then
    echo "::error::Sensitive path exposed: $p ($code, $ctype)"
    fail=1
  else
    echo "OK path: $p ($code)"
  fi
done

exit "$fail"
