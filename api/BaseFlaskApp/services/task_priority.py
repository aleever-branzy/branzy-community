"""Priority boundary shared by reads, writes and legacy clients."""

DEFAULT_TASK_PRIORITY = 1
VALID_PRIORITY_INTS = {1, 2, 3, 4}
PRIORITY_TEXT_TO_INT = {"none": 1, "low": 1, "medium": 2, "high": 3, "critical": 4}
PRIORITY_INT_TO_TEXT = {1: "low", 2: "medium", 3: "high", 4: "critical"}
PRIORITY_LABELS_RU = {1: "Стандартный", 2: "Средний", 3: "Высокий", 4: "Критический"}


def parse_task_priority(value):
    """Return 1..4, promote legacy absence to Standard, reject malformed input."""
    if value is None:
        return DEFAULT_TASK_PRIORITY
    if isinstance(value, bool):
        return None
    if isinstance(value, int):
        if value == 0:
            return DEFAULT_TASK_PRIORITY
        return value if value in VALID_PRIORITY_INTS else None
    if isinstance(value, str):
        raw = value.strip().lower()
        if not raw:
            return DEFAULT_TASK_PRIORITY
        if raw in PRIORITY_TEXT_TO_INT:
            return PRIORITY_TEXT_TO_INT[raw]
        try:
            return parse_task_priority(int(raw))
        except ValueError:
            return None
    return None


def normalize_task_priority(value):
    """Read/create fallback for old records; mutation validation uses the parser."""
    parsed = parse_task_priority(value)
    return parsed if parsed is not None else DEFAULT_TASK_PRIORITY
