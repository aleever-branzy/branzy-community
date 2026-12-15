"""Разбор файла импорта задач (CSV, CSV-экспорты Asana и Jira) в промежуточную модель.

Здесь нет БД и Flask: байты файла + настройки → список ImportRow и список
предупреждений. Создание задач — ImporterKafka/jobs.py.
"""

import csv
import hashlib
import html
import io
import re
from dataclasses import dataclass, field
from datetime import date, datetime

MAX_FILE_BYTES = 5 * 1024 * 1024
MAX_ROWS = 3000
MAX_SECTIONS = 40
MAX_TASK_NAME = 200
MAX_LABEL_NAME = 200
MAX_COLUMN_NAME = 200

DELIMITERS = (",", ";", "\t", "|")

FIELDS = (
    "name", "id", "section", "assignee", "assigneeEmail", "collaborators",
    "startDate", "dueDate", "completedAt", "tags", "description", "parent", "priority",
)

# Имена столбцов в нижнем регистре. Первыми идут заголовки CSV-экспорта Asana.
HEADER_ALIASES = {
    "name": ("name", "task name", "title", "summary", "task", "название", "задача", "имя задачи"),
    "id": ("task id", "id", "gid", "issue id", "issue key", "key"),
    "section": ("section/column", "section", "column", "status", "list", "секция", "колонка", "статус"),
    "assignee": ("assignee", "owner", "responsible", "исполнитель", "ответственный"),
    "assigneeEmail": ("assignee email", "email", "почта исполнителя"),
    "collaborators": ("collaborators", "followers", "members", "участники"),
    "startDate": ("start date", "start on", "дата начала", "начало"),
    "dueDate": ("due date", "due on", "due", "deadline", "срок", "дедлайн", "дата окончания"),
    "completedAt": ("completed at", "resolved", "дата завершения", "завершено"),
    "tags": ("tags", "labels", "теги", "метки"),
    "description": ("notes", "description", "описание", "комментарий"),
    "parent": ("parent task", "parent", "parent id", "parent key", "родительская задача", "главная задача"),
    "priority": ("priority", "приоритет"),
}

# Служебные столбцы Asana, которые не переносим даже в «прочие поля».
IGNORED_EXTRA_HEADERS = (
    "created at", "last modified", "projects",
    "blocked by (dependencies)", "blocking (dependencies)",
)

DATE_FORMATS = {
    "ymd": ("%Y-%m-%d", "%Y/%m/%d", "%Y.%m.%d"),
    "dmy": (
        "%d.%m.%Y", "%d/%m/%Y", "%d-%m-%Y", "%d.%m.%y", "%d/%m/%y",
        "%d/%b/%y", "%d/%b/%Y",  # Jira: 07/Dec/26
    ),
    "mdy": ("%m/%d/%Y", "%m-%d-%Y", "%m/%d/%y"),
}

PRIORITIES = {
    "low": 1, "lowest": 1, "низкий": 1,
    "medium": 2, "normal": 2, "средний": 2,
    "high": 3, "высокий": 3,
    "critical": 4, "highest": 4, "urgent": 4, "blocker": 4, "критический": 4, "срочный": 4,
}


class ImportFileError(Exception):
    def __init__(self, code, message):
        super().__init__(message)
        self.code = code
        self.message = message


@dataclass
class ImportRow:
    line: int
    name: str
    source_id: str
    external_id: str = ""
    aliases: tuple = ()         # другие id той же задачи (в Jira — номер и ключ)
    section: str = ""
    assignee: str = ""          # ключ человека (email или имя в нижнем регистре)
    collaborators: list = field(default_factory=list)
    start_date: date = None
    due_date: date = None
    completed: bool = False
    tags: list = field(default_factory=list)
    description: str = ""
    parent_ref: str = ""
    priority: int = 1
    extra: list = field(default_factory=list)  # [(столбец, значение)]
    parent: "ImportRow" = None


@dataclass
class ParsedImport:
    source: str
    delimiter: str
    headers: list
    mapping: dict
    date_format: str
    rows: list
    sections: list
    people: dict    # ключ → {"name", "email", "count"}
    warnings: list  # [{"code", "line", "value"}]


def key_of(value):
    return " ".join(str(value or "").split()).casefold()


def _decode(data):
    for encoding in ("utf-8-sig", "utf-16"):
        if encoding == "utf-16" and not data.startswith((b"\xff\xfe", b"\xfe\xff")):
            continue
        try:
            return data.decode(encoding)
        except UnicodeDecodeError:
            continue
    # Excel в русской Windows сохраняет CSV в cp1251.
    return data.decode("cp1251", errors="replace")


def _detect_delimiter(text):
    header = text.split("\n", 1)[0]
    counts = {d: len(next(csv.reader([header], delimiter=d), [])) for d in DELIMITERS}
    best = max(DELIMITERS, key=lambda d: counts[d])
    return best if counts[best] > 1 else ","


