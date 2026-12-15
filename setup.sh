#!/usr/bin/env bash
# Интерактивная подготовка .env: спрашивает адрес и необязательные ключи, сама генерирует все секреты.
#   ./setup.sh            — создать .env или дозаполнить пустое (существующие значения не трогает)
#   ./setup.sh --yes      — без вопросов, только значения по умолчанию
#   ./setup.sh --reset    — начать с чистого .env (старый сохранится как .env.bak.<время>)
set -eu
cd "$(dirname "$0")"

YES=0; RESET=0
for a in "$@"; do
  case "$a" in
    --yes|-y) YES=1 ;;
    --reset) RESET=1 ;;
    -h|--help) sed -n 2,6p "$0"; exit 0 ;;
    *) echo "Неизвестный параметр: $a" >&2; exit 2 ;;
  esac
done

command -v openssl >/dev/null 2>&1 || { echo "Нужен openssl" >&2; exit 1; }
[ -f .env.example ] || { echo "Не найден .env.example" >&2; exit 1; }

if [ -f .env ] && [ "$RESET" = 1 ]; then
  cp .env ".env.bak.$(date +%Y%m%d%H%M%S)"
  rm .env
  echo "Старый .env сохранён как .env.bak.* (удалите его после проверки: там секреты)."
fi
[ -f .env ] || cp .env.example .env
chmod 600 .env
mkdir -p secrets

# ---------- помощники ----------
rand_alnum() { openssl rand -base64 128 | tr -dc 'A-Za-z0-9' | head -c "$1"; }
rand_hex()   { openssl rand -hex "$1"; }
fernet_key() { openssl rand -base64 32 | tr '+/' '-_'; }

get_var() { awk -F= -v k="$1" '$1==k {sub(/^[^=]*=/,""); print; exit}' .env; }

set_var() { # set_var KEY VALUE — всегда записывает
  local tmp; tmp="$(mktemp)"
  if grep -q "^$1=" .env; then
    KEY="$1" VAL="$2" awk -F= 'BEGIN{k=ENVIRON["KEY"]; v=ENVIRON["VAL"]} $1==k {print k"="v; next} {print}' .env > "$tmp"
  else
    cat .env > "$tmp"; printf '%s=%s\n' "$1" "$2" >> "$tmp"
  fi
  cat "$tmp" > .env; rm -f "$tmp"; chmod 600 .env
}

fill() { # fill KEY GENERATED_VALUE — только если пусто
  if [ -z "$(get_var "$1")" ]; then set_var "$1" "$2"; echo "  + $1 сгенерирован"; fi
}

ask() { # ask KEY "вопрос" [secret] — спрашивает, если пусто
  local key="$1" q="$2" secret="${3:-}" cur val
  cur="$(get_var "$key")"
  [ -n "$cur" ] && return 0
  [ "$YES" = 1 ] && return 0
  if [ "$secret" = secret ]; then
    printf '%s (Enter — пропустить): ' "$q"; stty -echo 2>/dev/null || true; read -r val || true; stty echo 2>/dev/null || true; echo
  else
    printf '%s (Enter — пропустить): ' "$q"; read -r val || true
  fi
  [ -n "$val" ] && set_var "$key" "$val"
  return 0
}

yesno() { # yesno "вопрос" default(y/n)
  [ "$YES" = 1 ] && { [ "$2" = y ]; return; }
  local r; printf '%s [%s]: ' "$1" "$([ "$2" = y ] && echo Y/n || echo y/N)"; read -r r || true
  r="${r:-$2}"; case "$r" in y|Y|д|Д|yes) return 0 ;; *) return 1 ;; esac
}

echo "== Branzy: подготовка .env =="

# ---------- адрес и профили ----------
if [ "$YES" = 0 ]; then
  cur="$(get_var PUBLIC_HOST)"
  printf 'Адрес, по которому откроют Branzy [%s]: ' "$cur"; read -r v || true
  [ -n "${v:-}" ] && set_var PUBLIC_HOST "${v%/}"
fi
host="$(get_var PUBLIC_HOST)"
case "$host" in
  http://localhost:*) set_var WEB_PORT "${host##*:}" ;;
esac

profiles="$(get_var COMPOSE_PROFILES)"
if [ -z "$profiles" ] && [ "$YES" = 0 ]; then
  list=""
  yesno "Включить поиск по смыслу (OpenSearch + эмбеддинги, ~6 ГБ ОЗУ, первая загрузка модели ~2 ГБ)?" n && list="search"
  yesno "Включить видеозвонки (LiveKit)?" n && list="${list:+$list,}calls"
  set_var COMPOSE_PROFILES "$list"
  profiles="$list"
fi

# ---------- секреты, которые генерируем ----------
echo "Секреты:"
fill POSTGRES_PASSWORD        "$(rand_alnum 32)"
fill BASE_FLASK_APP_SECRET    "$(rand_hex 32)"
fill SCHEDULER_SECRET_KEY     "$(rand_hex 32)"
fill FLASK_APP_SECRET         "$(rand_hex 32)"
fill RATE_LIMIT_KEY_SECRET    "$(rand_hex 32)"
fill INTEGRATIONS_ENC_KEY     "$(fernet_key)"
fill OPENSEARCH_ADMIN_PASSWORD "Bz9-$(rand_alnum 28)"
fill LIVEKIT_API_KEY          "API$(rand_alnum 12)"
fill LIVEKIT_API_SECRET       "$(rand_alnum 40)"
if [ -z "$(get_var LIVEKIT_URL)" ]; then
  ws="$(printf '%s' "$host" | sed -e 's#^https://#wss://#' -e 's#^http://#ws://#')"
  set_var LIVEKIT_URL "$ws/livekit"
fi

# ---------- необязательные внешние ключи ----------
if [ "$YES" = 0 ]; then
  echo
  echo "Внешние сервисы. Всё необязательно: без ключа функция просто выключена (подробности — docs/SECRETS.md)."
  ask OPENAI_API_KEY    "OpenAI API key (ИИ-функции)" secret
  ask SONIOX_API_KEY    "Soniox API key (голосовой ввод)" secret
  ask GOOGLE_CLIENT_ID  "Google OAuth client id (вход через Google)"
  [ -n "$(get_var GOOGLE_CLIENT_ID)" ] && ask GOOGLE_CLIENT_SECRET "Google OAuth client secret" secret
  ask INFO_MAIL_HOST    "SMTP-сервер (почта; порт 587 STARTTLS)"
  if [ -n "$(get_var INFO_MAIL_HOST)" ]; then
    ask INFO_MAIL_SENDER   "Адрес отправителя"
    ask INFO_MAIL_PASSWORD "Пароль SMTP" secret
  fi
fi

echo
echo "Готово: .env создан (права 600). Он в .gitignore — не коммитьте и не пересылайте."
echo "Профили compose: ${profiles:-только ядро}"
echo "Запуск:   ./start.sh      (или docker compose up -d --build)"
