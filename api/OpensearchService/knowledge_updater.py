"""Kafka indexer for OpenSearch: task chunks, messages, meeting results.

One process, one thread per domain (a Kafka consumer is not thread-safe, so
every thread owns its consumer and its consumer group). A slow domain — for
example embedding a long meeting transcript — therefore never delays task
indexing."""

from __future__ import annotations

from html import escape as html_escape

import json
import logging
import os
import re
import sys
import threading
from datetime import datetime
from dataclasses import dataclass
from html.parser import HTMLParser

import requests
from kafka import KafkaConsumer
from opensearchpy import OpenSearch
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from db_config.config import (
    ColumnDbTable,
    DescriptionDbTable,
    LabelsDbTable,
    TaskLabelLinkDbTable,
    TaskDbTable,
)
TASK_INDEX = os.environ.get("TASK_INDEX", "branzy_task_chunks_v1")
EMBEDDING_HOST = os.environ.get("SENTANCE_TRANSFORMER_HOST", "http://localhost:5021").rstrip("/")
MAX_CHUNK_CHARS = 2400
OVERLAP_CHARS = 240
BLOCK_TAGS = {"p", "div", "li", "ol", "ul", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "pre", "br"}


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

log = logging.getLogger("knowledge_updater")
logging.basicConfig(level=logging.INFO)

