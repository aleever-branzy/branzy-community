"""Standalone search API for the new task chunk index."""

import logging
import os
from datetime import datetime

from flask import Flask, jsonify, make_response, request
import requests
from opensearchpy import OpenSearch


app = Flask(__name__)
log = logging.getLogger("knowledge_query")
logging.basicConfig(level=logging.INFO)

TASK_INDEX = os.environ.get("TASK_INDEX", "branzy_task_chunks_v1")
MESSAGE_INDEX = os.environ.get("MESSAGE_INDEX", "branzy_messages_v1")
MEETING_INDEX = os.environ.get("MEETING_INDEX", "branzy_meetings_v1")
EMBEDDING_HOST = os.environ.get("SENTANCE_TRANSFORMER_HOST", "http://localhost:5021").rstrip("/")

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


def query_embedding(text: str) -> list[float]:
    response = requests.post(
        f"{EMBEDDING_HOST}/embeddings",
        json={"text": str(text or "").strip(), "mode": "query"},
        timeout=30,
    )
    response.raise_for_status()
    vector = response.json().get("query_vector")
    if not vector:
        raise RuntimeError("Embedding service returned no query vector")
    return vector


def _filter(project_ids):
    """Ограничение выдачи набором проектов.

    Принимает как один project_id, так и список: вызовы из «одного проекта» и
    глобальный поиск по всем доскам пользователя ходят одним путём.
    """
    values = project_ids if isinstance(project_ids, (list, tuple, set)) else [project_ids]
    ids = sorted({int(value) for value in values})
    if len(ids) == 1:
        return {"term": {"project_id": ids[0]}}
    return {"terms": {"project_id": ids}}


SEARCH_FIELDS = ["title^4", "heading^4", "text"]


def _text_clause(question: str, fields=None):
    """Совпадение по тексту: целые слова плюс префикс последнего.

    Индекс хранит слова целиком, поэтому один multi_match находит «задач» в
    «задача» только за счёт fuzziness и уже не находит «перв» в «первая».
    Второй клауз (bool_prefix) досматривает последнее слово запроса как
    префикс — это и есть поиск по началу слова, которого ждут от строки
    поиска. Хватает обоих: достаточно совпасть любому.

    Поиск по середине слова так не сделать — для него нужен ngram-анализатор
    и переиндексация чанков.
    """
    return {
        "bool": {
            "should": [
                {
                    "multi_match": {
                        "query": question,
                        "fields": fields or SEARCH_FIELDS,
                        "fuzziness": 1,
                        "operator": "and",
                    }
                },
                {
                    "multi_match": {
                        "query": question,
                        "fields": fields or SEARCH_FIELDS,
                        "type": "bool_prefix",
                        "operator": "and",
                    }
                },
            ],
            "minimum_should_match": 1,
        }
    }


SNIPPET_FRAGMENT_SIZE = 220


def _highlight_config():
    """A chunk stored in the index can run to MAX_CHUNK_CHARS (2400 chars) —
    several paragraphs glued together, not a sentence. Highlighting picks the
    short window actually containing the match instead of the whole chunk.
    pre_tags/post_tags are empty: this only selects the excerpt, it doesn't
    mark it up — the client renders it as plain text.
    """
    return {
        "pre_tags": [""],
        "post_tags": [""],
        "fields": {
            "text": {
                "fragment_size": SNIPPET_FRAGMENT_SIZE,
                "number_of_fragments": 1,
                "no_match_size": SNIPPET_FRAGMENT_SIZE,
            }
        },
    }


def _snippet_from_hit(hit):
    """The highlighted excerpt around the match, falling back to the start of
    the raw chunk text for hits highlighting can't cover (e.g. a kNN/semantic
    hit, which has no matched term to highlight)."""
    fragments = (hit.get("highlight") or {}).get("text")
    if fragments:
        return fragments[0]
    text = (hit.get("_source") or {}).get("text") or ""
    return text[:SNIPPET_FRAGMENT_SIZE].strip()


def _lexical(index: str, project_ids, question: str, size: int = 50):
    body = {
        "size": size,
        "_source": True,
        "highlight": _highlight_config(),
        "query": {
            "bool": {
                "filter": [_filter(project_ids)],
                "must": _text_clause(question),
            }
        },
    }
    return client.search(index=index, body=body)["hits"]["hits"]


