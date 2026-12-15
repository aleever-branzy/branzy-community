import json
import logging
import os
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime

import httpx
import jwt

from app_settings import (
    APNS_AUTH_KEY_PATH,
    APNS_BUNDLE_ID,
    APNS_HOST,
    APNS_SANDBOX_HOST,
    APNS_KEY_ID,
    APNS_TEAM_ID,
    APP_MODE,
    EXECUTOR_MAX_WORKERS,
    PUSH_PROVIDER,
)
from config import TokensDbTable
from db import Session

log = logging.getLogger("notifier")

try:
    import firebase_admin
    from firebase_admin import credentials, messaging
except Exception:
    firebase_admin = None
    credentials = None
    messaging = None

_firebase_app = None
_firebase_app_lock = threading.Lock()
_firebase_init_attempted = False
_apns_jwt = None
_apns_jwt_issued_at = 0
_apns_jwt_lock = threading.Lock()
_executor = ThreadPoolExecutor(max_workers=EXECUTOR_MAX_WORKERS)

# These errors mean that FCM will not accept the registration token again.
# Keep transient provider/configuration failures active so a later retry can
# deliver the notification.
_PERMANENT_FCM_TOKEN_ERRORS = {
    "not_found",
    "not-found",
    "not_registered",
    "not-registered",
    "registration_token_not_registered",
    "registration-token-not-registered",
    "invalid_registration_token",
    "invalid-registration-token",
    "unregistered",
}


def _ensure_executor():
    global _executor
    if getattr(_executor, "_shutdown", False):
        _executor = ThreadPoolExecutor(max_workers=EXECUTOR_MAX_WORKERS)
    return _executor


def _init_firebase():
    global _firebase_app, _firebase_init_attempted
    if _firebase_app is not None:
        return _firebase_app
    if _firebase_init_attempted:
        return None
    if firebase_admin is None:
        _firebase_init_attempted = True
        log.warning("firebase_admin not installed — Android FCM push disabled")
        return None

    with _firebase_app_lock:
        if _firebase_app is not None:
            return _firebase_app
        if _firebase_init_attempted:
            return None
        _firebase_init_attempted = True

        cred_json = (os.environ.get("FIREBASE_CREDENTIALS_JSON") or "").strip()
        cred_path = (os.environ.get("FIREBASE_CREDENTIALS_PATH") or "").strip()
        fallback = os.path.join(
            os.path.dirname(os.path.abspath(__file__)),
            "..",
            "secrets",
            "firebase-adminsdk.json",
        )
        try:
            cred = None
            if cred_json:
                cred = credentials.Certificate(json.loads(cred_json))
            elif cred_path and os.path.exists(cred_path):
                cred = credentials.Certificate(cred_path)
            elif os.path.exists(fallback):
                cred = credentials.Certificate(fallback)
            else:
                log.warning("Firebase credentials not found — Android FCM push disabled")
                return None
            _firebase_app = firebase_admin.initialize_app(cred)
            log.info("Firebase app initialized")
            return _firebase_app
        except Exception as error:
            log.error("Firebase init failed: %s", error)
            return None


def _get_apns_authorization_token():
    """Create and cache an APNs provider JWT for up to 45 minutes."""
    global _apns_jwt, _apns_jwt_issued_at

    now = int(time.time())
    if _apns_jwt and now - _apns_jwt_issued_at < 45 * 60:
        return _apns_jwt

    with _apns_jwt_lock:
        now = int(time.time())
        if _apns_jwt and now - _apns_jwt_issued_at < 45 * 60:
            return _apns_jwt

        missing = [
            name
            for name, value in (
                ("APNS_AUTH_KEY_PATH", APNS_AUTH_KEY_PATH),
                ("APNS_KEY_ID", APNS_KEY_ID),
                ("APNS_TEAM_ID", APNS_TEAM_ID),
            )
            if not value
        ]
        if missing:
            raise RuntimeError("APNs configuration is missing: " + ", ".join(missing))
        if not os.path.isfile(APNS_AUTH_KEY_PATH):
            raise RuntimeError("APNs key file not found: " + APNS_AUTH_KEY_PATH)

        with open(APNS_AUTH_KEY_PATH, "r", encoding="utf-8") as key_file:
            private_key = key_file.read()

        _apns_jwt = jwt.encode(
            {"iss": APNS_TEAM_ID, "iat": now},
            private_key,
            algorithm="ES256",
            headers={"kid": APNS_KEY_ID},
        )
        _apns_jwt_issued_at = now
        return _apns_jwt


