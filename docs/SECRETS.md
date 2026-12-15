# Ключи, пароли и внешние сервисы Branzy

Справочник: какая переменная за что отвечает, кто её читает и что сломается, если её не задать.
Для самостоятельного развёртывания все значения хранятся в одном файле `.env` в корне репозитория.
Его создаёт `./setup.sh`: **сам генерирует** обязательные секреты и спрашивает только про внешние сервисы.
`.env` в `.gitignore` и в git не попадает.

Условные обозначения: **авто** — генерирует `./setup.sh`; **внеш.** — нужен аккаунт у стороннего сервиса, без него функция выключена,
остальное работает.

## 1. Обязательные секреты (генерируются автоматически)

| Переменная | Что это | Кто читает | Если сменить позже |
|---|---|---|---|
| `POSTGRES_PASSWORD` **авто** | Пароль пользователя БД (из него собирается `SQLALCHEMY_DATABASE_URI`) | postgres и все Python-сервисы | Менять только вместе с паролем в самой БД (`ALTER USER`); том `pgdata` хранит старый |
| `BASE_FLASK_APP_SECRET` **авто** | Ключ подписи JWT и сессий (≥32 символов, иначе API не стартует). Им же подписывается внутренний вызов планировщика → API | api, scheduler | Все пользователи разлогинятся |
| `SCHEDULER_SECRET_KEY` **авто** | Секретный ключ Flask-приложения планировщика | scheduler | Безопасно |
| `FLASK_APP_SECRET` **авто** | Секретный ключ сервиса эмбеддингов | embeddings | Безопасно |
| `RATE_LIMIT_KEY_SECRET` **авто** | Соль HMAC для ключей лимитов запросов (иначе берётся `BASE_FLASK_APP_SECRET`) | api | Безопасно, счётчики обнулятся |
| `INTEGRATIONS_ENC_KEY` **авто** | Fernet-ключ: шифрует в БД OAuth-токены интеграций (календари и т. п.) | api | **Не менять** после появления данных: сохранённые токены перестанут расшифровываться, интеграции придётся подключать заново |
| `OPENSEARCH_ADMIN_PASSWORD` **авто** | Пароль `admin` в OpenSearch (нужны заглавные, строчные, цифра и спецсимвол — генератор это учитывает) | opensearch и его клиенты (профиль `search`) | Сменить и в `.env`, и пересоздать том `osdata` |
| `LIVEKIT_API_KEY` / `LIVEKIT_API_SECRET` **авто** | Пара ключей LiveKit: бэкенд подписывает ими токены входа в звонок, SFU проверяет | api, livekit (профиль `calls`) | Перезапустить api и livekit |

Что генерируется и как: пароли и ключи — `openssl rand` (32–64 hex/буквенно-цифровых символа), `INTEGRATIONS_ENC_KEY` — 32 случайных байта в url-safe base64
(формат Fernet). Спецсимволов, ломающих URL подключения и shell, в значениях нет.

## 2. Адреса и порты

| Переменная | Назначение |
|---|---|
| `PUBLIC_HOST` | Публичный адрес (`http://localhost:8080` или `https://ваш-домен`). Попадает в ссылки из писем, cookie, CORS, OAuth issuer MCP. При `https://` cookie получают флаг Secure, при `http://` — нет |
| `WEB_PORT` | Порт nginx на хосте. Остальные сервисы наружу не публикуются |
| `COMPOSE_PROFILES` | `search`, `calls` или оба через запятую |

## 3. Внешние сервисы (необязательно)

Пустое значение = функция выключена, остальное продукт делает.

