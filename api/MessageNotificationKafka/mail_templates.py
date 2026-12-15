"""
HTML layouts for mails that need more than a couple of lines.

The copy lives in locales/<code>.yml (see i18n_setup.py); this module only owns
the markup. Table-based layout with inline styles on purpose: Gmail/Outlook
strip <style> blocks and ignore flex/grid.
"""
from html import escape

from app_settings import BRANZY_WEB_BASE_URL
from i18n_setup import resolve_locale, t

SUPPORT_EMAIL = "info@branzy.app"

# Same icon as the landing header (38px, radius 10px). Mail clients block
# relative URLs, so it is always the absolute public address.
_LOGO_URL = f"{BRANZY_WEB_BASE_URL}/static_files/welcome_letter/branzy_logo.png"

_BRAND = "#2563EB"
_BRAND_LIGHT = "#EFF6FF"
_TEXT = "#111827"
_MUTED = "#6B7280"
_BORDER = "#E5E7EB"
_FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif"

# (emoji, i18n key prefix) — order is the order in the mail.
_FEATURES = (
    ("💬", "feature_chat"),
    ("✅", "feature_tasks"),
    ("📅", "feature_meetings"),
)


def _tr(locale, key, **kwargs):
    """Translated string, HTML-escaped (interpolated user data included)."""
    return escape(t(f"welcome_new_user.mail.{key}", locale, **kwargs))


def _feature_row(locale, emoji, prefix):
    return (
        '<tr>'
        f'<td width="44" valign="top" style="padding:0 0 16px 0;font-size:24px;line-height:28px">{emoji}</td>'
        '<td valign="top" style="padding:0 0 16px 0">'
        f'<div style="font-size:15px;font-weight:600;color:{_TEXT};line-height:22px">'
        f'{_tr(locale, prefix + "_title")}</div>'
        f'<div style="font-size:14px;color:{_MUTED};line-height:20px">'
        f'{_tr(locale, prefix + "_text")}</div>'
        '</td></tr>'
    )


def render_welcome_mail(locale, email, first_name=None, source="signup"):
    """Returns (subject, html) of the "Welcome to Branzy!" mail.

    source: "signup" (the user registered themselves: password / Google /
    Apple) or "scim" (an IdP provisioned the account — "thanks for signing up"
    would be wrong there).
    """
    locale = resolve_locale(locale)
    name = str(first_name or "").strip()
    subject = t("welcome_new_user.mail.title", locale)

    greeting = _tr(locale, "greeting", name=name) if name else _tr(locale, "greeting_anonymous")
    intro = _tr(locale, "intro_scim" if source == "scim" else "intro_signup")
    features = "".join(_feature_row(locale, emoji, prefix) for emoji, prefix in _FEATURES)
    cta_url = escape(f"{BRANZY_WEB_BASE_URL}/web_app/", quote=True)

    body = f"""<!DOCTYPE html>
<html lang="{locale}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{escape(subject)}</title></head>
<body style="margin:0;padding:0;background:#F3F4F6;font-family:{_FONT}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">{_tr(locale, "preheader")}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F3F4F6">
<tr><td align="center" style="padding:24px 12px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border-radius:16px;border:1px solid {_BORDER}">
    <tr><td style="padding:28px 32px 0 32px">
      <table role="presentation" cellpadding="0" cellspacing="0"><tr>
        <td valign="middle"><img src="{_LOGO_URL}" width="38" height="38" alt="Branzy" style="display:block;border:0;border-radius:10px"></td>
        <td valign="middle" style="padding-left:11px;font-size:21px;font-weight:800;letter-spacing:-0.02em;color:{_TEXT}">Branzy</td>
      </tr></table>
    </td></tr>
    <tr><td style="padding:20px 32px 0 32px">
      <h1 style="margin:0 0 12px 0;font-size:24px;line-height:30px;color:{_TEXT}">{escape(subject)}</h1>
      <p style="margin:0 0 8px 0;font-size:16px;line-height:24px;color:{_TEXT}">{greeting}</p>
      <p style="margin:0;font-size:16px;line-height:24px;color:{_TEXT}">{intro}</p>
    </td></tr>
    <tr><td style="padding:24px 32px 0 32px">
      <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background:{_BRAND_LIGHT};border-radius:12px">
        <tr><td style="padding:20px 20px 4px 20px">
          <div style="font-size:13px;font-weight:600;text-transform:uppercase;letter-spacing:0.6px;color:{_BRAND};padding-bottom:14px">{_tr(locale, "features_title")}</div>
          <table role="presentation" cellpadding="0" cellspacing="0" width="100%">{features}</table>
        </td></tr>
      </table>
    </td></tr>
    <tr><td align="center" style="padding:28px 32px 4px 32px">
      <a href="{cta_url}" style="display:inline-block;background:{_BRAND};color:#FFFFFF;text-decoration:none;font-size:16px;font-weight:600;line-height:20px;padding:14px 32px;border-radius:10px">{_tr(locale, "cta")}</a>
    </td></tr>
    <tr><td style="padding:24px 32px 0 32px">
      <p style="margin:0 0 4px 0;font-size:14px;line-height:20px;color:{_MUTED}">{_tr(locale, "help", support_email=SUPPORT_EMAIL)}</p>
      <p style="margin:12px 0 0 0;font-size:14px;line-height:20px;color:{_TEXT}">{_tr(locale, "signature")}</p>
    </td></tr>
    <tr><td style="padding:24px 32px 28px 32px">
      <div style="border-top:1px solid {_BORDER};padding-top:16px;font-size:12px;line-height:18px;color:{_MUTED}">{_tr(locale, "footer", email=email)}</div>
    </td></tr>
  </table>
</td></tr>
</table>
</body>
</html>"""
    return subject, body


