# Развёртывание Branzy у себя

Весь стек (база, очередь, API, воркеры, планировщик, MCP, веб-интерфейс) запускается одной командой через Docker Compose.
Секреты не нужно придумывать: их создаёт `./setup.sh`. Описание каждого ключа — в [SECRETS.md](SECRETS.md).

## Быстрый старт

Нужны Docker с Compose v2 и `openssl` (есть в macOS и почти везде в Linux). Ядру хватит ~4 ГБ ОЗУ, с поиском — ~8 ГБ.

```bash
git clone <адрес-репозитория> branzy && cd branzy
./start.sh
```

`start.sh` при первом запуске вызывает `setup.sh` (задаёт несколько вопросов), собирает образы, поднимает все сервисы и ждёт, пока API станет готов.
Затем откройте адрес из вывода (по умолчанию http://localhost:8080) и зарегистрируйтесь; про код подтверждения см. следующий раздел.

## Первый вход: регистрация и код подтверждения

Регистрация требует подтверждения email шестизначным кодом. Пока SMTP не настроен (`INFO_MAIL_*` в `.env` пусты), письма не отправляются,
а код выводится в лог сервиса `notifier`. Как зарегистрироваться:

1. Откройте http://localhost:8080/web_app/signup, введите **любой** адрес (хоть `test@example.com`) и нажмите «Continue».
2. В терминале, в каталоге репозитория, выполните:

   ```bash
   ./start.sh codes
   ```

   Вывод вида `[EMAIL CODE] test@example.com -> 123456` — это ваш код. Последние коды идут в конце списка.
3. Введите код в форму и задайте пароль.

Если команда ничего не показала, подождите пару секунд после «Continue» и повторите, либо смотрите лог напрямую:
`docker compose logs notifier | grep "EMAIL CODE"`. Код действует ограниченное время; кнопка «Send again» запрашивает новый.

Настоящие письма включаются заполнением `INFO_MAIL_HOST`, `INFO_MAIL_SENDER`, `INFO_MAIL_PASSWORD` в `.env` (порт 587, STARTTLS) и
`docker compose up -d`. После этого коды в лог выводиться перестают.

Без вопросов, только значения по умолчанию: `./setup.sh --yes && ./start.sh`.

Управление:

```bash
./start.sh status        # состояние сервисов
./start.sh logs api      # логи сервиса
./start.sh stop          # остановить, данные сохраняются
./start.sh down          # удалить контейнеры; данные остаются в томах
```

> Если запускаете `docker compose` напрямую, а не через `start.sh`: переменные, экспортированные в shell (`export OPENAI_API_KEY=…`),
> перекрывают `.env`. `start.sh` сбрасывает их сам; вручную — `unset` или `env -i`.

## Что спрашивает `setup.sh`

1. Адрес (`PUBLIC_HOST`). Для сервера в интернете — `https://ваш-домен`, см. «HTTPS» ниже.
2. Нужен ли поиск по смыслу (OpenSearch + модель эмбеддингов) и видеозвонки (LiveKit). Это профили compose, их можно включить позже: `COMPOSE_PROFILES=search,calls` в `.env`.
3. Необязательные ключи: OpenAI, Soniox, Google OAuth, SMTP. Можно пропустить всё.

Сгенерированное: пароль Postgres, ключ подписи JWT, ключ шифрования токенов интеграций (Fernet), секрет планировщика, пароль OpenSearch, пара ключей LiveKit.
Повторный запуск `./setup.sh` **не перезаписывает** уже заполненные значения, а только дозаполняет пустые. `./setup.sh --reset` создаёт новый `.env`
(старый сохраняется как `.env.bak.*`). Новые секреты не подойдут к уже созданной базе, поэтому после `--reset` на живой установке сначала сохраните
`POSTGRES_PASSWORD` и `INTEGRATIONS_ENC_KEY` из старого файла.

## Что без чего работает

| Без этого | Что происходит |
|---|---|
| `OPENAI_API_KEY` | Нет ИИ-функций (агент, разбор встреч, перевод, голосовой агент). Остальное работает |
| SMTP | Письма не уходят. Коды подтверждения email сервис печатает в свой лог: `./start.sh codes`. Регистрируйтесь с любым адресом (хоть `test@example.com`), код смотрите этой командой. Сброс пароля и письма-уведомления без SMTP недоступны |
| `SONIOX_API_KEY` | Нет голосового ввода |
| Профиль `search` | Нет поиска по смыслу (по задачам, сообщениям, знаниям); запросы к нему завершаются ошибкой, остальное работает |
| Профиль `calls` | Вход в видеозвонок отвечает 503 |
| Firebase / APNs | Нет push на телефон; письма и уведомления в приложении работают |
| Google / Microsoft | Только вход по email и паролю |

## HTTPS и публичный домен

Контейнер `web` отдаёт HTTP на `WEB_PORT`. Для сервера в интернете поставьте перед ним любой TLS-прокси (Caddy, Traefik, nginx на хосте), который
передаёт заголовки `Host` и `X-Forwarded-Proto`, проксирует WebSocket и пробрасывает всё на `127.0.0.1:WEB_PORT`. Самый короткий вариант — Caddy:

```
branzy.example.com {
    reverse_proxy 127.0.0.1:8080
}
```

В `.env` задайте `PUBLIC_HOST=https://branzy.example.com`, затем `docker compose up -d`. Cookie получат флаг Secure сами.
Для видеозвонков на публичном сервере: `LIVEKIT_USE_EXTERNAL_IP=true`, `LIVEKIT_URL=wss://branzy.example.com/livekit`, откройте порты 7881/tcp и 50000–50100/udp.
Вход в звонок требует HTTPS (камера и микрофон в браузере), на `localhost` работает и по HTTP.

## Данные и резервные копии

Всё состояние лежит в именованных томах Docker: `pgdata` (база), `branzy_static` (аватары, стикеры), `branzy_secure` (вложения задач и чатов),
`kafkadata`, `redisdata`, `osdata`, `hf_cache`. Копия базы:

```bash
docker compose exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -Fc "$POSTGRES_DB"' > branzy_$(date +%F).dump
```

Восстановление: `docker compose exec -T postgres sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists' < branzy_ДАТА.dump`.
Файлы вложений копируйте вместе с базой: в базе только ссылки на них.

## Обновление

```bash
git pull && ./start.sh
```

Таблицы создаёт `db.create_all()`: он **добавляет** отсутствующие таблицы, но не меняет существующие. Перед обновлением делайте резервную копию базы;
если в новой версии изменилась схема существующих таблиц, это будет сказано в описании релиза.

## Устройство

| Сервис | Что делает |
|---|---|
| `web` | nginx: собранный React-фронтенд (`/web_app/`), прокси `/api`, `/socket.io`, `/oauth`, `/mcp`, `/livekit`, файлы `/static_files` |
| `api` | Flask + Socket.IO (`api/BaseFlaskApp`) |
| `scheduler`, `notifier`, `changes-analytics`, `widgets-updater`, `importer`, `voice-agent` | Воркеры на Kafka и планировщик задач |
| `mcp` | MCP-сервер и OAuth для подключения Claude и других ИИ-агентов (`/mcp`) |
| `postgres`, `redis`, `kafka` | Хранилище, шина Socket.IO, очередь событий |
| `opensearch`, `embeddings`, `opensearch-*` | Профиль `search` |
| `livekit` | Профиль `calls` |
| `migrate` | Разовая задача: создаёт таблицы и завершается |

Все Python-сервисы собираются из одного образа (`docker/Dockerfile.api`), команда запуска у каждого своя. Наружу публикуется только порт `web`
(и порты LiveKit при профиле `calls`); Postgres, Redis, Kafka и OpenSearch доступны лишь внутри сети compose.

Не входит в compose: прокси OpenAI (`api/ProxyService`, нужен только если OpenAI недоступен напрямую с вашего сервера).

## Если что-то не поднялось

- `./start.sh status` — какой сервис в статусе `exited`/`unhealthy`.
- `./start.sh logs migrate` — ошибки создания таблиц; `./start.sh logs api` — ошибки запуска API (чаще всего пустой обязательный секрет — запустите `./setup.sh`).
- Kafka стартует до минуты; сервисы ждут её готовности (`depends_on: service_healthy`), так что первые минуты `./start.sh` ждёт.
- Профиль `search` на Linux требует `sudo sysctl -w vm.max_map_count=262144` (OpenSearch).
- Порт 8080 занят: поменяйте `WEB_PORT` и `PUBLIC_HOST` в `.env`.
