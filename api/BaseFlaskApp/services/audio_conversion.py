"""Приведение голосовых сообщений к OGG/OPUS для внешних мессенджеров.

Голосовым пузырём (с волной и ускорением) и Telegram, и WhatsApp рисуют
только OGG/OPUS. Пишем мы другое: браузерный диктофон — webm/opus (Chrome,
Firefox) или m4a/AAC (Safari), native — m4a/AAC на обеих платформах.

Важное различие двух путей:
  * webm/opus → ogg/opus  — это СМЕНА КОНТЕЙНЕРА. Внутри уже лежит ровно тот
    поток, который нужен, поэтому `-c:a copy`: без перекодирования, без
    потерь качества, миллисекунды работы.
  * m4a/AAC   → ogg/opus  — настоящее перекодирование через libopus.

Результат кладётся рядом с исходником и переиспользуется: одно и то же
сообщение может уезжать в несколько мессенджеров и пересылаться повторно.

Отсутствие ffmpeg в системе — не авария: функция вернёт None, а вызывающая
сторона отправит файл как есть своим обычным каскадом (в Telegram он тогда
уедет документом). Так же обрабатывается любая неудача конвертации.
"""
import json
import os
import shutil
import subprocess

from flask import current_app

# Суффикс производного файла. Знать его нужно ещё и удалению файла
# (services/file_storage.remove_file_storage), чтобы не оставлять сирот.
VOICE_DERIVATIVE_SUFFIX = ".voice.ogg"

VOICE_MIME = "audio/ogg"
VOICE_FILE_NAME = "voice.ogg"

# Речь в моно: 32 кбит/с opus для голоса неотличимы от оригинала, а файл
# получается в разы меньше. 48 кГц — единственная частота, в которой opus
# работает нативно.
_OPUS_BITRATE = os.environ.get("VOICE_OPUS_BITRATE", "32k")
_CONVERSION_TIMEOUT = int(os.environ.get("VOICE_CONVERSION_TIMEOUT", "60"))


def _log():
    try:
        return current_app.logger
    except Exception:  # вне контекста приложения (скрипты, тесты)
        return None


def _warn(message, *args):
    logger = _log()
    if logger is not None:
        logger.warning(message, *args)


def _binary(name, env_key):
    """Путь к бинарнику. Явное указание через env уважается, только если по
    нему действительно лежит исполняемый файл: иначе неверно выставленная
    переменная выглядела бы как «ffmpeg есть», и вместо честного отказа мы
    бы падали на запуске."""
    override = (os.environ.get(env_key) or "").strip()
    if override:
        if os.path.isfile(override) and os.access(override, os.X_OK):
            return override
        _warn("audio conversion: %s=%s is not executable, ignoring", env_key, override)
        return None
    # The API unit can restrict PATH to the virtualenv while ffmpeg is
    # installed in the operating system's default executable directories.
    return shutil.which(name) or shutil.which(name, path=os.defpath)


def ffmpeg_available() -> bool:
    return bool(_binary("ffmpeg", "FFMPEG_BINARY"))


def _run(command):
    """Возвращает (returncode, stdout, stderr) или None, если запустить не вышло."""
    try:
        completed = subprocess.run(
            command,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            timeout=_CONVERSION_TIMEOUT,
        )
    except (OSError, subprocess.SubprocessError) as error:
        _warn("audio conversion: %s failed to run: %s", command[0], error)
        return None
    return completed.returncode, completed.stdout, completed.stderr


def _probe_audio(path):
    """(кодек, контейнер) первой аудиодорожки. None, если ffprobe недоступен
    или файл не читается — тогда вызывающая сторона просто перекодирует."""
    ffprobe = _binary("ffprobe", "FFPROBE_BINARY")
    if not ffprobe:
        return None

    result = _run([
        ffprobe, "-v", "error",
        "-select_streams", "a:0",
        "-show_entries", "stream=codec_name:format=format_name",
        "-of", "json", path,
    ])
    if result is None or result[0] != 0:
        return None

    try:
        payload = json.loads(result[1] or b"{}")
    except ValueError:
        return None

    streams = payload.get("streams") or []
    if not streams:
        return None
    codec = str(streams[0].get("codec_name") or "").lower()
    container = str((payload.get("format") or {}).get("format_name") or "").lower()
    return codec, container


def voice_derivative_path(source_path) -> str:
    return f"{source_path}{VOICE_DERIVATIVE_SUFFIX}"


def _is_fresh(derivative_path, source_path) -> bool:
    """Готовый результат годится, только если он не пустой и не старше
    исходника (файл могли перезалить под тем же именем)."""
    try:
        if os.path.getsize(derivative_path) <= 0:
            return False
        return os.path.getmtime(derivative_path) >= os.path.getmtime(source_path)
    except OSError:
        return False


def ensure_voice_ogg(source_path):
    """Путь к OGG/OPUS-версии голосового сообщения, пригодной для отправки
    в мессенджер. Возвращает сам source_path, если он уже такой; None, если
    сконвертировать не удалось."""
    if not source_path or not os.path.isfile(source_path):
        return None

    probe = _probe_audio(source_path)
    codec = probe[0] if probe else ""
    container = probe[1] if probe else ""

    # Уже то, что нужно, — не трогаем.
    if codec == "opus" and "ogg" in container:
        return source_path

    # Готовый результат отдаём раньше, чем ищем ffmpeg: одно и то же
    # голосовое может уезжать повторно и в разные мессенджеры, и пропавший
    # с машины бинарник не повод не отправлять уже сконвертированное.
    derivative_path = voice_derivative_path(source_path)
    if _is_fresh(derivative_path, source_path):
        return derivative_path

    ffmpeg = _binary("ffmpeg", "FFMPEG_BINARY")
    if not ffmpeg:
        _warn("audio conversion: ffmpeg not found, voice message stays as is")
        return None

    # Поток уже в opus (webm с браузерного диктофона) — меняем только
    # контейнер. Если кодек выяснить не удалось, перекодируем: это верно
    # для любого входа, просто дороже.
    copy_stream = codec == "opus"
    if copy_stream:
        codec_args = ["-c:a", "copy"]
    else:
        codec_args = [
            "-c:a", "libopus",
            "-b:a", _OPUS_BITRATE,
            "-ac", "1",
            "-ar", "48000",
            # Профиль кодека под речь: у opus он заметно чище на низком битрейте.
            "-application", "voip",
        ]

    result = _run([
        ffmpeg, "-nostdin", "-v", "error", "-y",
        "-i", source_path,
        "-vn", "-map_metadata", "-1",
        *codec_args,
        "-f", "ogg", derivative_path,
    ])

    if result is None or result[0] != 0:
        stderr = (result[2].decode("utf-8", "replace").strip() if result else "")
        _warn(
            "audio conversion: ffmpeg failed for %s (%s): %s",
            source_path,
            "remux" if copy_stream else "transcode",
            stderr[:500],
        )
        # Полуготовый файл нельзя оставлять: следующий вызов принял бы его
        # за валидный кеш.
        try:
            if os.path.exists(derivative_path):
                os.remove(derivative_path)
        except OSError:
            pass
        return None

    if not _is_fresh(derivative_path, source_path):
        _warn("audio conversion: empty result for %s", source_path)
        return None

    return derivative_path
