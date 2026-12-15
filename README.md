# Branzy

![Branzy: проект в табличном виде — задачи по этапам, статусы, участники, сроки, приоритеты и метки](docs/images/screenshot.webp)

**Это исходный код официального сервиса Branzy, который работает на [branzy.app](https://branzy.app).** Здесь лежит основа сервиса, на которой собрана
облачная версия: тот же бэкенд (`api/`) и веб-приложение (`react/`). Хотите просто пользоваться, без установки, — открывайте [branzy.app](https://branzy.app).
Хотите развернуть у себя или изучить код — вы в нужном месте.

(English: this is the source code of the official Branzy service running at [branzy.app](https://branzy.app). Use the hosted version there, or self-host from here.)

Branzy — рабочее пространство, где чаты, задачи, встречи и звонки связаны между собой: мессенджер вокруг видеовстреч с трекером задач и ИИ-агентом.
(English: a workspace that ties chat, tasks, meetings and calls together, with an AI agent. Docs below are in Russian; see `docs/` for the self-hosting guide.)

## Запуск одной командой

```bash
./start.sh
```

Нужны Docker с Compose v2 и `openssl`. Скрипт сам сгенерирует все пароли и ключи (`.env`), соберёт образы и поднимет стек на http://localhost:8080.
Затем откройте http://localhost:8080 и нажмите «Sign up».

> **Код подтверждения email.** Почта по умолчанию не настроена, письмо не придёт. Введите любой адрес (например `test@example.com`),
> а код возьмите командой `./start.sh codes` — она выведет последние коды из лога сервиса. Подключить настоящую почту: `INFO_MAIL_*` в `.env`.

Подробности: [docs/SELF_HOSTING.md](docs/SELF_HOSTING.md). Какой ключ за что отвечает и какие внешние сервисы нужны: [docs/SECRETS.md](docs/SECRETS.md).

## Состав репозитория

| Каталог / файл | Что внутри |
|---|---|
| `api/` | Python-сервисы: `BaseFlaskApp` (REST + Socket.IO), воркеры на Kafka, планировщик, MCP-сервер, поиск |
| `react/` | Веб-приложение (Vite + React) |
| `docker-compose.yml`, `docker/` | Запуск всего стека: Postgres, Redis, Kafka, OpenSearch, LiveKit, nginx и образы приложения |
| `static_files/` | Стикеры и иконки типов файлов (`thumb/`), копируются в образ |
| `setup.sh`, `start.sh`, `.env.example` | Генерация секретов и запуск одной командой |
| `docs/`, `scripts/` | Документация и проверка секретов |

## Безопасность

Секреты в репозиторий не коммитятся: `.env` и каталог `secrets/` в `.gitignore`. Перед публикацией и в CI запускайте `scripts/scan_secrets.sh`.

## Лицензия

Business Source License 1.1 (см. [LICENSE](LICENSE)). Исходный код открыт для чтения, изменения и самостоятельного использования, в том числе в
production. Нельзя предлагать Branzy третьим лицам как платный хостируемый сервис, конкурирующий с платными версиями Branzy. С 2030-12-15
(или раньше — через 4 года после первого публичного выпуска конкретной версии) код этой версии переходит под Apache License 2.0.
Это лицензия source-available, а не open source в определении OSI. Сторонние зависимости сохраняют свои лицензии.
