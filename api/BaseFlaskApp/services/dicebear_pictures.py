"""Сгенерированные картинки пользователей и проектов (DiceBear)."""
from __future__ import annotations

import os
import uuid
from pathlib import Path

import requests
from flask import current_app

from routes.logger import log

# PNG, а не SVG: React Native не показывает SVG в <Image>. 256 — максимум DiceBear для растра.
USER_AVATAR_URL = "https://api.dicebear.com/7.x/adventurer/png"
PROJECT_PICTURE_URL = "https://api.dicebear.com/10.x/stack/png"
PICTURE_OPTIONS = {"size": 256, "backgroundColor": "ffffff"}


def create_user_avatar(seed: str) -> str | None:
    return _save_picture(
        USER_AVATAR_URL,
        seed=seed,
        folder=current_app.config["USERPIC_FOLDER"],
        base_url=current_app.config["INTERNET_ACCESS_USERPIC_FOLDER"],
        file_name=f"{seed}.png",
    )


def create_project_picture(name: str) -> str | None:
    return _save_picture(
        PROJECT_PICTURE_URL,
        seed=name,
        folder=current_app.config["PROJECTPIC_FOLDER"],
        base_url=current_app.config["INTERNET_ACCESS_PROJECTPIC_FOLDER"],
        file_name=f"{uuid.uuid4()}.png",
    )


def _save_picture(url: str, *, seed: str, folder: str, base_url: str, file_name: str) -> str | None:
    """Сохраняет картинку на диск и возвращает её URL.

    Никогда не кидает исключение: без картинки регистрация и создание проекта
    всё равно проходят, а клиент показывает инициалы.
    """
    try:
        response = requests.get(url, params={"seed": seed, **PICTURE_OPTIONS}, timeout=(2, 5))
        response.raise_for_status()

        path = Path(folder)
        path.mkdir(parents=True, exist_ok=True)
        (path / file_name).write_bytes(response.content)
        return os.path.join(base_url, file_name)
    except Exception as error:
        log.warning("DiceBear picture failed: %s", error)
        return None
