# Knowledge chunk search

The implementation uses separate indices:

- `branzy_task_chunks_v1`
- `branzy_messages_v1`

All use `intfloat/multilingual-e5-large` vectors with dimension `1024`.
## First deployment

Start the embedding service, OpenSearch, Kafka, the indexer and the search API:

```bash
python3 knowledge_updater.py   # threads: task chunks, messages, meeting results
python3 knowledge_query.py
```

`knowledge_updater.py` is multi-threaded: one thread (with its own Kafka
consumer and consumer group) per domain, so a slow domain, for example
embedding a long meeting transcript, never delays the others. If any thread
stops, the process exits with an error and systemd restarts it.

All scripts use the same OpenSearch client configuration
(`opensearch_client.py`): `localhost:9200`, HTTPS, disabled certificate
verification, and `OPENSEARCH_ADMIN_PASSWORD` from the environment.

Create mappings. Each domain has its own self-sufficient script; to restore
every index after a move run `create_all_indices.py`. Existing indices are never
recreated or cleared:

```bash
cd branzy_api/OpensearchService
python3 create_all_indices.py
# or one domain:
python3 create_task_indices.py      # branzy_task_chunks_v1
python3 create_chat_indices.py      # branzy_messages_v1
```

People search is implemented directly in PostgreSQL through the authenticated
application API endpoint `GET /api/search_people?q=...`.

Backfill existing data:

```bash
python3 backfill_knowledge_indices.py
python3 backfill_message_index.py
```

The application talks to the new search API at `http://localhost:5078`.
Override it with `KNOWLEDGE_SEARCH_SERVICE_URL` if needed.

Message indexing uses the existing `messages` Kafka topic and an independent
consumer group (`opensearch-message-indexer-v1`). The producer keeps the
existing notification payload and adds `kind`; `event_type` is `create`,
`edit`, or `delete`. `message_updater.py` (a thread of `knowledge_updater.py`) writes one document per message to
`branzy_messages_v1`, generating the 1024-dimensional embedding through the
existing SentenceTransformer service.

Message search is exposed by `POST /find_messages`. Its body accepts `q`,
`mode` (`hybrid`, `lexical`, or `semantic`), `limit`, `chat_ids`,
`project_ids`, `author_user_ids`, `kinds`, `chat_kinds`, `channel_types`,
`since`, and `until`. The authenticated application API is responsible for
resolving the caller's allowed `chat_ids` before forwarding the request.
The authenticated proxy also accepts `with_user`/`with_user_id`: it reuses the
existing PostgreSQL people search and narrows the request to chats shared by
the current user and that person. With `sort=recent`, `q` may be omitted to
return the latest messages from those chats.