def _lexical_tasks(project_ids: list[int], question: str, size: int = 50):
    """Search task chunks directly, restricted to an already authorized set.

    Без collapse по task_id: поле появилось в документах не сразу, и на старых
    чанках схлопывание выкидывало их из выдачи целиком. Задачи схлопываем в
    Python — заодно так же, как заметки.
    """
    body = {
        "size": size,
        "_source": True,
        "highlight": _highlight_config(),
        "query": {
            "bool": {
                "filter": [{"terms": {"project_id": [int(project_id) for project_id in project_ids]}}],
                "must": _text_clause(question),
            }
        },
    }
    return client.search(index=TASK_INDEX, body=body)["hits"]["hits"]


def _semantic(index: str, project_ids, question: str, size: int = 50):
    vector = query_embedding(question)
    body = {
        "size": size,
        "_source": True,
        "query": {
            "bool": {
                "filter": [_filter(project_ids)],
                "must": {"knn": {"embedding": {"vector": vector, "k": size}}},
            }
        },
    }
    return client.search(index=index, body=body)["hits"]["hits"]


def _message_filter(payload: dict):
    """Build OpenSearch filters for the message search route.

    Authorization is intentionally not implemented here: this service is an
    internal search service. The authenticated Branzy API must resolve the
    user's allowed chat IDs and pass them as ``chat_ids``.
    """
    filters = []

    def add_terms(field, key):
        values = payload.get(key)
        if values is None:
            return
        if not isinstance(values, list):
            raise ValueError(f"{key} must be an array")
        normalized = []
        for value in values:
            try:
                number = int(value)
            except (TypeError, ValueError):
                raise ValueError(f"{key} must contain integers")
            if number <= 0:
                raise ValueError(f"{key} must contain positive integers")
            if number not in normalized:
                normalized.append(number)
        if normalized:
            filters.append({"terms": {field: normalized}})
        else:
            # An explicitly empty allow-list must return no hits, not all
            # messages.
            filters.append({"bool": {"must_not": {"exists": {"field": "message_id"}}}})

    add_terms("chat_id", "chat_ids")
    add_terms("project_id", "project_ids")
    add_terms("author_user_id", "author_user_ids")

    for field, key in (("kind", "kinds"), ("chat_kind", "chat_kinds"), ("channel_type", "channel_types")):
        values = payload.get(key)
        if values is None:
            continue
        if not isinstance(values, list) or not all(isinstance(value, str) and value.strip() for value in values):
            raise ValueError(f"{key} must be an array of non-empty strings")
        filters.append({"terms": {field: sorted({value.strip() for value in values})}})

    date_range = {}
    for key, operator in (("since", "gte"), ("until", "lte")):
        value = payload.get(key)
        if value is None or str(value).strip() == "":
            continue
        raw = str(value).strip()
        try:
            datetime.fromisoformat(raw.replace("Z", "+00:00"))
        except ValueError:
            raise ValueError(f"{key} must be an ISO-8601 datetime")
        date_range[operator] = raw
    if date_range:
        filters.append({"range": {"created_at": date_range}})

    # Search over user-authored conversation messages by default. Callers can
    # explicitly request system cards with kinds=["system_card"].
    if not payload.get("kinds"):
        filters.append({"term": {"kind": "message"}})
    return filters


def _message_text_query(question: str, filters, size: int):
    return {
        "size": size,
        "_source": True,
        "query": {
            "bool": {
                "filter": filters,
                "must": _text_clause(question),
            }
        },
    }


def _message_lexical(filters, question: str, size: int):
    return client.search(
        index=MESSAGE_INDEX,
        body=_message_text_query(question, filters, size),
    )["hits"]["hits"]


def _message_semantic(filters, question: str, size: int):
    vector = query_embedding(question)
    return client.search(
        index=MESSAGE_INDEX,
        body={
            "size": size,
            "_source": True,
            "query": {
                "bool": {
                    "filter": filters,
                    "must": {"knn": {"embedding": {"vector": vector, "k": size}}},
                }
            },
        },
    )["hits"]["hits"]