db_url = os.environ.get("SQLALCHEMY_DATABASE_URI", "")
engine = create_engine(db_url, pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


@dataclass(frozen=True)
class KnowledgeChunk:
    index: int
    text: str


class _BlockTextParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self._parts: list[str] = []
        self._blocks: list[str] = []

    def _flush(self):
        raw = "".join(self._parts)
        for line in raw.splitlines() or [raw]:
            value = re.sub(r"\s+", " ", line).strip()
            if value:
                self._blocks.append(value)
        self._parts = []

    def handle_starttag(self, tag, attrs):
        if tag in BLOCK_TAGS:
            self._flush()

    def handle_endtag(self, tag):
        if tag in BLOCK_TAGS:
            self._flush()

    def handle_data(self, data):
        self._parts.append(data)

    def blocks(self):
        self._flush()
        return self._blocks


def html_blocks(value: str | None) -> list[str]:
    if not value:
        return []
    parser = _BlockTextParser()
    parser.feed(str(value))
    return parser.blocks()


def chunk_blocks(blocks: list[str], max_chars: int = MAX_CHUNK_CHARS) -> list[KnowledgeChunk]:
    if not blocks:
        return []

    result: list[KnowledgeChunk] = []
    current: list[str] = []
    current_size = 0

    def flush() -> None:
        nonlocal current, current_size
        if current:
            result.append(KnowledgeChunk(len(result), "\n\n".join(current).strip()))
            current = []
            current_size = 0

    for block in blocks:
        if len(block) > max_chars:
            flush()
            start = 0
            while start < len(block):
                end = min(start + max_chars, len(block))
                part = block[start:end].strip()
                if part:
                    result.append(KnowledgeChunk(len(result), part))
                if end >= len(block):
                    break
                start = max(end - OVERLAP_CHARS, start + 1)
            continue

        next_size = current_size + len(block) + (2 if current else 0)
        if current and next_size > max_chars:
            previous_tail = current[-1][-OVERLAP_CHARS:]
            flush()
            if previous_tail:
                current = [previous_tail]
                current_size = len(previous_tail)
        current.append(block)
        current_size += len(block) + (2 if len(current) > 1 else 0)

    flush()
    return result


def task_chunks(title: str | None, description: str | None) -> list[KnowledgeChunk]:
    blocks = html_blocks(description)
    if not blocks and title:
        blocks = [str(title).strip()]
    return chunk_blocks(blocks)


def embedding_input(context_title: str, chunk_text: str) -> str:
    prefix = f"{context_title.strip()}\n\n" if context_title.strip() else ""
    return "passage: " + prefix + chunk_text.strip()


def _deserialize(data):
    try:
        return json.loads(data.decode("utf-8")) if data else None
    except Exception:
        log.exception("Unable to decode Kafka message")
        return None


def _embeddings(texts: list[str]) -> list[list[float]]:
    if not texts:
        return []
    response = requests.post(
        f"{EMBEDDING_HOST}/embeddings",
        json={"texts": texts, "mode": "passage"},
        timeout=120,
    )
    response.raise_for_status()
    vectors = response.json().get("vectors") or []
    if len(vectors) != len(texts):
        raise RuntimeError("Embedding service returned an unexpected vector count")
    return vectors


def _delete_source(index: str, source_id: int):
    client.delete_by_query(
        index=index,
        body={"query": {"term": {"source_id": int(source_id)}}},
        conflicts="proceed",
        refresh=True,
    )


def delete_source(source_type: str, source_id: int):
    # Старые события удаления заметок (источника больше нет) просто пропускаем.
    if source_type == "task":
        _delete_source(TASK_INDEX, source_id)


def _label_names(db, task_id):
    """Теги задачи одной строкой — поле label в индексе остаётся keyword."""
    rows = (
        db.query(LabelsDbTable.name)
        .join(TaskLabelLinkDbTable, TaskLabelLinkDbTable.label_id == LabelsDbTable.id)
        .filter(TaskLabelLinkDbTable.task_id == task_id)
        .order_by(LabelsDbTable.name)
        .all()
    )
    return ", ".join(r[0] for r in rows if r[0])


def _column_name(db, column_id):
    row = db.query(ColumnDbTable.name).filter(ColumnDbTable.id == column_id).first()
    return row[0] if row else ""


def _task_documents_html(db, task_id):
    """Описание и все остальные документы задачи одним HTML для индекса."""
    rows = (
        db.query(
            DescriptionDbTable.description,
            DescriptionDbTable.title,
            DescriptionDbTable.is_main,
        )
        .filter(DescriptionDbTable.task_id == task_id)
        .order_by(
            DescriptionDbTable.is_main.desc(),
            DescriptionDbTable.position.asc(),
            DescriptionDbTable.id.asc(),
        )
        .all()
    )
    parts = []
    for body, title, is_main in rows:
        if is_main:
            parts.append(body or "")
        elif body:
            parts.append("<h2>%s</h2>%s" % (html_escape(title or ""), body))
    return "\n".join(p for p in parts if p)


def upsert_task(task_id: int):
    db = SessionLocal()
    try:
        # Select only columns needed by indexing. The service's ORM model can
        # be ahead of the deployed DB schema (for example knowledge_status),
        # and selecting the full model would fail before indexing starts.
        task = (
            db.query(
                TaskDbTable.id,
                TaskDbTable.project_id,
                TaskDbTable.name,
                TaskDbTable.column_id,
                TaskDbTable.deleted,
            )
            .filter(TaskDbTable.id == int(task_id))
            .first()
        )
        # Мягко удалённая задача уходит из индекса так же, как физически удалённая.
        if task is None or task.deleted:
            _delete_source(TASK_INDEX, task_id)
            return
        description = _task_documents_html(db, task.id)
        version = 1
        title = str(task.name or "")
        chunks = task_chunks(title, description)
        if not chunks:
            _delete_source(TASK_INDEX, task.id)
            return
        inputs = [embedding_input(title, chunk.text) for chunk in chunks]
        vectors = _embeddings(inputs)
        _delete_source(TASK_INDEX, task.id)
        label = _label_names(db, task.id)
        column = _column_name(db, task.column_id)
        operations = []
        for chunk, vector in zip(chunks, vectors):
            chunk_id = f"task:{task.id}:chunk:{chunk.index}"
            operations.extend([
                {"index": {"_index": TASK_INDEX, "_id": chunk_id}},
                {
                    "chunk_id": chunk_id,
                    "source_id": int(task.id),
                    "task_id": int(task.id),
                    "project_id": int(task.project_id),
                    "chunk_index": chunk.index,
                    "content_version": version,
                    "title": title,
                    "text": chunk.text,
                    "label": label,
                    "column": column,
                    "embedding": vector,
                    "updated_at": datetime.utcnow().isoformat(),
                },
            ])
        client.bulk(body=operations, refresh=True)
        log.info("Indexed task %s: %s chunks", task.id, len(chunks))
    finally:
        db.close()


def run_knowledge():
    consumer = KafkaConsumer(
        "knowledge-upsert",
        "knowledge-delete",
        "update-task-column",
        "update-task-label",
        bootstrap_servers=os.environ.get("KAFKA_BOOTSTRAP_SERVERS", "localhost:9092").split(","),
        auto_offset_reset="earliest",
        enable_auto_commit=True,
        group_id="opensearch-knowledge-chunks-v1",
        value_deserializer=_deserialize,
    )
    for message in consumer:
        event = message.value or {}
        try:
            is_delete = message.topic == "knowledge-delete"
            source_type = event.get("source_type") or "task"
            source_id = int(event.get("source_id") or event.get("task_id"))
            if is_delete:
                delete_source(source_type, source_id)
                continue
            if source_type == "task":
                upsert_task(source_id)
        except Exception:
            log.exception("Knowledge indexing failed for event %s", event)


def run():
    """Запускает по потоку на каждый домен и следит за ними: если любой поток
    остановился (для сообщений и встреч это означает неудачную индексацию, которую
    нельзя пропускать), процесс завершается с ошибкой, и systemd перезапускает его —
    как раньше при падении однопоточного цикла."""
    # Тянут свои клиенты OpenSearch и БД, поэтому импортируются не на уровне модуля.
    import message_updater

    failed = threading.Event()

    def guarded(name, target):
        def runner():
            try:
                target()
                log.error("Indexer thread %s stopped unexpectedly", name)
            except Exception:
                log.exception("Indexer thread %s crashed", name)
            finally:
                failed.set()
        return threading.Thread(target=runner, name=name, daemon=True)

    threads = [
        guarded("knowledge", run_knowledge),
        guarded("messages", message_updater.run),
    ]
    for thread in threads:
        thread.start()
    log.info("Indexer threads started: %s", ", ".join(t.name for t in threads))
    failed.wait()
    sys.exit(1)


if __name__ == "__main__":
    run()
