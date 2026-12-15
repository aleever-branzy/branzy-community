import logging
import traceback
from html import escape

from config import UserDbTable
from db import Session
from i18n_setup import resolve_locale, t
from senders.mail_sender import send_mail
from utils import _safe_int

log = logging.getLogger("notifier")


def _commit(consumer):
    try:
        consumer.commit()
    except Exception:
        log.exception("Failed to commit task deadline mail offset")


def _task_row(project_id, task_id, task_name, accent):
    return (
        '<a href="https://branzy.app/web_app/project/{pid}/board/task/{tid}" '
        'style="display:block;border-left:3px solid {accent};padding:10px 14px;margin:0 0 6px;'
        "border-radius:8px;background:#f7f7fb;text-decoration:none;color:#1f2430;font-size:14px;"
        'line-height:1.4;font-weight:500;">'
        "{name}</a>"
    ).format(pid=project_id, tid=task_id, accent=accent, name=escape(task_name))


def _render_reminder_mail(mail_title, expired, projects, locale):
    accent, accent_bg, kicker = (
        ("#dc2626", "#fee2e2", t("task_deadline.mail.kicker_overdue", locale))
        if expired
        else ("#4f46e5", "#eef2ff", t("task_deadline.mail.kicker_soon", locale))
    )
    projects_html = ""
    for project in projects:
        rows = "".join(
            _task_row(project.get("project_id"), task.get("id"), task.get("name") or "", accent)
            for task in project.get("tasks") or []
        )
        if not rows:
            continue
        projects_html += (
            '<div style="font-size:12px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;'
            'color:#8b8fa3;margin:20px 0 8px;">{project_name}</div>{rows}'
        ).format(project_name=escape(project.get("project_name") or ""), rows=rows)

    return """
    <meta charset="utf-8">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f2f3f7;padding:32px 16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
      <tr><td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;">
          <tr><td style="padding:32px 32px 4px;">
            <div style="font-size:18px;font-weight:800;color:#4f46e5;letter-spacing:-.02em;">Branzy</div>
          </td></tr>
          <tr><td style="padding:16px 32px 0;">
            <span style="display:inline-block;padding:4px 10px;border-radius:999px;background:{accent_bg};color:{accent};font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.03em;">{kicker}</span>
          </td></tr>
          <tr><td style="padding:10px 32px 20px;">
            <div style="font-size:18px;font-weight:700;color:#111827;">{mail_title}</div>
          </td></tr>
          <tr><td style="padding:0 32px 24px;">
            {projects_html}
          </td></tr>
          <tr><td style="padding:20px 32px;border-top:1px solid #eee;">
            <div style="font-size:12px;color:#9aa0ac;">{footer}</div>
          </td></tr>
        </table>
      </td></tr>
    </table>
    """.format(
        accent=accent, accent_bg=accent_bg, kicker=kicker,
        mail_title=escape(mail_title), projects_html=projects_html,
        footer=escape(t("task_deadline.mail.footer", locale)),
    )


def handle_task_deadline_mail_reminders(consumer):
    """One aggregated reminder email per user per trigger (tomorrow/today/overdue)."""
    for message in consumer:
        session = None
        try:
            event = message.value or {}
            user_id = _safe_int(event.get("user_id"))
            trigger = str(event.get("trigger") or "").strip()
            projects = event.get("projects") or []

            if not user_id or not projects:
                log.error("Bad task deadline mail event, skip: %s", event)
                _commit(consumer)
                continue

            session = Session()
            row = (
                session.query(UserDbTable.email, UserDbTable.language)
                .filter(UserDbTable.id == user_id)
                .first()
            )
            email = row[0] if row else None
            locale = resolve_locale(row[1] if row else None)
            if not email:
                _commit(consumer)
                continue

            # Заголовок собираем по триггеру на языке получателя; mail_title из
            # события — только для старых сообщений без trigger.
            if trigger in ("tomorrow", "today", "expired"):
                mail_title = t(f"task_deadline.mail.{trigger}_title", locale)
            else:
                mail_title = str(event.get("mail_title") or "").strip() or t(
                    "task_deadline.mail.default_title", locale
                )
            html_body = _render_reminder_mail(
                mail_title, bool(event.get("expired")), projects, locale
            )
            send_mail([email], mail_title, html_body)
            _commit(consumer)
        except Exception as exc:
            if session:
                session.rollback()
            log.error("Error in task deadline mail handler: %s\n%s", exc, traceback.format_exc())
        finally:
            if session:
                session.close()