def _message_recent(filters, size: int):
    return client.search(
        index=MESSAGE_INDEX,
        body={
            "size": size,
            "_source": True,
            "query": {"bool": {"filter": filters}},
            "sort": [{"created_at": {"order": "desc"}}, {"message_id": {"order": "desc"}}],
        },
    )["hits"]["hits"]


def search_messages(payload: dict):
    question = str(payload.get("q") or "").strip()
    sort = str(payload.get("sort") or "relevance").strip().lower()
    if sort not in ("relevance", "recent"):
        raise ValueError("sort must be relevance or recent")
    if sort == "relevance" and len(question) < 2:
        raise ValueError("q must contain at least 2 characters for relevance search")
    try:
        limit = max(1, min(int(payload.get("limit", 20)), 100))
    except (TypeError, ValueError):
        raise ValueError("limit must be an integer")

    mode = str(payload.get("mode") or "hybrid").strip().lower()
    if mode not in ("hybrid", "lexical", "semantic"):
        raise ValueError("mode must be hybrid, lexical, or semantic")

    filters = _message_filter(payload)
    if sort == "recent" and not question:
        hits = _message_recent(filters, max(limit, 50))[:limit]
        ranked = [(0.0, hit.get("_source") or {}) for hit in hits]
    else:
        if len(question) < 2:
            raise ValueError("q must contain at least 2 characters")
        fetch_size = max(limit * 3, 50)
        lexical_hits = _message_lexical(filters, question, fetch_size) if mode in ("hybrid", "lexical") else []
        semantic_hits = _message_semantic(filters, question, fetch_size) if mode in ("hybrid", "semantic") else []

        lexical_scores = _normalize(lexical_hits)
        semantic_scores = _normalize(semantic_hits)
        hits_by_id = {hit.get("_id"): hit for hit in lexical_hits + semantic_hits}
        ranked = []
        for document_id, hit in hits_by_id.items():
            source = hit.get("_source") or {}
            score = 0.35 * lexical_scores.get(document_id, 0.0) + 0.65 * semantic_scores.get(document_id, 0.0)
            ranked.append((score, source))
        if sort == "recent":
            ranked.sort(key=lambda item: str(item[1].get("created_at") or ""), reverse=True)
        else:
            ranked.sort(key=lambda item: item[0], reverse=True)

    results = []
    for score, source in ranked[:limit]:
        results.append({
            "messageId": int(source.get("message_id")),
            "chatId": int(source.get("chat_id")) if source.get("chat_id") is not None else None,
            "projectId": int(source.get("project_id")) if source.get("project_id") is not None else None,
            "taskId": int(source.get("task_id")) if source.get("task_id") is not None else None,
            "authorUserId": int(source.get("author_user_id")) if source.get("author_user_id") is not None else None,
            "answerId": int(source.get("answer_id")) if source.get("answer_id") is not None else None,
            "kind": source.get("kind") or "message",
            "chatKind": source.get("chat_kind") or None,
            "channelType": source.get("channel_type") or None,
            "text": source.get("text") or "",
            "createdAt": source.get("created_at"),
            "updatedAt": source.get("updated_at"),
            "score": score,
        })
    return results


def _normalize(values):
    if not values:
        return {}
    scores = [float(value.get("_score") or 0.0) for value in values]
    low, high = min(scores), max(scores)
    if high == low:
        return {value["_id"]: 1.0 for value in values}
    return {
        value["_id"]: (float(value.get("_score") or 0.0) - low) / (high - low)
        for value in values
    }


