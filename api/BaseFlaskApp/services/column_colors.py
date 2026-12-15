"""Shared column color defaults and validation."""

COLUMN_COLORS = ['#3B82F6', '#22C55E', '#EAB308', '#06B6D4', '#EC4899', '#8B5CF6', '#64748B', '#F97316', '#6366F1', '#A16207', '#C29762', '#4F759B']
FINISH_COLOR = "#6B8060"
DECLINE_COLOR = "#EF4444"

def next_column_color(columns):
    used = {column.color for column in columns}
    return next((color for color in COLUMN_COLORS if color not in used), COLUMN_COLORS[sum(1 for column in columns if column.column_type not in ("finish", "finished", "decline")) % len(COLUMN_COLORS)])

def color_for_type(column_type, columns):
    if column_type in ("finish", "finished"):
        return FINISH_COLOR
    if column_type == "decline":
        return DECLINE_COLOR
    return next_column_color(columns)
