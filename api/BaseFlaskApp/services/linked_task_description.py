"""Keep the linked-tasks block in the parent description when a link is made."""
import json
import re
from uuid import uuid4

MARKER = '<div data-type="linked_tasks"><p>Связанные задачи</p></div>'
MARKER_RE = re.compile(r'<div\b[^>]*\bdata-type\s*=\s*["\']linked_tasks["\']', re.I)


def add_linked_tasks_block(html, content_json):
    """Раньше добавляла блок «Связанные задачи» в описание. Подзадачи теперь отдельный раздел
    задачи, поэтому документ не меняется (старые блоки в уже сохранённых описаниях остаются)."""
    return html or "", content_json
    html = html or ""
    doc = None
    if content_json:
        try:
            candidate = json.loads(content_json)
            if isinstance(candidate, dict) and isinstance(candidate.get("blocks"), list):
                doc = candidate
        except (TypeError, ValueError):
            pass
    if doc is not None:
        if not any(isinstance(block, dict) and block.get("type") == "linked_tasks" for block in doc["blocks"]):
            doc["blocks"].append({"id": "b_" + str(uuid4()), "type": "linked_tasks"})
            content_json = json.dumps(doc, ensure_ascii=False, separators=(",", ":"))
    if not MARKER_RE.search(html):
        html += MARKER
    return html, content_json


def ensure_parent_linked_tasks_block(task_id, actor_user_id):
    return  # см. add_linked_tasks_block: описание больше не трогаем
    from db_config.config import TaskDbTable
    from services.task_documents import ensure_main_document

    # Serialize concurrent link additions for the same parent.
    TaskDbTable.query.filter_by(id=task_id).with_for_update().one()
    entry = ensure_main_document(task_id, actor_user_id)
    entry.description, entry.content_json = add_linked_tasks_block(entry.description, entry.content_json)