def _deactivate_tokens(user_id, token_values):
    """Mark tokens as inactive after a provider reports they are unusable."""
    values = [str(value).strip() for value in (token_values or []) if str(value).strip()]
    if not values:
        return
    session = None
    try:
        session = Session()
        rows = session.query(TokensDbTable).filter(
            TokensDbTable.user_id == user_id,
            TokensDbTable.token_type == "app",
            TokensDbTable.is_active == True,
            TokensDbTable.token_value.in_(values),
        ).all()
        for row in rows:
            row.is_active = False
            row.revoked_at = datetime.utcnow()
        session.commit()
    except Exception as error:
        if session:
            session.rollback()
        log.error("Failed to deactivate app tokens for user %s: %s", user_id, error)
    finally:
        if session:
            session.close()


def _is_permanently_invalid_fcm_token(error_code):
    """Return whether FCM reported a token that cannot be used again."""
    normalized = str(error_code or "").strip().lower().replace("/", "_")
    normalized = normalized.replace(" ", "_")
    return normalized in _PERMANENT_FCM_TOKEN_ERRORS or any(
        normalized.endswith("_" + marker)
        for marker in _PERMANENT_FCM_TOKEN_ERRORS
    )


def _send_fcm_batch(tokens, title, body, data_payload):
    if not tokens:
        return {"success": 0, "failure": 0, "invalid_tokens": []}

    if APP_MODE != "production":
        log.info("APP PUSH DEBUG | provider=fcm tokens=%d title=%s", len(tokens), title)
        return {"success": len(tokens), "failure": 0, "invalid_tokens": []}

    if PUSH_PROVIDER != "fcm":
        log.warning("Unsupported PUSH_PROVIDER='%s' — Android FCM push skipped", PUSH_PROVIDER)
        return {"success": 0, "failure": len(tokens), "invalid_tokens": []}

    if messaging is None or _init_firebase() is None:
        return {"success": 0, "failure": len(tokens), "invalid_tokens": []}

    payload_data = {
        str(key): str(value)
        for key, value in (data_payload or {}).items()
        if value is not None
    }
    # Сообщение уходит DATA-ONLY, без блока notification. Это не косметика:
    # для "notification"-сообщений Firebase при свёрнутом или убитом
    # приложении отдаёт пуш системному трею и JS не запускает вовсе — то есть
    # фоновая задача (expo-task-manager), которая дотягивает настоящие
    # сообщения в локальную базу, не срабатывала никогда.
    #
    # Уведомление при этом не пропадает: expo-notifications читает
    # data["title"]/data["message"] и показывает его само, когда приложение не
    # на переднем плане (ExpoHandlingDelegate.handleNotification ->
    # shouldPresent). На переднем плане оно его НЕ показывает — там баннер
    # рисует само приложение из фоновой задачи.
    #
    # Заголовок и текст проставляем здесь, а не полагаемся на вызывающего:
    # без непустого title/message shouldPresent вернёт false и уведомления не
    # будет вообще — а payload'ы у разных типов пушей свои.
    payload_data["title"] = str(title or "Branzy")
    payload_data["message"] = str(body or "")
    # Канал с высокой важностью, который заводит само приложение
    # (setNotificationChannelAsync('messages')). Без него expo уходит в свой
    # fallback-канал.
    payload_data.setdefault("channelId", "messages")
    try:
        # apns здесь не нужен: iOS-токены роутятся в _send_apns_batch
        # напрямую (см. _target_parts), через FCM они не ходят.
        multicast = messaging.MulticastMessage(
            tokens=tokens,
            data=payload_data,
            android=messaging.AndroidConfig(priority="high"),
        )
        response = messaging.send_each_for_multicast(multicast)

        invalid_tokens = []
        for index, item_response in enumerate(response.responses):
            if item_response.success:
                continue
            error_code = str(getattr(item_response.exception, "code", "") or "").lower()
            log.error(
                "FCM push failed: token=%s status=%s",
                tokens[index][:16],
                error_code or "unknown",
            )
            if _is_permanently_invalid_fcm_token(error_code):
                invalid_tokens.append(tokens[index])

        return {
            "success": int(response.success_count or 0),
            "failure": int(response.failure_count or 0),
            "invalid_tokens": invalid_tokens,
        }
    except Exception as error:
        log.error("FCM batch send failed: %s", error)
        return {"success": 0, "failure": len(tokens), "invalid_tokens": []}


