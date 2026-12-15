"""Notify moderators through the regular External API after moderation actions."""

import html
import json
import logging
import os
import re
from urllib.parse import urlsplit

import requests


log = logging.getLogger(__name__)
SNAPSHOT_PREVIEW_LENGTH = 12000


def _paragraph(label, value):
    return f"<p><strong>{html.escape(label)}:</strong> {html.escape(str(value))}</p>"


def _notification_payload(report):
    snapshot = report.snapshot or {}
    preview = json.dumps(snapshot.get("content", {}), ensure_ascii=False, indent=2)
    if len(preview) > SNAPSHOT_PREVIEW_LENGTH:
        preview = preview[:SNAPSHOT_PREVIEW_LENGTH] + "\n… Полный снимок сохранён в базе жалоб."
    message = "".join([
        f"<p><strong>Новая жалоба №{int(report.id)}</strong></p>",
        _paragraph("Время UTC", snapshot.get("capturedAt") or report.created_at),
        _paragraph("Отправитель, ID", report.reporter_user_id),
        _paragraph("Объект", f"{report.target_type} #{report.target_id}"),
        _paragraph("Причина", report.reason_code),
        _paragraph("Комментарий", report.reason_text or "—"),
        "<p><strong>Снимок контента:</strong></p>",
        "<p>" + html.escape(preview).replace("\n", "<br>") + "</p>",
    ])
    return {
        "externalChatId": "content-reports",
        "clientSource": "external_api",
        "clientSourceId": "branzy-content-reports",
        "displayName": "Жалобы на контент",
        "externalMessageId": f"content-report:{int(report.id)}",
        "text": message,
    }


def _send_notification(payload, reference):
    """Best effort: delivery failure never changes or rolls back the saved report.

    No queue or automatic retry. A repeated delivery uses the same external
    message id and the ordinary API's deduplication. Response bodies and HTTP
    exception details are deliberately not logged (they may contain secrets).
    """
    token = (os.environ.get("CONTENT_REPORT_NOTIFICATION_API_KEY") or "").strip()
    if not token:
        return False

    try:
        stream_id = int(os.environ.get("CONTENT_REPORT_NOTIFICATION_STREAM_ID") or "0")
        origin = (os.environ.get("CONTENT_REPORT_NOTIFICATION_API_URL") or "").strip().rstrip("/")
        parsed = urlsplit(origin)
        if stream_id <= 0 or parsed.scheme not in {"http", "https"} or not parsed.netloc:
            log.error("Content report notification configuration is incomplete")
            return False
        if parsed.username or parsed.password or parsed.query or parsed.fragment:
            log.error("Content report notification API URL is invalid")
            return False

        response = requests.post(
            f"{origin}/api/streams/{stream_id}/messages",
            headers={"X-Inbound-Key": token},
            json=payload,
            timeout=(2, 5),
            allow_redirects=False,
        )
        if response.status_code != 200:
            log.warning("Moderation %s notification failed: HTTP %s", reference, response.status_code)
            return False
        result = response.json()
        if not isinstance(result, dict) or result.get("status") != "ok":
            log.warning("Moderation %s notification returned an invalid acknowledgement", reference)
            return False
        return True
    except Exception:
        # Notification is secondary to accepting a user's report. In particular,
        # don't expose request headers through an exception traceback.
        log.warning("Moderation %s notification could not be delivered", reference)
        return False


def notify_content_report(report):
    try:
        return _send_notification(_notification_payload(report), f"report:{report.id}")
    except Exception:
        log.warning("Content report %s notification could not be prepared", report.id)
        return False


DIALOG_LIMIT = 10
DIALOG_MERGE_GAP_SECONDS = 5 * 60
DIALOG_TEXT_LIMIT = 200
_MONTHS_RU = ("янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек")


def _plain_text(value):
    text = re.sub(r"<br\s*/?>|</p>|</div>|</li>", " ", value or "", flags=re.I)
    text = html.unescape(re.sub(r"<[^>]+>", "", text))
    text = " ".join(text.split())
    if len(text) > DIALOG_TEXT_LIMIT:
        text = text[:DIALOG_TEXT_LIMIT].rstrip() + "…"
    return text


def _reply_text(entry):
    """Реплика одной строкой: текст, вложения иконками, карточка в скобках."""
    if entry.get("kind") not in (None, "", "message"):
        return f"[карточка: {entry.get('cardType') or entry['kind']}]"
    parts = []
    text = _plain_text(entry.get("message"))
    for file in entry.get("filesMeta") or []:
        parts.append("🖼" if isinstance(file, dict) and file.get("kind") == "sticker" else "📎")
    if text:
        parts.append(text)
    return " ".join(parts)


