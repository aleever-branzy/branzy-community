"""Privacy-preserving request/SQL timings written as JSON to the service journal."""
import hashlib
import json
import logging
import math
import os
import sys
import time
import uuid

from flask import g, has_request_context, request
from sqlalchemy import event

logger = logging.getLogger("branzy.performance")
if not logger.handlers:
    handler = logging.StreamHandler(sys.stderr)
    handler.setFormatter(logging.Formatter("%(message)s"))
    logger.addHandler(handler)
    logger.setLevel(logging.INFO)
    logger.propagate = False


def emit(record):
    logger.info("BRANZY_PERF %s", json.dumps(record, separators=(",", ":"), allow_nan=False))


def enabled():
    return os.environ.get("PERFORMANCE_MONITOR_ENABLED", "1").lower() not in ("0", "false", "off")


def init_performance(app, engine):
    if not enabled():
        return

    @app.before_request
    def start_request():
        if request.path.startswith("/api/") and request.path != "/api/performance/page":
            g.perf = {"start": time.perf_counter(), "id": uuid.uuid4().hex,
                      "sql_count": 0, "sql_ms": 0.0, "slow_sql": []}

    @app.after_request
    def finish_request(response):
        perf = getattr(g, "perf", None)
        if perf is not None:
            elapsed = (time.perf_counter() - perf["start"]) * 1000
            emit({"type": "api", "route": request.url_rule.rule if request.url_rule else "unmatched",
                  "method": request.method, "status": response.status_code,
                  "duration_ms": round(elapsed, 2), "sql_count": perf["sql_count"],
                  "sql_ms": round(perf["sql_ms"], 2), "slow_sql": perf["slow_sql"],
                  "request_id": perf["id"]})
            response.headers["X-Request-ID"] = perf["id"]
        return response

    @event.listens_for(engine, "before_cursor_execute")
    def sql_start(conn, cursor, statement, parameters, context, executemany):
        if has_request_context() and getattr(g, "perf", None) is not None:
            context._branzy_perf_start = time.perf_counter()

    def record_sql(context):
        start = getattr(context, "_branzy_perf_start", None)
        if start is None or not has_request_context():
            return
        context._branzy_perf_start = None
        perf = getattr(g, "perf", None)
        if perf is None:
            return
        elapsed = (time.perf_counter() - start) * 1000
        perf["sql_count"] += 1
        perf["sql_ms"] += elapsed
        if elapsed >= 100 and len(perf["slow_sql"]) < 10:
            # Do not record SQL or bound values; the hash groups identical SQL shapes.
            statement = str(getattr(context, "statement", "") or "")
            perf["slow_sql"].append({"fingerprint": hashlib.sha256(statement.encode()).hexdigest()[:16],
                                     "duration_ms": round(elapsed, 2)})

    @event.listens_for(engine, "after_cursor_execute")
    def sql_finish(conn, cursor, statement, parameters, context, executemany):
        record_sql(context)

    @event.listens_for(engine, "handle_error")
    def sql_error(exception_context):
        if exception_context.execution_context is not None:
            record_sql(exception_context.execution_context)


def valid_page_measurement(data):
    if not isinstance(data, dict) or set(data) != {"page", "duration_ms"}:
        return False
    duration = data["duration_ms"]
    return (data["page"] in ("task", "board", "table", "gantt", "calendar")
            and isinstance(duration, (int, float)) and not isinstance(duration, bool)
            and math.isfinite(duration) and 0 <= duration <= 300000)