| Переменные | Сервис | Зачем | Где взять | Кто читает |
|---|---|---|---|---|
| `OPENAI_API_KEY` | OpenAI | Все ИИ-функции: агент Марта, разбор записей встреч, перевод чата, голосовой агент, проверка жалоб | platform.openai.com → API keys | api, voice-agent, scheduler |
| `OPENAI_PROXY_URL`, `OPENAI_PROXY_KEY` | Свой прокси к OpenAI (`api/ProxyService`) | Нужен, если сервер в регионе, откуда OpenAI недоступен. Если заданы, вместо прямого ключа используется прокси | Задаёте сами; у прокси свои `OPENAI_API_KEY` и `OPENAI_PROXY_INTERNAL_TOKEN` (см. `api/ProxyService/.env.example`) | api |
| `SONIOX_API_KEY` | Soniox | Распознавание речи: голосовой ввод и кнопка голоса на «Сегодня». Права: Temporary API keys и real-time STT | soniox.com | api, voice-agent |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google OAuth | Вход через Google (web: id попадает в сборку фронта как `VITE_GOOGLE_CLIENT_ID`); Google Calendar | Google Cloud Console → OAuth client (Web). Redirect и JS origins: ваш `PUBLIC_HOST` | api, web (id) |
| `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET`, `MICROSOFT_TENANT` | Microsoft Entra | Вход через Microsoft | Azure Portal → App registrations | api |
| `APPLE_CLIENT_ID` | Sign in with Apple | Для native iOS равен Bundle ID | Apple Developer | api |
| `INFO_MAIL_HOST`, `INFO_MAIL_PORT`, `INFO_MAIL_SENDER`, `INFO_MAIL_SENDER_NAME`, `INFO_MAIL_PASSWORD` | SMTP | Код подтверждения email, сброс пароля, уведомления. **Только порт 587 + STARTTLS** | Любой SMTP-провайдер | api, scheduler, notifier |
| `PADDLE_API_KEY`, `PADDLE_CLIENT_TOKEN`, `PADDLE_NOTIFICATION_KEY` | Paddle Billing | Платные подписки. Без них покупки отвечают ошибкой | Paddle → Developer tools. Вебхук: `<PUBLIC_HOST>/api/...` (см. `services/paddle.py`) | api |
| `FIREBASE_CREDENTIALS_PATH` (или `FIREBASE_CREDENTIALS_JSON`) | Firebase Cloud Messaging | Push на Android и web. Положите service-account JSON в `./secrets/`, путь укажите как `/run/secrets-host/<файл>.json` | Firebase Console → Project settings → Service accounts | notifier |
| `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_BUNDLE_ID`, `APNS_AUTH_KEY_PATH` | Apple Push | Push на iOS. Ключ `.p8` положите в `./secrets/` | Apple Developer → Keys | notifier |
| `TRIAL_GRANDFATHER_UNTIL` | — | Дата (ГГГГ-ММ-ДД): аккаунты старше неё не получают пробный период. Обычно пусто | — | api |

Дополнительно читаются, но в compose не прокинуты (при необходимости добавьте в `environment` общего блока `x-app-env`):
`CONTENT_REPORT_NOTIFICATION_API_URL / _STREAM_ID / _API_KEY` (уведомления модератору о жалобах, см. `api/BaseFlaskApp/.env.example`),
`PADDLE_PRODUCT_ID`, `PURGE_AFTER_DAYS` (через сколько дней после удаления физически стирать данные; `0` — никогда; по умолчанию 90),
`MESSAGE_PUSH_DEBOUNCE_SECONDS`, `OPENAI_PROJECT_COLUMNS_MODEL`.

## 4. Инфраструктура и кто к чему ходит

```
браузер ──► web (nginx) ─┬─► api :8000 (Flask + Socket.IO) ──► postgres, redis, kafka
                          ├─► mcp :8100 (MCP-сервер для ИИ-агентов)
                          └─► livekit :7880 (профиль calls)

kafka ──► notifier (push/почта/сокеты) · changes-analytics · widgets-updater · importer · voice-agent · opensearch-updater
scheduler ──► api (внутренние задачи), kafka, postgres
профиль search: opensearch + embeddings (intfloat/multilingual-e5-large) + opensearch-init/-query/-updater
```

| Сервис compose | Нужно для |
|---|---|
| `postgres` | Всё (PostgreSQL 16). Таблицы создаёт одноразовый `migrate` (`db.create_all()`) |
| `redis` | Socket.IO между процессами (db0), лимиты (db1), онлайн-статусы (db3) |
| `kafka` | События между сервисами. Один узел KRaft, без ZooKeeper |
| `api` | REST + Socket.IO |
| `scheduler` | Напоминания, повторы задач, чистка удалённого, проверка модерации |
| `notifier` | Push, письма, счётчики непрочитанного |
| `changes-analytics` | Статистика смены статусов |
| `widgets-updater` | Обновление карточек задач в чатах |
| `importer` | Импорт задач из CSV |
| `voice-agent` | Разбор голосового ввода |
| `mcp` | MCP + OAuth для Claude и других агентов |
| `web` | SPA и прокси |
| `opensearch`, `embeddings`, `opensearch-*` | Профиль `search` |
| `livekit` | Профиль `calls` (видеозвонки) |

В compose не входит прокси OpenAI (`api/ProxyService`): он нужен, только если сервер находится там, где OpenAI недоступен напрямую.

## 5. Проверка перед публикацией и в CI

```bash
scripts/scan_secrets.sh              # дерево
scripts/scan_secrets.sh --history    # плюс вся история
```

Сканер ищет ключи OpenAI/Google/AWS/GitHub/Slack/Telegram, приватные ключи, JWT, присваивания `password = "…"` и запрещённые типы файлов
(`.env`, `*.pem`, `*.p8`, `*.key`, service-account JSON). Известные безопасные находки — в `scripts/secrets-allowlist.txt`.
Дополнительно имеет смысл включить GitHub Secret Scanning и push protection в настройках публичного репозитория.
