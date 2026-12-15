"""Индекс задач (чанки описаний): branzy_task_chunks_v1."""

import os

from opensearch_client import chunk_mapping, ensure_index

TASK_INDEX = os.environ.get("TASK_INDEX", "branzy_task_chunks_v1")
TASK_PROPERTIES = {
    "task_id": {"type": "integer"},
    "label": {"type": "keyword"},
    "column": {"type": "keyword"},
}


def ensure_task_index(name=TASK_INDEX):
    ensure_index(name, chunk_mapping(TASK_PROPERTIES))


if __name__ == "__main__":
    ensure_task_index()
