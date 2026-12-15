"""Canonical user-name normalization and display helpers."""

from __future__ import annotations


MAX_NAME_PART_LENGTH = 50


def normalize_name_part(value, *, max_length: int = MAX_NAME_PART_LENGTH) -> str:
    value = " ".join(str(value or "").strip().split())
    if not value or len(value) > max_length:
        return ""
    return value


def split_legacy_full_name(value):
    parts = " ".join(str(value or "").strip().split()).split(" ")
    if not parts or not parts[0]:
        return "", ""
    return normalize_name_part(parts[0]), normalize_name_part(" ".join(parts[1:]))


def compose_display_name(first_name, second_name, fallback: str = "") -> str:
    result = " ".join(
        part
        for part in (normalize_name_part(first_name), normalize_name_part(second_name))
        if part
    )
    return result or str(fallback or "").strip()