def format_dialog(entries, blocked_id=None):
    """Плоский текст диалога для модератора.

    entries — хронологический список dict: authorKey, authorName, chatId, at
    (datetime), message, kind, cardType, filesMeta. Подряд идущие реплики одного
    автора в одном чате (пауза до 5 минут) склеиваются через « | ».
    Возвращает список строк (без HTML).
    """
    groups = []
    for entry in entries:
        text = _reply_text(entry)
        if not text:
            continue
        last = groups[-1] if groups else None
        if (
            last
            and last["authorKey"] == entry["authorKey"]
            and last["chatId"] == entry["chatId"]
            and (entry["at"] - last["lastAt"]).total_seconds() <= DIALOG_MERGE_GAP_SECONDS
        ):
            last["texts"].append(text)
            last["lastAt"] = entry["at"]
        else:
            groups.append({
                "authorKey": entry["authorKey"],
                "authorName": entry["authorName"],
                "chatId": entry["chatId"],
                "at": entry["at"],
                "lastAt": entry["at"],
                "texts": [text],
            })

    lines = []
    prev = None
    for group in groups:
        if prev is not None and prev["chatId"] != group["chatId"]:
            lines.append("")
        if prev is None or prev["at"].date() != group["at"].date():
            if lines and lines[-1] != "":
                lines.append("")
            at = group["at"]
            lines.append(f"{at.day} {_MONTHS_RU[at.month - 1]}")
        mark = "🚫 " if blocked_id is not None and group["authorKey"] == f"u{int(blocked_id)}" else ""
        lines.append(
            f"{group['at']:%H:%M}  {mark}{group['authorName']}: " + " | ".join(group["texts"])
        )
        prev = group
    return lines


def _dialog_entries(blocker_id, blocked_id):
    """Последние DIALOG_LIMIT реплик всех участников в чатах, общих для пары.

    Если общих чатов нет — последние реплики самого заблокированного.
    """
    from db_config.config import MessagesDbTable, UserChatLinkDbTable, db
    from services.user_name import compose_display_name

    def chat_ids(user_id):
        return db.session.query(UserChatLinkDbTable.chat_id).filter(
            UserChatLinkDbTable.user_id == int(user_id)
        )

    query = MessagesDbTable.query.filter(MessagesDbTable.deleted.is_(False))
    shared = query.filter(
        MessagesDbTable.chat_id.in_(chat_ids(blocker_id)),
        MessagesDbTable.chat_id.in_(chat_ids(blocked_id)),
    )
    messages = shared.order_by(MessagesDbTable.id.desc()).limit(DIALOG_LIMIT).all()
    if not messages:
        messages = (
            query.filter(MessagesDbTable.user_id == int(blocked_id))
            .order_by(MessagesDbTable.id.desc())
            .limit(DIALOG_LIMIT)
            .all()
        )

    entries = []
    for message in reversed(messages):
        author, client = message.author, message.client
        if author is not None:
            key = f"u{int(author.id)}"
            name = compose_display_name(
                author.first_name, author.second_name, fallback=author.email or ""
            )
        elif client is not None:
            key, name = f"c{int(client.id)}", client.name or "Клиент"
        else:
            key, name = "?", "—"
        entries.append({
            "authorKey": key,
            "authorName": name,
            "chatId": int(message.chat_id),
            "at": message.registration_datetime,
            "message": message.message,
            "kind": getattr(message, "kind", "message"),
            "cardType": getattr(message, "card_type", None),
            "filesMeta": getattr(message, "files_meta", None) or [],
        })
    return [entry for entry in entries if entry["at"] is not None]


def notify_user_block(blocker_id, blocked_id, blocked_at):
    """Notify moderators about a user-level block (App Store 1.2).

    Sent after commit; the payload carries the last replies of the dialogue
    (all participants) so the moderator can act within 24 hours. Failures never
    undo the block.
    """
    if not (os.environ.get("CONTENT_REPORT_NOTIFICATION_API_KEY") or "").strip():
        return False
    try:
        from db_config.config import UserDbTable
        from services.user_name import compose_display_name

        def name_of(user_id):
            user = UserDbTable.query.get(int(user_id))
            if user is None:
                return f"#{int(user_id)}"
            return compose_display_name(
                user.first_name, user.second_name, fallback=user.email or ""
            )

        dialog = format_dialog(_dialog_entries(blocker_id, blocked_id), blocked_id)
        timestamp = blocked_at.isoformat(timespec="microseconds") + "Z"
        paragraphs = [
            "<p><strong>Пользователь заблокирован</strong></p>",
            _paragraph("Время UTC", timestamp),
            "<p>"
            + html.escape(
                f"🚫 {name_of(blocked_id)} (#{int(blocked_id)}), "
                f"заблокировал {name_of(blocker_id)} (#{int(blocker_id)})"
            )
            + "</p>",
            "<p>Причина не указана. Требуется проверка модератором.</p>",
            "<p><strong>Последние реплики диалога:</strong></p>",
            "<p>" + html.escape("\n".join(dialog) or "—").replace("\n", "<br>") + "</p>",
        ]
        payload = {
            "externalChatId": "content-reports",
            "clientSource": "external_api",
            "clientSourceId": "branzy-content-reports",
            "displayName": "Жалобы на контент",
            "externalMessageId": f"user-block:{int(blocker_id)}:{int(blocked_id)}:{timestamp}",
            "text": "".join(paragraphs),
        }
        return _send_notification(payload, f"user-block:{blocker_id}:{blocked_id}")
    except Exception:
        log.warning("User %s block notification could not be prepared", blocked_id)
        return False