def _results_tr(locale, key, **kwargs):
    return escape(t(f"meeting_results.mail.{key}", locale, **kwargs))


def _results_block(heading, inner):
    return (
        '<tr><td style="padding:16px 32px 0 32px">'
        f'<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background:{_BRAND_LIGHT};border-radius:12px">'
        '<tr><td style="padding:16px 20px">'
        f'<div style="font-size:13px;font-weight:600;text-transform:uppercase;letter-spacing:0.6px;color:{_BRAND};padding-bottom:8px">{heading}</div>'
        f'{inner}'
        '</td></tr></table></td></tr>'
    )


def _results_list(items):
    rows = "".join(f'<li style="margin:0 0 6px 0">{item}</li>' for item in items)
    return (
        f'<ul style="margin:0;padding:0 0 0 20px;font-size:15px;line-height:22px;color:{_TEXT}">{rows}</ul>'
    )


def render_meeting_results_mail(locale, title, summary, decisions, facts, tasks):
    """Returns (subject, html) of the "Meeting summary" mail.

    title: the record title as it stands after transcription (may be empty).
    decisions / facts: lists of plain strings. tasks: [{"title", "assignees": [names],
    "due": "YYYY-MM-DD" | None}]. Empty sections are left out.
    """
    locale = resolve_locale(locale)
    shown_title = (title or "").strip() or t("meeting_results.mail.untitled", locale)
    subject = t("meeting_results.mail.subject", locale, title=shown_title)

    blocks = []
    if summary:
        text_html = escape(summary).replace("\n", "<br>")
        blocks.append(_results_block(
            _results_tr(locale, "summary"),
            f'<div style="font-size:15px;line-height:22px;color:{_TEXT}">{text_html}</div>',
        ))
    if facts:
        blocks.append(_results_block(
            _results_tr(locale, "facts"), _results_list(escape(f) for f in facts)
        ))
    if decisions:
        blocks.append(_results_block(
            _results_tr(locale, "decisions"), _results_list(escape(d) for d in decisions)
        ))
    if tasks:
        lines = []
        for task in tasks:
            line = escape(task["title"])
            extra = [escape(name) for name in task.get("assignees") or []]
            if task.get("due"):
                extra.append(escape(t("meeting_results.mail.due", locale, date=task["due"])))
            if extra:
                line += f' <span style="color:{_MUTED}">— {", ".join(extra)}</span>'
            lines.append(line)
        blocks.append(_results_block(_results_tr(locale, "tasks"), _results_list(lines)))

    cta_url = escape(f"{BRANZY_WEB_BASE_URL}/web_app/", quote=True)
    body = f"""<!DOCTYPE html>
<html lang="{locale}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{escape(subject)}</title></head>
<body style="margin:0;padding:0;background:#F3F4F6;font-family:{_FONT}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F3F4F6">
<tr><td align="center" style="padding:24px 12px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border-radius:16px;border:1px solid {_BORDER}">
    <tr><td style="padding:28px 32px 0 32px">
      <table role="presentation" cellpadding="0" cellspacing="0"><tr>
        <td valign="middle"><img src="{_LOGO_URL}" width="38" height="38" alt="Branzy" style="display:block;border:0;border-radius:10px"></td>
        <td valign="middle" style="padding-left:11px;font-size:21px;font-weight:800;letter-spacing:-0.02em;color:{_TEXT}">Branzy</td>
      </tr></table>
    </td></tr>
    <tr><td style="padding:20px 32px 0 32px">
      <h1 style="margin:0;font-size:22px;line-height:28px;color:{_TEXT}">{escape(subject)}</h1>
    </td></tr>
    {"".join(blocks)}
    <tr><td align="center" style="padding:28px 32px 4px 32px">
      <a href="{cta_url}" style="display:inline-block;background:{_BRAND};color:#FFFFFF;text-decoration:none;font-size:16px;font-weight:600;line-height:20px;padding:14px 32px;border-radius:10px">{_results_tr(locale, "cta")}</a>
    </td></tr>
    <tr><td style="padding:24px 32px 28px 32px">
      <div style="border-top:1px solid {_BORDER};padding-top:16px;font-size:12px;line-height:18px;color:{_MUTED}">{_results_tr(locale, "footer")}</div>
    </td></tr>
  </table>
</td></tr>
</table>
</body>
</html>"""
    return subject, body
