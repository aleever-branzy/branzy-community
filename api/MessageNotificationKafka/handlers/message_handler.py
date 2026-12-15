import logging
import traceback
from datetime import datetime, timezone

from config import (
    MessagesDbTable,
    UserDbTable,
    TaskDbTable,
    ChatDbTable,
    ChatTaskLinkDbTable,
    UserChatLinkDbTable,
)
from db import Session
from receivers import get_chat_receivers
from counters import increment_messages_counters, emit_unread_counter_update
from senders.mail_sender import send_mail_async
from push_i18n import send_localized_push
from socket_emitter import socketio
from i18n_setup import t as translate
from utils import _safe_int, _to_plain_text, build_task_url, build_chat_url, extract_tagged_user_ids
from app_settings import APP_MODE
from chat_presence import get_open_chat_user_ids, get_user_socket_ids
from handlers.badge_sync_handler import load_unread_badges

log = logging.getLogger("notifier")


def _utc_iso(value):
    if value is None:
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    else:
        value = value.astimezone(timezone.utc)
    return value.isoformat().replace("+00:00", "Z")


def _resolve_context(session, event):
    message_id = _safe_int(event.get("message_id"))
    chat_id = _safe_int(event.get("chat_id"))
    task_id = _safe_int(event.get("task_id"))
    project_id = _safe_int(event.get("project_id"))
    chat_type = str(event.get("chat_kind") or event.get("chat_type") or "").strip() or None
    sender_name = str(event.get("user_name") or "").strip()
    sender_pic = str(event.get("user_pic") or "").strip()

    if message_id and (chat_id is None or task_id is None):
        row = (session.query(MessagesDbTable.chat_id, MessagesDbTable.task_id)
               .filter(MessagesDbTable.id == message_id).first())
        if row:
            chat_id = chat_id or _safe_int(row[0])
            task_id = task_id or _safe_int(row[1])

    if chat_id is not None:
        row = (session.query(ChatDbTable.project_id, ChatDbTable.chat_kind)
               .filter(ChatDbTable.id == chat_id).first())
        if row:
            project_id = project_id or _safe_int(row[0])
            chat_type = chat_type or str(row[1] or "").strip() or None
        if task_id is None:
            link_row = (
                session.query(ChatTaskLinkDbTable.task_id)
                .filter(
                    ChatTaskLinkDbTable.chat_id == chat_id,
                    ChatTaskLinkDbTable.link_type == "task_internal",
                )
                .first()
            )
            if link_row:
                task_id = _safe_int(link_row[0])
    elif task_id is not None:
        row = (
            session.query(ChatDbTable.id, ChatDbTable.project_id, ChatDbTable.chat_kind)
            .join(ChatTaskLinkDbTable, ChatTaskLinkDbTable.chat_id == ChatDbTable.id)
            .filter(
                ChatTaskLinkDbTable.task_id == task_id,
                ChatTaskLinkDbTable.link_type == "task_internal",
            )
            .first()
        )
        if row:
            chat_id = _safe_int(row[0])
            project_id = project_id or _safe_int(row[1])
            chat_type = chat_type or str(row[2] or "").strip() or None

    sender_id = _safe_int(event.get("user_id"))
    agent_name = str(event.get("agent_name") or "").strip()
    if event.get("agent_id") and agent_name:
        # Сообщение агента: для владельца токена оно входящее, поэтому отправителя
        # как пользователя не считаем (не исключаем из получателей), подпись агентская.
        return {
            "message_id": message_id,
            "chat_id": chat_id,
            "task_id": task_id,
            "project_id": project_id,
            "chat_type": chat_type or "task",
            "sender_id": None,
            "sender_name": agent_name,
            "sender_pic": "",
        }
    if sender_id:
        row = (session.query(UserDbTable.first_name, UserDbTable.user_pic)
               .filter(UserDbTable.id == sender_id).first())
        if row:
            if row[0]:
                sender_name = str(row[0]).strip()
            if row[1]:
                sender_pic = str(row[1]).strip()

    return {
        "message_id": message_id,
        "chat_id": chat_id,
        "task_id": task_id,
        "project_id": project_id,
        "chat_type": chat_type or "task",
        "sender_id": sender_id,
        "sender_name": sender_name,
        "sender_pic": sender_pic,
    }


def _sender_blocked_by_ids(session, sender_id):
    """Кто заблокировал отправителя — им его сообщения не доставляем."""
    if not sender_id:
        return set()
    raw = (
        session.query(UserDbTable.blocked_by_user_ids)
        .filter(UserDbTable.id == int(sender_id))
        .scalar()
    )
    return {int(i) for i in (raw or []) if str(i).lstrip("-").isdigit()}


def _get_chat_member_ids(chat_id, sender_id, session):
    """All active chat members excluding the sender (for counter updates)."""
    rows = (
        session.query(UserChatLinkDbTable.user_id)
        .filter(
            UserChatLinkDbTable.chat_id == chat_id,
            UserChatLinkDbTable.active == True,
            UserChatLinkDbTable.user_id != sender_id,
        )
        .all()
    )
    blocked_by = _sender_blocked_by_ids(session, sender_id)
    if blocked_by:
        rows = [row for row in rows if int(row[0]) not in blocked_by]
    return [row[0] for row in rows]


