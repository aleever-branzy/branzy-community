"""Общее для скриптов создания индексов: клиент OpenSearch, размерность
вектора и базовый маппинг чанков. Каждый create_*_indices.py подключает только
этот модуль и поэтому запускается сам по себе."""

import os

from opensearchpy import OpenSearch

client = OpenSearch(
    hosts=[{"host": os.environ.get("OPENSEARCH_HOST", "localhost"), "port": int(os.environ.get("OPENSEARCH_PORT", "9200"))}],
    http_auth=("admin", os.environ.get("OPENSEARCH_ADMIN_PASSWORD", "")),
    scheme="https",
    use_ssl=True,
    verify_certs=False,
    ssl_show_warn=False,
    retry_on_timeout=True,
    max_retries=3,
    timeout=30,
)

VECTOR_DIMENSION = int(os.environ.get("KNOWLEDGE_VECTOR_DIMENSION", "1024"))


def chunk_mapping(extra_properties):
    """Маппинг индекса чанков (задачи, заметки): общие поля плюс свои."""
    properties = {
        "chunk_id": {"type": "keyword"},
        "source_id": {"type": "integer"},
        "project_id": {"type": "integer"},
        "chunk_index": {"type": "integer"},
        "content_version": {"type": "integer"},
        "title": {"type": "text"},
        "text": {"type": "text"},
        "embedding": {"type": "knn_vector", "dimension": VECTOR_DIMENSION},
        "updated_at": {"type": "date"},
    }
    properties.update(extra_properties)
    return {
        "settings": {"index": {"knn": True}},
        "mappings": {"properties": properties},
    }


def ensure_index(name, body):
    """Создаёт индекс, если его нет; существующий не трогает."""
    if client.indices.exists(index=name):
        print(f"Exists: {name}")
        return
    client.indices.create(index=name, body=body)
    print(f"Created: {name}")
