"""
ImporterKafka (branzy_importer) — выполняет импорт задач и его откат.

API кладёт задание в файл и шлёт в Kafka {action, batch_id, user_id}. Сообщение
подтверждается только после выполнения: если сервис перезапустили посреди
импорта, оно придёт снова и работа продолжится с первой незаписанной пачки.

Код моделей и разбора общий с BaseFlaskApp. Окружение то же, что у branzy_api.
"""

import json
import logging
import os
import sys
import time
from datetime import datetime

from kafka import KafkaConsumer
from kafka.errors import CommitFailedError

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "BaseFlaskApp"))

from app_paths import apply_storage_paths  # noqa: E402
from routes import app  # noqa: E402
from db_config.config import ImportBatchDbTable, db  # noqa: E402
from services import import_batches as batches  # noqa: E402
from services.import_parser import parse_csv  # noqa: E402

import jobs  # noqa: E402

log = logging.getLogger("importer")
log.setLevel(logging.INFO)
log.addHandler(logging.FileHandler("basic_logging.log"))
log.addHandler(logging.StreamHandler())  # в journalctl

BOOTSTRAP_SERVERS = os.environ.get("KAFKA_BOOTSTRAP_SERVERS", "localhost:9092").split(",")
GROUP_ID = "branzy-importer-group"
RECONNECT_DELAY_SEC = 5

apply_storage_paths(app, production=os.environ.get("APP_MODE", "debug") == "production")


def handle(message):
    """Выполняет одно задание. Повторная доставка уже сделанного ничего не меняет."""
    action = message.get("action")
    batch_id = int(message["batch_id"])
    folder = app.config["IMPORT_FILES"]
    batch = db.session.get(ImportBatchDbTable, batch_id)

    if action == batches.ACTION_ROLLBACK:
        if batch is not None and batch.status == batches.STATUS_ROLLING_BACK:
            jobs.run_rollback(batch_id, int(message["user_id"]))
            batches.delete_job(folder, batch_id)
        return

    if batch is None or batch.status not in (batches.STATUS_QUEUED, batches.STATUS_RUNNING):
        batches.delete_job(folder, batch_id)
        return
    try:
        data, parse_options, plan = batches.read_job(folder, batch_id)
        parsed = parse_csv(data, **parse_options)
    except Exception:
        log.exception("import %s: job file is unreadable", batch_id)
        batches.mark_failed(batch_id, "import_failed")
        return
    batch.status = batches.STATUS_RUNNING
    batch.updated_at = datetime.now()
    db.session.commit()
    jobs.run_batch(batch_id, parsed, plan)
    batches.delete_job(folder, batch_id)


def consume():
    consumer = KafkaConsumer(
        batches.KAFKA_TOPIC,
        bootstrap_servers=BOOTSTRAP_SERVERS,
        group_id=GROUP_ID,
        auto_offset_reset="earliest",
        enable_auto_commit=False,
        # Импорт большого файла идёт минутами — брокер не должен счесть нас мёртвыми.
        max_poll_records=1,
        max_poll_interval_ms=60 * 60 * 1000,
        value_deserializer=lambda raw: json.loads(raw.decode("utf-8")),
    )
    log.info("importer: listening %s", batches.KAFKA_TOPIC)
    for record in consumer:
        # Ошибка базы здесь не подтверждает сообщение: цикл переподключится и повторит.
        with app.app_context():
            try:
                handle(record.value)
            except (KeyError, TypeError, ValueError):
                log.exception("importer: bad message %r", record.value)
        try:
            consumer.commit()
        except CommitFailedError:
            log.warning("importer: offset not committed, the job will be delivered again")


def main():
    while True:
        try:
            consume()
        except Exception:
            log.exception("importer: restarting in %s s", RECONNECT_DELAY_SEC)
            time.sleep(RECONNECT_DELAY_SEC)


if __name__ == "__main__":
    main()