def _build_new_message_payload(session, event):
    try:
        chat_id = event.get("chat_id")
        chat_type = event.get("chat_type") or "task"
        message_id = event.get("message_id")
        task_id = event.get("task_id")
        project_id = event.get("project_id")

        if not message_id or not chat_id:
            return None

        msg = session.query(MessagesDbTable).filter(MessagesDbTable.id == int(message_id)).first()
        if not msg or getattr(msg, "deleted", False):
            return None

        ts = getattr(msg, "registration_datetime", None) or datetime.utcnow()

        def _sanitize_files_meta(meta):
            if not isinstance(meta, list):
                return []
            return [{k: v for k, v in x.items() if k not in ("filePath", "thumbPath")}
                    for x in meta if isinstance(x, dict)]

        payload = {
            "id": int(msg.id),
            "clientId": (
                getattr(msg, "frontend_message_id", None)
                or event.get("frontend_message_id")
                or ""
            ),
            "chatId": int(chat_id),
            "chatType": str(chat_type),
            "taskId": int(task_id) if task_id else None,
            "projectId": int(project_id) if project_id else None,
            "userId": int(getattr(msg, "user_id", 0) or 0),
            "userName": getattr(msg, "agent_name", None) or event.get("user_name") or "",
            "userPic": "" if getattr(msg, "agent_name", None) else (event.get("user_pic") or ""),
            "agentId": getattr(msg, "agent_id", None),
            "agentName": getattr(msg, "agent_name", None),
            "message": getattr(msg, "message", "") or "",
            "forwarded": bool(getattr(msg, "is_forwarded", False)),
            "filesMeta": _sanitize_files_meta(getattr(msg, "files_meta", None) or []),
            "createdAt": _utc_iso(ts),
            "delivered": True,
            "deleted": False,
            "emojies": getattr(msg, "emojies", "[]"),
            "wasChanged": False,
            # Повторная эмиссия new_message не должна сбрасывать у клиента статус перевода.
            "translations": getattr(msg, "translations", None),
        }

        answer_id = getattr(msg, "answer_id", None)
        if answer_id:
            parent = session.query(MessagesDbTable).filter(
                MessagesDbTable.id == int(answer_id)).first()
            if parent:
                puser = session.query(UserDbTable).filter(
                    UserDbTable.id == int(getattr(parent, "user_id", 0) or 0)).first()
                payload["answerId"] = int(answer_id)
                payload["answerParentUserId"] = getattr(parent, "user_id", None)
                payload["answerParentUserName"] = getattr(puser, "first_name", "") if puser else ""
                payload["answerParentMessage"] = getattr(parent, "message", None)

        return payload
    except Exception:
        return None