def _guess_mapping(headers):
    by_key = {}
    for header in headers:
        by_key.setdefault(key_of(header), header)
    mapping = {}
    used = set()
    for name in FIELDS:
        for alias in HEADER_ALIASES[name]:
            header = by_key.get(alias)
            if header is not None and header not in used:
                mapping[name] = header
                used.add(header)
                break
    return mapping


def _clean_mapping(mapping, headers):
    result = {}
    for name, header in (mapping or {}).items():
        if name in FIELDS and header in headers:
            result[name] = header
    return result


def _parse_date(value, formats):
    raw = str(value or "").strip()
    if not raw:
        return None
    # «2026-12-01T10:00:00Z», «01.12.2026 10:00» → только дата.
    raw = re.split(r"[T ]", raw, maxsplit=1)[0]
    for pattern in formats:
        try:
            parsed = datetime.strptime(raw, pattern).date()
        except ValueError:
            continue
        if 1900 <= parsed.year <= 2200:
            return parsed
    return None


def _detect_date_format(values):
    """Формат, под который подходит больше всего значений; при равенстве — ymd, dmy, mdy."""
    sample = [v for v in values if str(v or "").strip()][:500]
    if not sample:
        return "ymd"
    scores = {
        name: sum(1 for v in sample if _parse_date(v, patterns))
        for name, patterns in DATE_FORMATS.items()
    }
    return max(("ymd", "dmy", "mdy"), key=lambda name: scores[name])


def _split_list(value):
    result, seen = [], set()
    for part in re.split(r"[,;]", str(value or "")):
        item = " ".join(part.split())
        if item and item.casefold() not in seen:
            seen.add(item.casefold())
            result.append(item)
    return result


def _register_person(people, name, email):
    name = " ".join(str(name or "").split())
    email = str(email or "").strip().lower()
    if not email and "@" in name:
        email, name = name.lower(), ""
    key = email or key_of(name)
    if not key:
        return ""
    person = people.setdefault(key, {"name": name, "email": email, "count": 0})
    person["name"] = person["name"] or name
    person["count"] += 1
    return key


