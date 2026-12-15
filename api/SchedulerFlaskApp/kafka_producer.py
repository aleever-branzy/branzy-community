import json
import os

from kafka import KafkaProducer

_producer = None


def _kafka_bootstrap_servers():
    raw = os.environ.get("KAFKA_BOOTSTRAP_SERVERS", "localhost:9092")
    return [item.strip() for item in raw.split(",") if item.strip()]


def _get_producer():
    global _producer
    if _producer is None:
        _producer = KafkaProducer(
            bootstrap_servers=_kafka_bootstrap_servers(),
            value_serializer=lambda value: json.dumps(value).encode("utf-8"),
            retries=3,
            max_block_ms=5000,
            request_timeout_ms=5000,
            api_version_auto_timeout_ms=5000,
        )
    return _producer
