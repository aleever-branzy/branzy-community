#!/usr/bin/env bash
# Всё одной командой: готовит .env (если нет), собирает образы, поднимает стек и ждёт готовности.
#   ./start.sh            — запуск
#   ./start.sh stop       — остановить (данные сохраняются)
#   ./start.sh down       — удалить контейнеры, ДАННЫЕ ОСТАЮТСЯ в томах
#   ./start.sh logs [svc] — логи
#   ./start.sh status     — состояние сервисов
#   ./start.sh codes      — коды подтверждения email из лога (если SMTP не настроен)
set -eu
cd "$(dirname "$0")"

command -v docker >/dev/null 2>&1 || { echo "Установите Docker (https://docs.docker.com/get-docker/)" >&2; exit 1; }
docker compose version >/dev/null 2>&1 || { echo "Нужен Docker Compose v2 (команда 'docker compose')" >&2; exit 1; }
docker info >/dev/null 2>&1 || { echo "Docker не запущен: откройте Docker Desktop или запустите демон" >&2; exit 1; }

# Переменные из окружения shell имеют приоритет над .env в Docker Compose. Если они экспортированы в вашем профиле
# (например, рабочий OPENAI_API_KEY), стек получил бы их вместо значений из .env. Сбрасываем всё, что описано в .env.example.
for _v in $(grep -E '^[A-Z][A-Z0-9_]*=' .env.example | cut -d= -f1); do unset "$_v"; done

case "${1:-up}" in
  stop)   docker compose stop; exit 0 ;;
  down)   docker compose down; exit 0 ;;
  logs)   shift; docker compose logs -f --tail=100 "$@"; exit 0 ;;
  status) docker compose ps; exit 0 ;;
  codes)  docker compose logs --no-log-prefix --tail=500 notifier 2>&1 | grep 'EMAIL CODE' | tail -10 || true; exit 0 ;;
  up)     ;;
  *) echo "Использование: ./start.sh [up|stop|down|logs|status|codes]" >&2; exit 2 ;;
esac

if [ ! -f .env ]; then
  ./setup.sh
else
  ./setup.sh --yes >/dev/null   # дозаполнит новые обязательные ключи, существующие не трогает
fi

docker compose up -d --build || {
  echo; echo "Сборка или запуск не удались. Смотрите: ./start.sh status  и  ./start.sh logs <сервис>" >&2; exit 1; }

printf 'Жду готовности API'
for _ in $(seq 1 120); do
  state="$(docker inspect -f '{{.State.Health.Status}}' "$(docker compose ps -q api)" 2>/dev/null || echo none)"
  [ "$state" = healthy ] && break
  printf '.'; sleep 3
done
echo
if [ "$state" != healthy ]; then
  echo "API не стал healthy за 6 минут. Смотрите: ./start.sh logs migrate  и  ./start.sh logs api" >&2; exit 1
fi

port="$(awk -F= '$1=="WEB_PORT"{print $2}' .env)"; host="$(awk -F= '$1=="PUBLIC_HOST"{print $2}' .env)"
echo
echo "Branzy запущен: ${host:-http://localhost:${port:-8080}}"
echo "Остановить: ./start.sh stop   Логи: ./start.sh logs api"
if [ -z "$(awk -F= '$1=="INFO_MAIL_PASSWORD"{print $2}' .env)" ]; then
  echo "SMTP не настроен: код подтверждения при регистрации смотрите командой ./start.sh codes (подойдёт любой email)."
fi
