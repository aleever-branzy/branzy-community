"""Единая классификация вложений — что лежит в files_meta[].kind.

До этого модуля классификаций было три, и все разные:
  * _stamp_attachment_kinds в message_routes  → photo | file
  * _file_kind в file_routes                  → image | audio | file
  * getAttachmentType на вебе                 → image | video | audio | file
Видео и аудио на бэке были неотличимы от документа, а записанное голосовое —
от прикреплённого трека. Для чата это было почти незаметно (клиенты
доклассифицировали по mime сами), но доставка в мессенджеры выбирает метод
API именно по виду вложения, и гадать там нельзя.

Виды обычных вложений: photo | video | audio | voice | file.
Отдельно живут kind, которые может знать только отправитель и которые здесь
не переклассифицируются: sticker и карточки-виджеты (task_card и т.п.).

voice отличается от audio ТОЛЬКО явным намерением отправителя (кнопка
микрофона): по mime и расширению запись голоса и присланный mp3 неразличимы,
а в мессенджерах это разные сущности — голосовой пузырь против трека.
"""
import os

KIND_PHOTO = "photo"
KIND_VIDEO = "video"
KIND_AUDIO = "audio"
KIND_VOICE = "voice"
KIND_FILE = "file"
KIND_STICKER = "sticker"

# Обычные вложения — всё, что классифицируется по содержимому файла.
MEDIA_KINDS = frozenset({KIND_PHOTO, KIND_VIDEO, KIND_AUDIO, KIND_VOICE, KIND_FILE})

# Карточки-виджеты: приходят с явным kind от отправителя, файла за ними нет.
CARD_KINDS = frozenset({
    "task_card",
    "meet_card",
    "record_card",
    "call_card",
    "contact_card",
})

# kind, которые отправитель проставляет сам и которые мы обязаны сохранить
# как есть (voice — потому что по файлу его не восстановить, остальные —
# потому что за ними вообще нет файла).
SENDER_OWNED_KINDS = frozenset({KIND_VOICE, KIND_STICKER}) | CARD_KINDS

IMAGE_EXTENSIONS = frozenset({
    ".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp", ".heic", ".heif", ".svg",
})
VIDEO_EXTENSIONS = frozenset({
    ".mp4", ".mov", ".m4v", ".avi", ".mkv", ".mpeg", ".mpg", ".3gp", ".ogv",
})
AUDIO_EXTENSIONS = frozenset({
    ".m4a", ".mp3", ".wav", ".oga", ".aac", ".flac", ".opus", ".amr", ".weba",
})

# .webm и .ogg — контейнеры, в которых бывает и звук, и видео. Если mime
# известен, решает он; без mime считаем такой файл звуком: единственный, кто
# их у нас производит, — браузерный диктофон (см. useVoiceRecorder.js).
AMBIGUOUS_AV_EXTENSIONS = frozenset({".webm", ".ogg"})


def classify_attachment(*, file_name=None, mime=None, requested_kind=None, is_image=None):
    """Возвращает kind вложения. Явный kind отправителя (voice/sticker/карточки)
    возвращается как есть, всё остальное определяется по mime, затем по
    расширению."""
    requested = str(requested_kind or "").strip().lower()
    if requested in SENDER_OWNED_KINDS:
        return requested
    if requested in MEDIA_KINDS:
        return requested

    if is_image is True:
        return KIND_PHOTO

    # "image/jpeg; charset=binary" → "image/jpeg"
    normalized_mime = str(mime or "").strip().lower().split(";")[0].strip()
    if normalized_mime.startswith("audio/"):
        return KIND_AUDIO
    if normalized_mime.startswith("video/"):
        return KIND_VIDEO
    if normalized_mime.startswith("image/"):
        return KIND_PHOTO

    ext = os.path.splitext(str(file_name or ""))[1].strip().lower()
    if ext in AUDIO_EXTENSIONS or ext in AMBIGUOUS_AV_EXTENSIONS:
        return KIND_AUDIO
    if ext in VIDEO_EXTENSIONS:
        return KIND_VIDEO
    if ext in IMAGE_EXTENSIONS:
        return KIND_PHOTO
    return KIND_FILE


def is_media_kind(kind):
    """True для вложений, за которыми стоит реальный файл (не стикер/карточка)."""
    return str(kind or "").strip().lower() in MEDIA_KINDS


# Словарь /api/add_file и блочного редактора старше этой таксономии и знает
# только image/audio/file. Менять его вокабуляр здесь незачем — редактор
# рисует видео той же плашкой, что и документ, — поэтому маппим.
_LEGACY_FILE_KINDS = {
    KIND_PHOTO: "image",
    KIND_AUDIO: "audio",
    KIND_VOICE: "audio",
    KIND_VIDEO: "file",
    KIND_FILE: "file",
}


def legacy_file_kind(kind):
    """kind в терминах /api/add_file (image | audio | file)."""
    return _LEGACY_FILE_KINDS.get(str(kind or "").strip().lower(), "file")