def parse_csv(data, *, mapping=None, delimiter=None, date_format=None):
    if not data:
        raise ImportFileError("empty_file", "The file is empty")
    if len(data) > MAX_FILE_BYTES:
        raise ImportFileError("file_too_large", "The file is larger than 5 MB")
    text = _decode(data).replace("\r\n", "\n").replace("\r", "\n")
    if "\x00" in text:
        raise ImportFileError("not_csv", "This is not a CSV file")
    delimiter = delimiter if delimiter in DELIMITERS else _detect_delimiter(text)

    csv.field_size_limit(MAX_FILE_BYTES)
    try:
        table = list(csv.reader(io.StringIO(text), delimiter=delimiter))
    except csv.Error:
        raise ImportFileError("not_csv", "Could not read the CSV file")
    if not table:
        raise ImportFileError("empty_file", "The file is empty")

    headers = [str(h).strip() for h in table[0]]
    records = [
        (line, cells) for line, cells in enumerate(table[1:], start=2)
        if any(str(c).strip() for c in cells)
    ]
    if not records:
        raise ImportFileError("no_rows", "The file has no rows")
    if len(records) > MAX_ROWS:
        raise ImportFileError("too_many_rows", f"The file has more than {MAX_ROWS} rows")

    mapping = _clean_mapping(mapping, headers) if mapping is not None else _guess_mapping(headers)
    lowered = {key_of(h) for h in headers}
    if {"task id", "section/column", "assignee email"} <= lowered:
        source = "asana"
    elif {"summary", "issue key", "issue id"} <= lowered:
        source = "jira"
    else:
        source = "csv"

    def values_of(cells):
        result = {}
        for index, header in enumerate(headers):
            cell = cells[index].strip() if index < len(cells) else ""
            # Jira повторяет столбец на каждое значение (Labels, Labels, …).
            result[header] = ", ".join(filter(None, (result.get(header), cell)))
        return result

    rows_values = [(line, values_of(cells)) for line, cells in records]

    def value(values, name):
        header = mapping.get(name)
        return values.get(header, "") if header else ""

    if not isinstance(date_format, str) or date_format not in DATE_FORMATS:
        date_format = _detect_date_format(
            [value(v, f) for _, v in rows_values for f in ("startDate", "dueDate")]
        )
    mapped_headers = set(mapping.values())
    extra_headers = [
        h for h in dict.fromkeys(headers)
        if h and h not in mapped_headers and key_of(h) not in IGNORED_EXTRA_HEADERS
        and not (source == "jira" and key_of(h) in (*HEADER_ALIASES["parent"], "issue id"))
    ]

    rows, warnings, people, sections = [], [], {}, {}
    seen_ids = {}

    def warn(code, line, raw=""):
        warnings.append({"code": code, "line": line, "value": str(raw)[:200]})

    for line, values in rows_values:
        name = " ".join(value(values, "name").split())
        if not name:
            warn("no_name", line)
            continue
        if len(name) > MAX_TASK_NAME:
            warn("name_truncated", line, name)

        section = " ".join(value(values, "section").split())[:MAX_COLUMN_NAME]
        if section:
            section = sections.setdefault(section.casefold(), section)

        external_id = value(values, "id")
        parent_ref = " ".join(value(values, "parent").split())
        if not parent_ref and source == "jira" and mapping.get("parent"):
            # Ссылка на родителя бывает то в «Parent id», то в «Parent key».
            parent_ref = next(
                (v for h, v in values.items() if v and key_of(h) in HEADER_ALIASES["parent"]), ""
            )

        # Без своего id строку узнаём по содержимому: повторная загрузка того
        # же файла не создаст дублей.
        base_id = external_id or "h:" + hashlib.sha1(
            "\x1f".join((key_of(name), key_of(section), key_of(parent_ref))).encode()
        ).hexdigest()
        seen_ids[base_id] = seen_ids.get(base_id, 0) + 1
        source_id = base_id if seen_ids[base_id] == 1 else f"{base_id}#{seen_ids[base_id]}"
        if external_id and seen_ids[base_id] > 1:
            warn("duplicate_id", line, external_id)

        start_date = _parse_date(value(values, "startDate"), DATE_FORMATS[date_format])
        due_date = _parse_date(value(values, "dueDate"), DATE_FORMATS[date_format])
        for field_name, parsed in (("startDate", start_date), ("dueDate", due_date)):
            if parsed is None and value(values, field_name):
                warn("bad_date", line, value(values, field_name))
        if start_date and due_date and start_date > due_date:
            warn("start_after_due", line, start_date.isoformat())
            start_date = None

        assignee = _register_person(people, value(values, "assignee"), value(values, "assigneeEmail"))
        collaborators = [
            _register_person(people, item, "") for item in _split_list(value(values, "collaborators"))
        ]

        raw_priority = key_of(value(values, "priority"))
        priority = PRIORITIES.get(raw_priority)
        if priority is None:
            priority = int(raw_priority) if raw_priority in ("1", "2", "3", "4") else 1
            if raw_priority and priority == 1 and raw_priority != "1":
                warn("unknown_priority", line, raw_priority)

        rows.append(ImportRow(
            line=line,
            name=name[:MAX_TASK_NAME],
            source_id=source_id[:200],
            external_id=external_id,
            aliases=tuple(
                v for h, v in values.items() if v and key_of(h) in ("issue id", "issue key")
            ) if source == "jira" else (),
            section=section,
            assignee=assignee,
            collaborators=[c for c in dict.fromkeys(collaborators) if c and c != assignee],
            start_date=start_date,
            due_date=due_date,
            completed=bool(value(values, "completedAt")),
            tags=[t[:MAX_LABEL_NAME] for t in _split_list(value(values, "tags"))],
            description=value(values, "description"),
            parent_ref=parent_ref,
            priority=priority,
            extra=[(h, values[h]) for h in extra_headers if values.get(h)],
        ))

    if len(sections) > MAX_SECTIONS:
        raise ImportFileError("too_many_sections", f"More than {MAX_SECTIONS} sections: check the section column")

    _link_parents(rows, warn)

    return ParsedImport(
        source=source, delimiter=delimiter, headers=headers, mapping=mapping,
        date_format=date_format, rows=rows, sections=list(sections.values()),
        people=people, warnings=warnings,
    )


def _link_parents(rows, warn):
    """Находит главную задачу по id или названию (Asana пишет название)."""
    by_id, by_name = {}, {}
    for row in rows:
        for ref in (row.external_id, *row.aliases):
            if ref:
                by_id.setdefault(ref, row)
        by_name.setdefault(key_of(row.name), []).append(row)

    for row in rows:
        if not row.parent_ref:
            continue
        parent = by_id.get(row.parent_ref)
        if parent is None:
            named = [r for r in by_name.get(key_of(row.parent_ref), []) if r is not row]
            if len(named) > 1:
                warn("ambiguous_parent", row.line, row.parent_ref)
            parent = named[0] if named else None
        if parent is None or parent is row:
            warn("parent_not_found", row.line, row.parent_ref)
            continue
        node = parent
        while node is not None and node is not row:
            node = node.parent
        if node is row:
            warn("parent_cycle", row.line, row.parent_ref)
            continue
        row.parent = parent


def order_parents_first(rows):
    ordered, seen = [], set()
    for row in rows:
        chain = []
        node = row
        while node is not None and id(node) not in seen:
            chain.append(node)
            seen.add(id(node))
            node = node.parent
        ordered.extend(reversed(chain))
    return ordered


def description_html(text, notes=()):
    """Простой текст описания → HTML; notes — строки «поле: значение» в конце."""
    parts = []
    for block in re.split(r"\n\s*\n", str(text or "").strip()):
        if block.strip():
            parts.append("<p>" + "<br>".join(html.escape(l) for l in block.split("\n")) + "</p>")
    if notes:
        parts.append("<ul>" + "".join(
            f"<li><p>{html.escape(str(k))}: {html.escape(str(v))}</p></li>" for k, v in notes
        ) + "</ul>")
    return "".join(parts)