def _merge(lexical_hits, semantic_hits, semantic_weight: float = 0.65):
    lexical_scores = _normalize(lexical_hits)
    semantic_scores = _normalize(semantic_hits)
    # semantic_hits overwrite lexical_hits for a chunk that scored on both —
    # but only the lexical hit carries a `highlight` (kNN has no matched term
    # to highlight), so keep it around rather than losing the excerpt.
    by_chunk = {}
    for hit in lexical_hits + semantic_hits:
        chunk_id = hit["_id"]
        existing = by_chunk.get(chunk_id)
        if existing and existing.get("highlight") and not hit.get("highlight"):
            hit = {**hit, "highlight": existing["highlight"]}
        by_chunk[chunk_id] = hit
    by_source = {}
    for chunk_id, hit in by_chunk.items():
        source = hit.get("_source") or {}
        source_id = int(source.get("source_id"))
        score = (
            (1.0 - semantic_weight) * lexical_scores.get(chunk_id, 0.0)
            + semantic_weight * semantic_scores.get(chunk_id, 0.0)
        )
        candidate = {"hit": hit, "score": score}
        current = by_source.get(source_id)
        if current is None or score > current["score"]:
            by_source[source_id] = candidate
    return sorted(by_source.values(), key=lambda item: item["score"], reverse=True)


def search_tasks(project_id: int, question: str, size: int = 20):
    # Direct matches must stay lexical. Semantic search is reserved for the
    # separate "similar tasks" endpoint; otherwise one UI search triggers two
    # embedding requests and the same tasks appear in both result groups.
    hits = _merge(
        _lexical(TASK_INDEX, project_id, question),
        [],
        semantic_weight=0.0,
    )[:size]
    results = []
    for item in hits:
        source = item["hit"].get("_source") or {}
        results.append({
            "id": str(source.get("task_id") or source.get("source_id")),
            "taskName": source.get("title") or "",
            "distance": 0,
            "column": source.get("column") or "",
            "label": source.get("label") or "",
            "score": item["score"],
            "snippet": _snippet_from_hit(item["hit"]),
        })
    return results


def search_tasks_by_projects(
    project_ids: list[int],
    question: str,
    size: int = 20,
    offset: int = 0,
):
    if not project_ids:
        return []
    safe_size = max(1, min(int(size), 50))
    safe_offset = max(0, int(offset))
    window = safe_offset + safe_size
    # Одна задача приходит несколькими чанками, поэтому берём запас и
    # схлопываем сами; страница режется уже по схлопнутому списку.
    hits = _lexical_tasks(project_ids, question, max(window * 3, 50))
    results = []
    seen = set()
    for item in hits:
        source = item.get("_source") or {}
        task_id = source.get("task_id") or source.get("source_id")
        if task_id is None or task_id in seen:
            continue
        seen.add(task_id)
        results.append({
            "id": str(task_id),
            "taskName": source.get("title") or "",
            "projectId": int(source.get("project_id")) if source.get("project_id") is not None else None,
            "distance": 0,
            "column": source.get("column") or "",
            "label": source.get("label") or "",
            "score": item.get("_score") or 0.0,
            "snippet": _snippet_from_hit(item),
        })
    return results[safe_offset:window]


def search_relevant_tasks(project_id: int, question: str, size: int = 5):
    hits = _semantic(TASK_INDEX, project_id, question, max(size * 5, 20))
    grouped = {}
    for hit in hits:
        source = hit.get("_source") or {}
        source_id = int(source.get("source_id"))
        if source_id not in grouped:
            grouped[source_id] = {
                "id": source.get("task_id") or source_id,
                "taskName": source.get("title") or "",
                "label": source.get("label") or "",
                "column": source.get("column") or "",
                "score": hit.get("_score") or 0.0,
                "snippet": _snippet_from_hit(hit),
            }
    return sorted(grouped.values(), key=lambda item: item["score"], reverse=True)[:size]


def search_relevant_tasks_by_projects(project_ids: list[int], question: str, size: int = 5):
    """Похожие задачи по всем доскам пользователя.

    Отличие от search_relevant_tasks — только набор проектов и projectId в
    выдаче: клиенту нужно знать, из какого проекта задача, чтобы нарисовать
    иконку проекта в строке результата.
    """
    if not project_ids:
        return []
    hits = _semantic(TASK_INDEX, project_ids, question, max(int(size) * 5, 20))
    grouped = {}
    for hit in hits:
        source = hit.get("_source") or {}
        source_id = int(source.get("source_id"))
        if source_id in grouped:
            continue
        project_id = source.get("project_id")
        grouped[source_id] = {
            "id": source.get("task_id") or source_id,
            "taskName": source.get("title") or "",
            "projectId": int(project_id) if project_id is not None else None,
            "label": source.get("label") or "",
            "column": source.get("column") or "",
            "score": hit.get("_score") or 0.0,
            "snippet": _snippet_from_hit(hit),
        }
    return sorted(grouped.values(), key=lambda item: item["score"], reverse=True)[: int(size)]