def _send_apns_batch(tokens, title, body, data_payload, badge=None, silent=False, subtitle=None):
    if not tokens:
        return {"success": 0, "failure": 0, "invalid_tokens": []}

    if APP_MODE != "production":
        log.info("APP PUSH DEBUG | provider=apns tokens=%d title=%s", len(tokens), title)
        return {"success": len(tokens), "failure": 0, "invalid_tokens": []}

    try:
        authorization = _get_apns_authorization_token()
    except Exception as error:
        log.error("APNs configuration failed: %s", error)
        return {"success": 0, "failure": len(tokens), "invalid_tokens": []}

    push_type = (data_payload or {}).get("type")
    deadline_types = ("task_deadline_tomorrow", "task_deadline_today", "task_notify")
    aps = {"content-available": 1}
    if not silent:
        alert = {"title": title or "Branzy", "body": body or ""}
        if subtitle and push_type in deadline_types:
            # No Notification Service Extension involved for these types —
            # the subtitle and thread grouping below are both native APNs
            # alert fields, so the whole visual is built server-side.
            alert["subtitle"] = subtitle
        aps.update({
            "alert": alert,
            "sound": "default",
            # Будит приложение в фоне, чтобы оно успело дотянуть настоящие
            # сообщения в локальную базу (фоновая задача expo-task-manager).
            # Работает в паре с UIBackgroundModes:["remote-notification"] в
            # app.json — без неё iOS просто игнорирует этот флаг.
            #
            # Тип пуша остаётся alert (в payload есть alert), приоритет 10:
            # background-тип и приоритет 5 — это для БЕЗЗВУЧНЫХ пушей, а нам
            # нужно и показать уведомление, и получить время на работу.
            # Сколько именно раз система нас разбудит, решает она сама.
        })
    category_id = (data_payload or {}).get("categoryId")
    if category_id and not silent:
        # Кнопки действий под уведомлением (см. категории в приложении).
        aps["category"] = str(category_id)
    payload = {
        "aps": aps,
        # expo-notifications on iOS maps the remote notification's
        # top-level `body` field to NotificationContent.data. Without this
        # envelope APNs still displays the alert, but the tap response has no
        # navigation payload and the app falls back to its home screen.
        "body": data_payload or {},
    }
    # `badge` is the authoritative total of unread chat messages for this
    # account.  APNs applies it to the app icon even while Branzy is not
    # running; omit it for notification kinds which do not describe messages.
    if badge is not None:
        try:
            payload["aps"]["badge"] = max(0, int(badge))
        except (TypeError, ValueError):
            log.warning("Ignoring invalid APNs badge value: %r", badge)
    if not silent and push_type == "new_message":
        payload["aps"]["mutable-content"] = 1
        payload["aps"]["thread-id"] = "account:{}:chat:{}".format(
            data_payload.get("recipientId", ""), data_payload.get("chatId", ""),
        )
    elif not silent and push_type in deadline_types:
        payload["aps"]["thread-id"] = "account:{}:deadlines".format(
            data_payload.get("recipientId", ""),
        )
    payload.update({str(key): value for key, value in (data_payload or {}).items()})
    headers = {
        "authorization": "bearer " + authorization,
        "apns-topic": APNS_BUNDLE_ID,
        "apns-push-type": "background" if silent else "alert",
        "apns-priority": "5" if silent else "10",
        "content-type": "application/json",
    }
    invalid_reasons = {"BadDeviceToken", "DeviceTokenNotForTopic", "Unregistered"}
    success = 0
    failure = 0
    invalid_tokens = []

    try:
        with httpx.Client(http2=True, timeout=10.0) as client:
            for token in tokens:
                try:
                    accepted = False
                    last_status = None
                    last_reason = "unknown"

                    for host_index, host in enumerate(
                        dict.fromkeys((APNS_HOST, APNS_SANDBOX_HOST))
                    ):
                        response = client.post(
                            host + "/3/device/" + token,
                            headers=headers,
                            json=payload,
                        )
                        if response.status_code == 200:
                            success += 1
                            accepted = True
                            environment = "sandbox" if host_index else "production"
                            log.info(
                                "APNs push accepted: token=%s environment=%s",
                                token[:16],
                                environment,
                            )
                            break

                        try:
                            reason = str(response.json().get("reason") or "unknown")
                        except Exception:
                            reason = response.text[:200] or "unknown"
                        last_status = response.status_code
                        last_reason = reason

                        # A development build gets an APNs sandbox token, while
                        # production builds get a production token. APNs returns
                        # BadDeviceToken when the environments are mixed, so
                        # retry only that case against the sandbox endpoint.
                        if (
                            host_index == 0
                            and reason == "BadDeviceToken"
                            and APNS_SANDBOX_HOST != APNS_HOST
                        ):
                            continue
                        break

                    if not accepted and last_status is not None:
                        failure += 1
                        log.error(
                            "APNs push failed: token=%s status=%s reason=%s",
                            token[:16],
                            last_status,
                            last_reason,
                        )
                        if last_reason in invalid_reasons:
                            invalid_tokens.append(token)
                except Exception as error:
                    failure += 1
                    log.error("APNs request failed: token=%s error=%s", token[:16], error)
    except Exception as error:
        log.error("APNs client failed: %s", error)
        failure += len(tokens) - success

    return {
        "success": success,
        "failure": failure,
        "invalid_tokens": invalid_tokens,
    }


