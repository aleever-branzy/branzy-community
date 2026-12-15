"""Index message events from the existing ``messages`` Kafka topic.

This consumer deliberately uses its own consumer group.  The notification and
Marta consumers therefore continue to receive every message event as before.
The event already contains the message text and searchable metadata, so this
projection does not add a synchronous OpenSearch call to the message request.
"""

from __future__ import annotations

import html
import json
import logging
import os
import re

import requests
from kafka import KafkaConsumer
from opensearchpy import OpenSearch


MESSAGE_INDEX = os.environ.get("MESSAGE_INDEX", "branzy_messages_v1")
KAFKA_BOOTSTRAP = os.environ.get("KAFKA_BOOTSTRAP", "localhost:9092")
KAFKA_GROUP = os.environ.get(
    "MESSAGE_OPENSEARCH_KAFKA_GROUP", "opensearch-message-indexer-v1"
)
EMBEDDING_HOST = os.environ.get(
    "SENTANCE_TRANSFORMER_HOST", "http://localhost:5021"
).rstrip("/")

log = logging.getLogger("message_updater")
logging.basicConfig(level=logging.INFO)

client = OpenSearch(
    hosts=[{"host": os.environ.get("OPENSEARCH_HOST", "localhost"), "port": int(os.environ.get("OPENSEARCH_PORT", "9200"))}],
    http_auth=("admin", os.environ.get("OPENSEARCH_ADMIN_PASSWORD", "")),
    scheme=os.environ.get("OPENSEARCH_SCHEME", "https"),
    use_ssl=True,
    verify_certs=False,
    ssl_show_warn=False,
    retry_on_timeout=True,
    max_retries=3,
    timeout=30,
)


def _json_deserializer(data):
    if not data:
        return None
    try:
        return json.loads(data.decode("utf-8"))
    except (TypeError, UnicodeDecodeError, json.JSONDecodeError):
        log.exception("Unable to decode messages Kafka event")
        return None


def _plain_text(value):
    """Keep indexing independent of the HTML used by the chat editor."""
    text = html.unescape(str(value or ""))
    text = re.sub(r"<[^>]+>", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def _embedding(text):
    if not text:
        return None
    response = requests.post(
        f"{EMBEDDING_HOST}/embeddings",
        json={"texts": [text], "mode": "passage"},
        timeout=120,
    )
    response.raise_for_status()
    vectors = response.json().get("vectors") or []
    if not vectors or not vectors[0]:
        raise RuntimeError("Embedding service returned no message vector")
    return vectors[0]


def _message_id(event):
    try:
        value = int(event.get("message_id"))
    except (TypeError, ValueError):
        return None
    return value if value > 0 else None


def _delete(event):
    message_id = _message_id(event)
    if message_id is None:
        return
    try:
        client.delete(index=MESSAGE_INDEX, id=f"message:{message_id}", refresh=False)
    except Exception as exc:
        # OpenSearch returns 404 for an event received after a backfill or a
        # repeated delete.  That is already the desired final state.
        if getattr(exc, "status_code", None) != 404:
            raise


def _upsert(event):
    message_id = _message_id(event)
    if message_id is None:
        log.warning("Skip message event without a valid message_id: %s", event)
        return

    text = _plain_text(event.get("message"))
    # Empty/attachment-only messages have no useful semantic content.  If an
    # edited message becomes empty, remove a previously indexed document.
    if not text:
        _delete(event)
        return

    vector = _embedding(text)
    body = {
        "message_id": message_id,
        "chat_id": int(event["chat_id"]) if event.get("chat_id") is not None else None,
        "project_id": int(event["project_id"]) if event.get("project_id") else None,
        "task_id": int(event["task_id"]) if event.get("task_id") else None,
        "author_user_id": int(event["user_id"]) if event.get("user_id") else None,
        "answer_id": int(event["answer_id"]) if event.get("answer_id") else None,
        "kind": event.get("kind") or "message",
        "chat_kind": event.get("chat_kind") or None,
        "channel_type": event.get("channel_type") or None,
        "text": text,
        "created_at": event.get("created_at"),
        "updated_at": event.get("updated_at") or event.get("created_at"),
        "embedding": vector,
    }
    client.index(index=MESSAGE_INDEX, id=f"message:{message_id}", body=body, refresh=False)


def handle_event(event):
    if not isinstance(event, dict):
        return
    event_type = str(event.get("event_type") or "create").strip().lower()
    if event_type == "delete":
        _delete(event)
    elif event_type in ("create", "edit"):
        _upsert(event)
    else:
        log.info("Ignore unsupported message event_type=%s", event_type)


def run():
    consumer = KafkaConsumer(
        "messages",
        bootstrap_servers=[KAFKA_BOOTSTRAP],
        auto_offset_reset="earliest",
        enable_auto_commit=False,
        group_id=KAFKA_GROUP,
        value_deserializer=_json_deserializer,
    )
    log.info(
        "Message OpenSearch indexer started | topic=messages group=%s index=%s",
        KAFKA_GROUP,
        MESSAGE_INDEX,
    )
    for record in consumer:
        try:
            handle_event(record.value)
            consumer.commit()
        except Exception:
            # Do not advance the offset on an indexing/embedding failure: the
            # process is restarted by the service manager and the same record
            # is then retried from the last committed offset.
            log.exception("Message indexing failed at Kafka offset=%s", record.offset)
            raise


if __name__ == "__main__":
    run()
