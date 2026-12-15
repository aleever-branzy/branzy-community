"""Индекс переписок (одно сообщение — один документ): branzy_messages_v1.

Маппинг сообщений намеренно уже, чем у чанков задач и заметок, и не наследует
их общие поля."""

import os

from opensearch_client import VECTOR_DIMENSION, ensure_index

MESSAGE_INDEX = os.environ.get("MESSAGE_INDEX", "branzy_messages_v1")


def ensure_message_index():
    properties = {
        "message_id": {"type": "integer"},
        "chat_id": {"type": "integer"},
        "project_id": {"type": "integer"},
        "task_id": {"type": "integer"},
        "author_user_id": {"type": "integer"},
        "answer_id": {"type": "integer"},
        "kind": {"type": "keyword"},
        "chat_kind": {"type": "keyword"},
        "channel_type": {"type": "keyword"},
        "text": {"type": "text"},
        "created_at": {"type": "date"},
        "updated_at": {"type": "date"},
        "embedding": {"type": "knn_vector", "dimension": VECTOR_DIMENSION},
    }
    ensure_index(
        MESSAGE_INDEX,
        {"settings": {"index": {"knn": True}}, "mappings": {"properties": properties}},
    )


if __name__ == "__main__":
    ensure_message_index()