def _target_parts(raw_target):
    if isinstance(raw_target, dict):
        token = str(raw_target.get("token") or "").strip()
        platform = str(raw_target.get("platform") or "unknown").strip().lower()
        provider = str(raw_target.get("provider") or "unknown").strip().lower()
    else:
        token = str(raw_target or "").strip()
        platform = "unknown"
        provider = "unknown"

    if platform == "ios" or provider == "apns":
        return "apns", token
    return "fcm", token


def send_app_push(
    push_targets,
    title,
    body,
    data_payload,
    async_mode=True,
    badge_by_user=None,
    apns_silent=False,
    subtitle=None,
):
    """Send Android targets through FCM and iOS targets directly through APNs."""
    if not push_targets:
        return {"success": 0, "failure": 0, "invalid_tokens": []}

    def _worker():
        total_success = 0
        total_failure = 0
        invalid_by_user = []

        for user_id, raw_targets in push_targets.items():
            fcm_tokens = []
            apns_tokens = []
            for raw_target in raw_targets or []:
                provider, token = _target_parts(raw_target)
                if not token:
                    continue
                target_list = apns_tokens if provider == "apns" else fcm_tokens
                if token not in target_list:
                    target_list.append(token)

            # The native inbox must route delayed pushes to the intended account.
            recipient_payload = dict(data_payload or {}, recipientId=user_id)
            badge = (badge_by_user or {}).get(user_id)
            fcm_result = _send_fcm_batch(fcm_tokens, title, body, recipient_payload)
            apns_result = _send_apns_batch(
                apns_tokens,
                title,
                body,
                recipient_payload,
                badge=badge,
                silent=apns_silent,
                subtitle=subtitle,
            )
            for result in (fcm_result, apns_result):
                total_success += result["success"]
                total_failure += result["failure"]
                invalid_by_user.extend(
                    (user_id, token) for token in result["invalid_tokens"]
                )

            log.info(
                "APP PUSH | user=%s fcm=%d apns=%d success=%d failure=%d",
                user_id,
                len(fcm_tokens),
                len(apns_tokens),
                fcm_result["success"] + apns_result["success"],
                fcm_result["failure"] + apns_result["failure"],
            )

        for user_id, token in invalid_by_user:
            _deactivate_tokens(user_id, [token])

        return {
            "success": total_success,
            "failure": total_failure,
            "invalid_tokens": [token for _, token in invalid_by_user],
        }

    if async_mode:
        try:
            return _ensure_executor().submit(_worker)
        except RuntimeError:
            pass
    try:
        return _worker()
    except Exception as error:
        log.error("Inline app push failed: %s", error)
        return {"success": 0, "failure": 1, "invalid_tokens": []}
