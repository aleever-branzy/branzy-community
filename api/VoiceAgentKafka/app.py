"""
VoiceAgentKafka (branzy_voice_agent) — разбирает ввод пользователя из кнопки голоса.

API кладёт ввод в базу и шлёт {input_id} в Kafka. Воркер определяет вид ввода
(новость, анализ, команда), запускает функцию и пишет реакцию в ввод. Сам ничего
не меняет в проектах: правки вносит API после подтверждения пользователя.
Сообщение подтверждается только после записи реакции.

Код моделей и сервисов общий с BaseFlaskApp. Окружение то же, что у branzy_api.
"""

import json
import logging
import os
import sys
import time

from kafka import KafkaConsumer
from kafka.errors import CommitFailedError

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "BaseFlaskApp"))

from app_paths import apply_storage_paths  # noqa: E402
from routes import app  # noqa: E402
from db_config.config import VoiceInputDbTable, db  # noqa: E402
from services import voice_inputs as voice  # noqa: E402

import dispatcher  # noqa: E402
from functions import FUNCTIONS  # noqa: E402
from notify import announce  # noqa: E402

log = logging.getLogger("voice_agent")
log.setLevel(logging.INFO)
log.addHandler(logging.FileHandler("basic_logging.log"))
log.addHandler(logging.StreamHandler())  # в journalctl

BOOTSTRAP_SERVERS = os.environ.get("KAFKA_BOOTSTRAP_SERVERS", "localhost:9092").split(",")
GROUP_ID = "branzy-voice-agent-group"
RECONNECT_DELAY_SEC = 5

apply_storage_paths(app, production=os.environ.get("APP_MODE", "debug") == "production")


def handle(message):
    """Разбирает один ввод. Повторная доставка уже разобранного ничего не меняет."""
    row = db.session.get(VoiceInputDbTable, int(message["input_id"]))
    if row is None or row.status != voice.STATUS_QUEUED:
        return
    try:
        kind, reply = dispatcher.run(row.user_id, row.text, FUNCTIONS, voice.pending_draft(row.user_id, exclude_id=row.id))
        row.kind = kind
        row.reply = reply
        row.status = voice.STATUS_DONE
    except Exception:
        log.exception("voice input %s failed", row.id)
        db.session.rollback()
        row = db.session.get(VoiceInputDbTable, int(message["input_id"]))
        row.status = voice.STATUS_FAILED
    db.session.commit()
    announce(row)


def consume():
    consumer = KafkaConsumer(
        voice.KAFKA_TOPIC,
        bootstrap_servers=BOOTSTRAP_SERVERS,
        group_id=GROUP_ID,
        auto_offset_reset="earliest",
        enable_auto_commit=False,
        max_poll_records=1,
        max_poll_interval_ms=10 * 60 * 1000,
        value_deserializer=lambda raw: json.loads(raw.decode("utf-8")),
    )
    log.info("voice agent: listening %s", voice.KAFKA_TOPIC)
    for record in consumer:
        with app.app_context():
            try:
                handle(record.value)
            except (KeyError, TypeError, ValueError):
                log.exception("voice agent: bad message %r", record.value)
        try:
            consumer.commit()
        except CommitFailedError:
            log.warning("voice agent: offset not committed, the input will be delivered again")


def main():
    while True:
        try:
            consume()
        except Exception:
            log.exception("voice agent: restarting in %s s", RECONNECT_DELAY_SEC)
            time.sleep(RECONNECT_DELAY_SEC)


if __name__ == "__main__":
    main()
