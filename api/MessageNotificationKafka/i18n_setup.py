"""
python-i18n bootstrap for mail templates.

Locale files live in locales/<code>.yml (rails-style: content rooted under
the locale code). DEFAULT_LOCALE is "ru" — before this feature, every mail
was hardcoded in Russian, so unset/unknown UserDbTable.language must resolve
to exactly the old copy, not silently fall back to English.

Scope: mail subject/body, push titles/bodies and the short change_action
counter text, in every interface language. The task change log is rendered
separately by BaseFlaskApp from change_key/change_params.
"""
import os
import i18n

SUPPORTED_LOCALES = ("en", "ru", "hi", "bn", "fr", "de", "es", "pt", "it", "nl", "sv")
DEFAULT_LOCALE = "ru"

_LOCALES_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "locales")

i18n.load_path.append(_LOCALES_DIR)
i18n.set("filename_format", "{locale}.{format}")
i18n.set("file_format", "yml")
i18n.set("fallback", DEFAULT_LOCALE)
i18n.set("skip_locale_root_data", False)
i18n.set("error_on_missing_translation", False)
i18n.set("enable_memoization", True)


def resolve_locale(language):
    """Normalizes anything that might sit in UserDbTable.language / a Kafka
    event's "language" field to a locale python-i18n knows about."""
    value = str(language or "").strip().lower()
    return value if value in SUPPORTED_LOCALES else DEFAULT_LOCALE


def render_mail(template_key, locale, data):
    """Returns (subject, body) for a MESSAGING_OPTIONS-style key, rendered in
    the given locale (falls back to DEFAULT_LOCALE for anything unknown)."""
    resolved = resolve_locale(locale)
    data = data or {}
    subject = i18n.t(f"{template_key}.mail.title", locale=resolved, **data)
    body = i18n.t(f"{template_key}.mail.body", locale=resolved, **data)
    return subject, body


def t(key, locale, **kwargs):
    """Small helper for standalone strings used inside mail bodies (e.g. the
    "Личные сообщения" / "Чат" fallbacks) that aren't full mail templates."""
    return i18n.t(key, locale=resolve_locale(locale), **kwargs)


def plural_category(locale, n):
    """Plural form name for n: ru has one/few/many, hi/bn/fr treat 0 and 1 as
    "one", everything else is one/other."""
    n = abs(int(n))
    locale = resolve_locale(locale)
    if locale == "ru":
        mod10, mod100 = n % 10, n % 100
        if mod10 == 1 and mod100 != 11:
            return "one"
        if 2 <= mod10 <= 4 and not 12 <= mod100 <= 14:
            return "few"
        return "many"
    if locale in ("hi", "bn", "fr"):
        return "one" if n in (0, 1) else "other"
    return "one" if n == 1 else "other"


def tp(key, locale, n, **kwargs):
    """Pluralized string: looks up <key>_<category> (one/few/many/other) and
    interpolates %{n}. Missing categories fall back to "other", then "many".
    (Not <key>.one: python-i18n treats such nested keys as its own plurals.)"""
    category = plural_category(locale, n)
    kwargs["n"] = n
    for name in (category, "other", "many", "one"):
        value = i18n.t(f"{key}_{name}", locale=resolve_locale(locale), **kwargs)
        if value and value != f"{key}_{name}":
            return value
    return ""
