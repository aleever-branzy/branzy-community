from functools import wraps
from flask import request, jsonify, make_response, g, current_app
from sqlalchemy.exc import SQLAlchemyError
from db_config.config import db
from .logger import log
import time
import uuid
from services.openai_tracked_client import OpenAIUnavailableError
import sys
import traceback
from pprint import pformat
from typing import Optional, Dict, Any

def api_safe_route(fn):
    @wraps(fn)
    def wrapper(*fn_args, **fn_kwargs):
        start_ts = time.time()

        # request_id — удобно для трассировки
        request_id = request.headers.get("X-Request-Id") or str(uuid.uuid4())
        g.request_id = request_id  # если захочешь пользоваться дальше по коду

        def _build_extra():
            # url_rule может быть None, если запрос не матчится
            url_rule = str(request.url_rule) if request.url_rule else None

            return {
                "request_id": request_id,
                "method": request.method,
                "path": request.path,
                "endpoint": request.endpoint,   # имя view function/роута
                "url_rule": url_rule,           # шаблон роута
                "full_path": request.full_path, # /api/...?...  (может иметь trailing '?')
                "remote_addr": request.remote_addr,
                "duration_ms": int((time.time() - start_ts) * 1000),
                "request_args": dict(request.args),
                "request_json": request.get_json(silent=True),
            }

        def _debug_mode_enabled() -> bool:
            try:
                return bool(current_app.config.get("DEBUG_MODE", False))
            except Exception:
                return False

        def _debug_print(message: str, extra: Optional[Dict[str, Any]] = None) -> None:
            print(message, file=sys.stderr)
            if extra:
                print(pformat(extra, width=140), file=sys.stderr)

        try:
            resp = fn(*fn_args, **fn_kwargs)

            # check_user_access_to_project (support_functions.py) stashes the
            # structured paywall reason on g instead of forcing all 40+ call
            # sites to check it themselves — whatever generic 403/400 the
            # route returned on that block gets rewritten into a proper 402
            # here, once, for all of them.
            paywall_error = getattr(g, "paywall_error", None)
            if paywall_error:
                return make_response(jsonify(paywall_error), 402)

            return resp

        except SQLAlchemyError:
            db.session.rollback()
            extra = _build_extra()
            if _debug_mode_enabled():
                _debug_print(f"DB error in {request.method} {request.path}", extra=extra)
                traceback.print_exc()
            else:
                log.exception(
                    "DB error in %s %s",
                    request.method,
                    request.path,
                    extra=extra,
                )
            return make_response(
                jsonify({
                    "error": "server_error",
                    "message": "Database error",
                    "requestId": request_id,
                }),
                500,
            )

        except OpenAIUnavailableError:
            db.session.rollback()
            extra = _build_extra()
            if _debug_mode_enabled():
                _debug_print(
                    f"OpenAI unavailable in {request.method} {request.path}",
                    extra=extra,
                )
                traceback.print_exc()
            else:
                log.warning(
                    "OpenAI unavailable in %s %s",
                    request.method,
                    request.path,
                    extra=extra,
                )
            return make_response(
                jsonify({
                    "error": "service_unavailable",
                    "message": "OPENAI_API_KEY is not configured",
                    "requestId": request_id,
                }),
                503,
            )

        except Exception:
            db.session.rollback()
            extra = _build_extra()
            if _debug_mode_enabled():
                _debug_print(f"Unhandled error in {request.method} {request.path}", extra=extra)
                traceback.print_exc()
            else:
                log.exception(
                    "Unhandled error in %s %s",
                    request.method,
                    request.path,
                    extra=extra,
                )
            return make_response(
                jsonify({
                    "error": "server_error",
                    "message": "Unexpected error",
                    "requestId": request_id,
                }),
                500,
            )

    return wrapper