def _run_search(callback, project_id: int, search_text: str, key: str):
    try:
        return make_response(
            jsonify({key: callback(project_id, (search_text or "").strip())}),
            200,
        )
    except Exception as exc:
        log.exception("Knowledge search failed: endpoint=%s project_id=%s", key, project_id)
        return make_response(
            jsonify({"error": "knowledge_search_failed", "details": str(exc)}),
            503,
        )


@app.route("/find/<int:project_id>/<string:search_text>", methods=["GET", "POST"])
def find_tasks(project_id, search_text):
    return _run_search(search_tasks, project_id, search_text, "tasks")


@app.route("/find_messages", methods=["POST"])
def find_messages_route():
    payload = request.get_json(silent=True) or {}
    try:
        return make_response(jsonify({"messages": search_messages(payload)}), 200)
    except ValueError as exc:
        return make_response(jsonify({"error": "invalid_message_search", "details": str(exc)}), 400)
    except Exception as exc:
        log.exception("Message search failed")
        return make_response(jsonify({"error": "message_search_failed", "details": str(exc)}), 503)


@app.route("/find_tasks", methods=["POST"])
def find_tasks_by_projects_route():
    payload = request.get_json(silent=True) or {}
    project_ids = payload.get("project_ids")
    question = str(payload.get("q") or "").strip()
    try:
        offset = max(0, int(payload.get("offset", 0)))
        size = max(1, min(int(payload.get("limit", 20)), 50))
    except (TypeError, ValueError):
        offset, size = 0, 20
    if not isinstance(project_ids, list) or not question:
        return make_response(jsonify({"tasks": []}), 200)
    try:
        normalized_ids = sorted({int(project_id) for project_id in project_ids})
    except (TypeError, ValueError):
        return make_response(jsonify({"tasks": []}), 200)
    try:
        return make_response(
            jsonify({"tasks": search_tasks_by_projects(normalized_ids, question, size, offset)}),
            200,
        )
    except Exception as exc:
        log.exception("Global task search failed")
        return make_response(
            jsonify({"error": "task_search_failed", "details": str(exc)}),
            503,
        )


def _by_projects_payload():
    """Разбор тела мультипроектного запроса: {q, project_ids, offset, limit}."""
    payload = request.get_json(silent=True) or {}
    question = str(payload.get("q") or "").strip()
    project_ids = payload.get("project_ids")
    try:
        offset = max(0, int(payload.get("offset", 0)))
        size = max(1, min(int(payload.get("limit", 20)), 50))
    except (TypeError, ValueError):
        offset, size = 0, 20
    if not isinstance(project_ids, list) or not question:
        return None, question, offset, size
    try:
        normalized_ids = sorted({int(project_id) for project_id in project_ids})
    except (TypeError, ValueError):
        return None, question, offset, size
    return normalized_ids, question, offset, size


@app.route("/find_relevant", methods=["POST"])
def find_relevant_by_projects_route():
    project_ids, question, _offset, size = _by_projects_payload()
    if project_ids is None:
        return make_response(jsonify({"similarTasks": []}), 200)
    try:
        return make_response(
            jsonify({"similarTasks": search_relevant_tasks_by_projects(project_ids, question, size)}),
            200,
        )
    except Exception as exc:
        log.exception("Global similar task search failed")
        return make_response(
            jsonify({"error": "similar_search_failed", "details": str(exc)}),
            503,
        )


@app.route("/find_relevant/<int:project_id>/<string:search_text>", methods=["GET", "POST"])
def find_relevant_tasks_route(project_id, search_text):
    return _run_search(search_relevant_tasks, project_id, search_text, "similarTasks")


if __name__ == "__main__":
    app.run(
        debug=False,
        host=os.environ.get("KNOWLEDGE_SEARCH_HOST", "127.0.0.1"),
        port=int(os.environ.get("KNOWLEDGE_SEARCH_PORT", "5078")),
    )
