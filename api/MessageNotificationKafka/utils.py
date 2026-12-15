import json
import logging
import warnings
from bs4 import BeautifulSoup, MarkupResemblesLocatorWarning
from app_settings import BRANZY_WEB_BASE_URL

warnings.filterwarnings("ignore", category=MarkupResemblesLocatorWarning)

log = logging.getLogger("notifier")


def json_deserializer(data):
    try:
        return json.loads(data.decode("utf-8"))
    except Exception:
        log.error("Error decoding Kafka message: %s", data)
        return None


def _safe_int(value):
    try:
        if value is None or value == "":
            return None
        return int(value)
    except Exception:
        return None


def _to_plain_text(value):
    if not value:
        return ""
    try:
        return BeautifulSoup(value, "html.parser").get_text(" ", strip=True)
    except Exception:
        return str(value)


def build_task_url(project_id, task_id):
    return "{}/web_app/tasks?task={}&project={}".format(
        BRANZY_WEB_BASE_URL, task_id, project_id
    )


def build_chat_url(chat_id):
    return "{}/web_app/messages/chat/{}".format(BRANZY_WEB_BASE_URL, chat_id)


def extract_tagged_user_ids(message_html):
    if not message_html:
        return []
    soup = BeautifulSoup(message_html, "html.parser")
    ids = []
    for tag in soup.find_all("a", attrs={"data-userid": True}):
        try:
            ids.append(int(tag.get("data-userid")))
        except Exception:
            pass
    return list(set(ids))
