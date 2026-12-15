"""Source-aware storage for user-uploaded files.

Every file row has a logical source (task, chat or project).  The
physical location is derived from that source in one place so upload, preview,
download and deletion cannot silently diverge.
"""

import os

from flask import current_app

from .audio_conversion import VOICE_DERIVATIVE_SUFFIX
from .video_metadata import VIDEO_PLAYBACK_SUFFIX


SOURCE_STORAGE_CONFIG = {
    "task": ("TASK_FILES", "TASK_THUMBS"),
    "chat": ("CHAT_FILES", "CHAT_THUMBS"),
    "project": ("PROJECT_FILES", "PROJECT_THUMBS"),
    # Вложения заявок лежат рядом с задачными: при создании задачи копируются туда же.
    "request": ("TASK_FILES", "TASK_THUMBS"),
}


def get_source_storage(source):
    normalized = str(source or "").strip().lower()
    config_keys = SOURCE_STORAGE_CONFIG.get(normalized)
    if config_keys is None:
        raise ValueError("Unsupported file source")

    files_dir = current_app.config.get(config_keys[0])
    thumbs_dir = current_app.config.get(config_keys[1])
    if not files_dir or not thumbs_dir:
        raise RuntimeError(f"File storage is not configured for source: {normalized}")

    os.makedirs(files_dir, exist_ok=True)
    os.makedirs(thumbs_dir, exist_ok=True)
    return files_dir, thumbs_dir


def get_file_path(file_item):
    files_dir, _ = get_source_storage(file_item.source)
    return os.path.join(files_dir, os.path.basename(str(file_item.public_file_name)))


def get_thumb_path(file_item):
    _, thumbs_dir = get_source_storage(file_item.source)
    name = file_item.public_file_name
    meta = getattr(file_item, "meta", None)
    if isinstance(meta, dict) and (meta.get("videoPoster") or meta.get("imagePreview")):
        name = file_item.thumb_name or name
    return os.path.join(thumbs_dir, os.path.basename(str(name)))


def remove_file_storage(file_item):
    file_path = get_file_path(file_item)
    # Производная ogg/opus-версия голосового (см. services/audio_conversion.py)
    # лежит рядом с исходником — иначе останется сиротой.
    paths = (
        file_path,
        f"{file_path}{VOICE_DERIVATIVE_SUFFIX}",
        f"{file_path}{VIDEO_PLAYBACK_SUFFIX}",
        get_thumb_path(file_item),
    )
    for path in paths:
        if os.path.exists(path):
            os.remove(path)