def handle_message_event(consumer):
    for message in consumer:
        session = None
        trace_id = "na"
        try:
            event = message.value or {}
            log.info("[KAFKA] messages received: chat_id=%s message_id=%s event_type=%s",
                     event.get("chat_id"), event.get("message_id"), event.get("event_type"))
            if APP_MODE != "production":
                print("[KAFKA] messages received:", event, flush=True)
            trace_id = "{}:{}".format(
                event.get("chat_id") or event.get("task_id") or "na",
                event.get("message_id") or "na",
            )

            event_type = event.get("event_type", "create")
            # Delete records are consumed by secondary projections (for
            # example OpenSearch), but they must never trigger a notification.
            if event_type == "delete":
                continue
            msg_text = event.get("message") or ""
            notify_on_success = bool(event.get("notify_on_success"))
            created_at = event.get("created_at")
            try:
                created_dt = datetime.fromisoformat(created_at) if created_at else datetime.now()
            except Exception:
                created_dt = datetime.now()

            session = Session()
            ctx = _resolve_context(session, event)
            message_id = ctx["message_id"]
            chat_id = ctx["chat_id"]
            chat_type = ctx["chat_type"]
            task_id = ctx["task_id"]
            project_id = ctx["project_id"]
            sender_id = ctx["sender_id"]
            sender_name = ctx["sender_name"]
            sender_pic = ctx["sender_pic"]

            event.update({
                "message_id": message_id,
                "chat_id": chat_id,
                "chat_type": chat_type,
                "task_id": task_id,
                "project_id": project_id,
                "user_id": sender_id,
                "user_name": sender_name,
                "user_pic": sender_pic,
            })

            if not message_id or not chat_id or not sender_name:
                log.error("Bad message event payload [%s], skip: %s", trace_id, event)
                continue

            # Socket emit for new messages (regardless of notification preferences)
            if event_type == "create":
                payload = _build_new_message_payload(session, event)
                if payload:
                    skip_sids = get_user_socket_ids(_sender_blocked_by_ids(session, sender_id))
                    if skip_sids:
                        socketio.emit(
                            "new_message", payload,
                            room="chat_{}".format(chat_id), skip_sid=skip_sids,
                        )
                    else:
                        socketio.emit("new_message", payload, room="chat_{}".format(chat_id))

            # Edits without explicit retry-success flag skip mail/push/counters
            if event_type == "edit" and not notify_on_success:
                continue

            tagged_user_ids = extract_tagged_user_ids(msg_text)

            member_ids = _get_chat_member_ids(chat_id, sender_id, session)
            open_chat_user_ids = get_open_chat_user_ids(chat_id)
            member_ids = [
                uid for uid in member_ids if uid not in open_chat_user_ids
            ]
            mail_targets, app_push_targets = get_chat_receivers(
                chat_id=chat_id,
                sender_id=sender_id,
                session=session,
                tagged_user_ids=tagged_user_ids,
                excluded_user_ids=open_chat_user_ids,
            )

            if not member_ids:
                continue

            task_name = ""
            if task_id:
                task = session.query(TaskDbTable.name).filter(TaskDbTable.id == task_id).first()
                task_name = task[0] if task else ""
            is_direct = str(chat_type) == "direct"

            chat_title = None
            if str(chat_type) != "direct":
                chat_row = session.query(ChatDbTable.title).filter(ChatDbTable.id == chat_id).first()
                # The "Chat" fallback is deliberately NOT applied here — it is
                # localized per recipient in _mail_data() / _push_payload().
                chat_title = (chat_row[0] if chat_row else None) or task_name or None

            message_url = (build_task_url(project_id, task_id)
                           if task_id and project_id else build_chat_url(chat_id))

            # Сообщения хранятся с HTML-разметкой редактора; для писем и
            # пушей нужен обычный текст.
            plain_message = _to_plain_text(msg_text)

            if str(chat_type) == "direct":
                template_key = "send_message_private"
            elif str(chat_type) == "group":
                template_key = "send_message_group"
            else:
                template_key = "send_message_task"

            is_task_link = bool(task_id and project_id)

            def _mail_data(locale, _chat_title_fallback=chat_title):
                # chat_title's own "Чат" fallback (set above, before we know
                # each recipient's language) is only reached for group chats
                # without a title and without a linked task — re-resolve it
                # per locale here instead of baking one language into it.
                localized_chat_title = _chat_title_fallback
                if not localized_chat_title:
                    localized_chat_title = task_name or translate("common.chat_fallback", locale)
                return {
                    "message": plain_message or msg_text,
                    "sender_name": sender_name,
                    "task_name": task_name or (
                        translate("common.direct_messages", locale) if is_direct else ""
                    ),
                    "chat_title": localized_chat_title or "",
                    "link_label": translate(
                        "common.task_link_label" if is_task_link else "common.chat_link_label",
                        locale,
                    ),
                    "message_url": message_url,
                }

            send_mail_async(mail_targets, template_key, _mail_data)

            def _push_texts(locale):
                title = sender_name or translate("push.new_message", locale)
                body = plain_message or translate(
                    "push.new_message_body", locale, sender_name=sender_name
                )
                return title, body

            def _push_payload(locale):
                _, push_body = _push_texts(locale)
                payload = {
                    "payloadVersion": 1,
                    "type": "new_message",
                    "targetType": "chat",
                    "targetId": chat_id,
                    "chatId": chat_id,
                    "chatType": chat_type,
                    "projectId": project_id,
                    "taskId": task_id,
                    "messageId": message_id,
                    "taskName": task_name or (
                        translate("common.direct_messages", locale) if is_direct else ""
                    ),
                    "userId": sender_id,
                    "userName": sender_name,
                    "userPic": sender_pic,
                    "message": push_body,
                    # Клиент кладёт пуш в свой офлайн-кеш и рисует из него ленту до
                    # ответа сети. Без серверного времени он подставлял время
                    # получения на устройстве, и при задержке пуша сообщение
                    # вставало в ленте не на своё место.
                    "createdAt": _utc_iso(created_dt),
                }
                payload["chatTitle"] = (
                    sender_name
                    if str(chat_type) == "direct"
                    else (chat_title or translate("common.chat_fallback", locale))
                )
                return payload

            send_localized_push(
                session,
                app_push_targets,
                _push_texts,
                _push_payload,
                badge_by_user=load_unread_badges(session, app_push_targets.keys()),
            )

            # Unread counters for `create` are owned by Flask (BaseFlaskApp.add_message_api).
            # Only update them here for edit-with-notify (retry success) path.
            if event_type == "create":
                continue

            increment_messages_counters(
                project_id=project_id,
                chat_id=chat_id,
                receiver_ids=member_ids,
                last_message_id=message_id,
                last_message_datetime=created_dt,
                session=session,
                sender_id=sender_id,
            )
            for uid in member_ids:
                emit_unread_counter_update(
                    user_id=uid,
                    project_id=project_id,
                    session=session,
                    action="increment",
                    chat_id=chat_id,
                    task_id=task_id,
                    chat_type=chat_type,
                    message_id=message_id,
                    message=msg_text,
                    author=sender_name,
                    created_at=_utc_iso(created_dt),
                )

        except Exception as e:
            log.error("Error in message handler [%s]: %s\n%s", trace_id, e, traceback.format_exc())
        finally:
            if session:
                try:
                    session.close()
                except Exception:
                    pass
