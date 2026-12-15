import mimetypes
import re
import tempfile
from PIL import UnidentifiedImageError
from sqlalchemy.exc import IntegrityError

from .api_routes import *
from .chat_helpers import ensure_task_chat, get_chat_by_id, user_has_effective_chat_access
from services import company_requests
from services.approvals import has_approval_access
from db_config.config import RequestDbTable
from services.attachment_kinds import classify_attachment, legacy_file_kind
from services.file_storage import get_file_path, get_source_storage, remove_file_storage
from services.image_metadata import build_image_thumbnail, extract_image_meta
from services.video_metadata import VIDEO_PLAYBACK_SUFFIX, prepare_video


# HEIC/HEIF — стандартный формат фото на iOS. Pillow на сервере может не
# уметь создать миниатюру без дополнительного декодера, но сам файл нужно
# принять и сохранить: клиент умеет отобразить оригинал, а UI получит
# стандартную иконку, если thumbnail сгенерировать не удалось.
# Расширения, для которых имеет смысл ПЫТАТЬСЯ построить миниатюру через
# Pillow. Это не классификация вложения (ею занимается services/
# attachment_kinds.py), а список того, что умеет наш thumbnailer: svg и bmp
# формально картинки, но миниатюру из них мы не делаем.
IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".gif", ".webp", ".heic", ".heif"}
CHAT_ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024 - 64 * 1024


@api.route("/api/chat_attachment_policy", methods=["GET"])
@jwt_required()
@api_safe_route
def chat_attachment_policy():
    return jsonify(
        maxBytes=CHAT_ATTACHMENT_MAX_BYTES,
        extensions=sorted(extension.lstrip(".") for extension in FILES_PERMISSION_DICT),
    )


def _file_kind(file_name, mime, requested_kind=None):
    """kind в терминах /api/add_file (image | audio | file) — тонкая обёртка над
    общей классификацией вложений. Раньше здесь жила вторая, своя таблица
    расширений, а requested_kind вообще игнорировался (клиент блочного
    редактора его шлёт — см. attachmentKind в BlockEditorContext.tsx)."""
    return legacy_file_kind(
        classify_attachment(file_name=file_name, mime=mime, requested_kind=requested_kind)
    )


def _file_payload(file_item, *, mime=None, size=None, kind=None):
    file_name = file_item.name or file_item.public_file_name or "file"
    resolved_mime = str(mime or mimetypes.guess_type(file_name)[0] or "application/octet-stream")
    resolved_kind = kind or _file_kind(file_name, resolved_mime)
    meta = dict(file_item.meta) if isinstance(file_item.meta, dict) else {}
    payload = {
        "fileId": file_item.id,
        "fileName": file_name,
        "mime": resolved_mime,
        "size": int(size) if size is not None else meta.get("size"),
        "kind": resolved_kind,
        "downloadUrl": f"/api/download_file/{file_item.id}",
        "meta": meta,
    }
    if resolved_kind == "image":
        payload["previewUrl"] = f"/api/view_image/{file_item.id}"
        payload["thumbUrl"] = f"/api/view_thumb/{file_item.id}"
    return payload


def _can_view_file(file_item, user_id):
    return bool(
        (user_id is not None and _has_file_access(file_item, user_id, task_guest=True))
        or _has_public_task_file_access(file_item)
    )


def _has_file_access(file_item, user_id, task_guest=False):
    """task_guest=True — только для чтения: файл задачи видит и человек,
    добавленный в задачу без членства в проекте. Для изменения (удаление,
    переименование, правка) флаг не включаем."""
    if file_item is None:
        return False
    linked_chat_ids = (
        db.session.query(MessagesDbTable.chat_id)
        .join(
            MessageFileLinkDbTable,
            MessageFileLinkDbTable.message_id == MessagesDbTable.id,
        )
        .filter(
            MessageFileLinkDbTable.file_id == int(file_item.id),
            MessagesDbTable.deleted == False,  # noqa: E712
        )
        .distinct()
        .all()
    )
    if any(
        user_has_effective_chat_access(user_id=user_id, chat_id=chat_id)
        for (chat_id,) in linked_chat_ids
    ):
        return True

    source = getattr(file_item, "source", None)
    source_id = getattr(file_item, "source_id", None)
    if source == "request":
        row = db.session.get(RequestDbTable, source_id)
        if row is None:
            return False
        # task_guest — чтение; менять и удалять вложения может только автор заявки.
        check = company_requests.can_read if task_guest else company_requests.can_edit
        return check(row, user_id)
    if source == "chat":
        return user_has_effective_chat_access(user_id=user_id, chat_id=source_id)
    if source in ("task", "project"):
        if source == "task":
            task = TaskDbTable.query.filter_by(id=source_id).first()
            project_id = task.project_id if task else None
            # Скачивать файлы задачи может и человек, добавленный в саму задачу
            # (без членства в проекте); загрузка этим не открывается.
            if task_guest and task is not None and (
                UserTaskLinkDbTable.query.filter_by(
                    task_id=task.id, user_id=user_id, active=True
                ).first() is not None
                # согласующий смотрит файлы задачи, которую ему прислали
                or has_approval_access(task, user_id)
            ):
                return True
        elif source == "project":
            project_id = source_id
        return bool(project_id and project_id in user_projects(api_current_user))
    return False


def _has_public_task_file_access(file_item):
    """Allow an attachment to follow the task's public read-only access.

    Единственный способ приложить файл к задаче — вставить его в описание
    (загрузка идёт из редактора с source='task'), поэтому «файлы задачи» и
    «файлы, видимые по публичной ссылке» — одно и то же множество.
    """
    if file_item is None or getattr(file_item, "source", None) != "task":
        return False
    task = TaskDbTable.query.filter_by(
        id=getattr(file_item, "source_id", None)
    ).first()
    return bool(task and getattr(task, "public_name", None))

def _upload_incomplete_response(saved_path):
    """Удаляет недогруженный файл и просит клиента повторить загрузку.

    503, а не 4xx: очередь отправки клиента (outbox) на 4xx ставит операцию в
    «заблокировано» навсегда, а на 5xx повторяет по лестнице задержек — именно
    это нужно при обрыве связи. Работает и для версий приложения, которые ещё
    не знают про этот код ошибки.
    """
    try:
        os.remove(saved_path)
    except OSError:
        log.exception("add_file: cannot remove incomplete upload %s", saved_path)
    response = make_response(
        jsonify({"status": "error", "error": "upload_incomplete"}), 503
    )
    response.headers["Retry-After"] = "1"
    return response


def _previous_upload(user_id, source, source_id, frontend_file_id):
    if frontend_file_id is None:
        return None
    return FileDbTable.query.filter_by(
        user_id=user_id, source=source, source_id=source_id, frontend_file_id=frontend_file_id,
    ).first()


def _previous_upload_response(file_item):
    payload = _file_payload(file_item)
    payload["status"] = "Файл уже загружен"
    payload["thumbName"] = file_item.thumb_name or ""
    return jsonify(payload), 200


@api.route("/api/add_file", methods=["POST"])
@jwt_required()
@api_safe_route
def add_file():
    if not is_active_user(api_current_user.id):
        return make_response(
            jsonify({"status": "error", "error": "account_inactive"}),
            403,
        )

    if "uploadFile" not in request.files:
        return make_response("This file type is not available for upload", 400)

    source = (request.form.get("source") or "").strip()
    try:
        source_id = int(request.form.get("sourceId") or 0)
    except Exception:
        source_id = 0

    if not source or not source_id:
        return make_response("source and sourceId must be provided", 400)

    if source not in ("task", "chat", "project", "request"):
        return make_response("Invalid source value", 400)

    frontend_file_id = str(request.form.get("frontendFileId") or "").strip()[:64] or None

    new_file = request.files["uploadFile"]
    if new_file.filename == "":
        return make_response("This file type is not available for upload (1)", 400)

    # Проверка доступа
    if source == "chat":
        chat = get_chat_by_id(source_id)
        if chat is None or not user_has_effective_chat_access(user_id=api_current_user.id, chat=chat, require_write=True):
            return make_response("Restricted access (1)", 400)
    elif source == "task":
        task = TaskDbTable.query.filter_by(id=source_id).first()
        if task is None or task.project_id not in user_projects(api_current_user):
            return make_response("Restricted access (2)", 400)
    elif source == "project":
        if source_id not in user_projects(api_current_user):
            return make_response("Restricted access (4)", 400)
    elif source == "request":
        row = db.session.get(RequestDbTable, source_id)
        if row is None or not company_requests.can_edit(row, api_current_user.id):
            return make_response("Restricted access (5)", 400)

    # Повтор после потери сети должен вернуть уже созданный файл, а не записать
    # вторую копию в storage. Ключ генерируется локально и живёт в outbox.
    existing = _previous_upload(api_current_user.id, source, source_id, frontend_file_id)
    if existing is not None:
        return _previous_upload_response(existing)

    file_name = re.sub(r"[\x00-\x1f\x7f]", "", new_file.filename.replace("\\", "/").rsplit("/", 1)[-1]).strip()
    file_ext = os.path.splitext(file_name)[1].strip().lower()
    file_code = str(uuid.uuid4())
    file_thumb = FILES_PERMISSION_DICT.get(file_ext, "")
    if file_thumb == "":
        return jsonify(error="unsupported_file_type"), 415

    public_file_name = file_code + file_ext
    files_dir, thumbs_dir = get_source_storage(source)
    saved_path = os.path.join(files_dir, public_file_name)
    new_file.save(saved_path)
    file_size = os.path.getsize(saved_path)
    if file_size == 0:
        os.remove(saved_path)
        return jsonify(error="empty_file"), 422
    if source == "chat" and file_size > CHAT_ATTACHMENT_MAX_BYTES:
        os.remove(saved_path)
        return jsonify(error="file_too_large"), 413

    # Обрыв связи посреди загрузки не должен превращаться в «успешно
    # загруженный» обрезок: запись в БД закрепила бы его навсегда, а повтор
    # клиента упёрся бы в проверку frontend_file_id выше и вернул тот же битый
    # файл. Клиент присылает ожидаемый размер — сверяем до записи в БД.
    try:
        declared_size = int(request.form.get("fileSize") or 0)
    except (TypeError, ValueError):
        declared_size = 0
    if declared_size > 0 and file_size != declared_size:
        log.warning(
            "add_file: size mismatch, declared=%s saved=%s name=%s",
            declared_size, file_size, file_name,
        )
        return _upload_incomplete_response(saved_path)
    file_mime = (new_file.mimetype or mimetypes.guess_type(file_name)[0] or "").lower()
    kind = _file_kind(file_name, file_mime, request.form.get("attachmentKind"))

    thumb_name = ""
    file_meta = {"size": file_size}

    if file_ext in IMAGE_EXTENSIONS:
        file_meta["imagePreview"] = False
        # Thumbnails use a browser/mobile-friendly format regardless of the
        # uploaded original (HEIC, PNG, GIF, etc.). Keep the original untouched.
        thumb_name = f"{file_code}.jpg"
        thumb_path = os.path.join(thumbs_dir, thumb_name)

        try:
            file_meta.update(extract_image_meta(os.path.join(files_dir, public_file_name)))
            cropped_pil_image = build_image_thumbnail(
                os.path.join(files_dir, public_file_name), 400
            )
        except Exception as exc:
            # Pillow сообщает об обрезанном файле как OSError "image file is
            # truncated": это не «формат, который мы не умеем», а недогруженная
            # передача. Молча подменять такую картинку иконкой нельзя: получатель
            # увидит пустой пузырь вместо фото. Только когда клиент не прислал
            # размер (старые версии приложения): если размер сошёлся, а файл всё
            # равно не декодируется, битый уже исходник — повтор не поможет.
            if (
                declared_size == 0
                and isinstance(exc, OSError)
                and any(m in str(exc).lower() for m in ("truncated", "broken data stream"))
            ):
                log.warning("add_file: truncated image rejected, name=%s", file_name)
                return _upload_incomplete_response(saved_path)
            if source == "chat" and isinstance(exc, (UnidentifiedImageError, OSError)):
                os.remove(saved_path)
                return jsonify(error="invalid_image"), 422
            log.exception("Error generating thumbnail (crop/decode)")
            thumb_name = file_thumb
        else:
            try:
                cropped_pil_image.save(thumb_path, format="JPEG", quality=85, optimize=True)
                file_meta["imagePreview"] = True
            except PermissionError:
                log.exception("No permission to save thumbnail: %s", thumb_path)
                thumb_name = file_thumb
            except FileNotFoundError:
                log.exception("Thumbnail directory not found for path: %s", thumb_path)
                thumb_name = file_thumb
            except OSError as e:
                if getattr(e, "errno", None) == errno.ENOSPC:
                    log.exception("No space left on device while saving thumbnail: %s", thumb_path)
                else:
                    log.exception("OS error while saving thumbnail: %s (errno=%s)", thumb_path, getattr(e, "errno", None))
                thumb_name = file_thumb
    elif source == "chat" and classify_attachment(file_name=file_name, mime=file_mime) == "video":
        poster_name = f"{file_code}.jpg"
        try:
            file_meta.update(prepare_video(saved_path, os.path.join(thumbs_dir, poster_name)))
        except ValueError:
            os.remove(saved_path)
            return jsonify(error="invalid_video"), 422
        if file_meta.get("videoPoster"):
            thumb_name = poster_name
    file_item = FileDbTable(
        name=file_name,
        public_file_name=public_file_name,
        thumb_name=thumb_name,
        user_id=api_current_user.id,
        source=source,
        source_id=source_id,
        frontend_file_id=frontend_file_id,
        meta=file_meta,
    )
    db.session.add(file_item)

    try:
        if source == "task":
            TaskDbTable.query.filter_by(id=source_id).update(
                {"count_files": TaskDbTable.count_files + 1}
            )
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        remove_file_storage(file_item)
        existing = _previous_upload(api_current_user.id, source, source_id, frontend_file_id)
        if existing is not None:
            return _previous_upload_response(existing)
        raise

    payload = _file_payload(
        file_item,
        mime=file_mime,
        size=file_size,
        kind=kind,
    )
    payload["status"] = "Файл загружен"
    payload["thumbName"] = thumb_name
    return make_response(
        jsonify(payload),
        200,
    )

def _delete_file_record(file_item):
    """Removes the file's disk blobs (original + thumb) and its DB row.
    Caller is responsible for the access check and for db.session.commit().
    Shared with delete_message_api so a deleted message doesn't leave its
    attachments behind in storage.
    """
    remove_file_storage(file_item)

    source = file_item.source
    source_id = file_item.source_id
    db.session.delete(file_item)
    if source == "task":
        TaskDbTable.query.filter_by(id=source_id).update(
            {"count_files": TaskDbTable.count_files - 1}
        )


@api.route("/api/remove_file", methods=["POST"])
@jwt_required()
@api_safe_route
def remove_file():
    rqst = request.json
    try:
        file_id = int(rqst["fileId"])
    except Exception:
        return make_response("Input data Error (1)", 400)

    file_item = FileDbTable.query.filter_by(id=file_id).first()
    if file_item is None:
        return make_response("File has already been deleted", 200)

    is_owner = int(getattr(file_item, "user_id", 0) or 0) == int(api_current_user.id)
    can_delete = (
        is_owner
        if getattr(file_item, "source", None) == "chat"
        else _has_file_access(file_item, api_current_user.id)
    )
    if can_delete:
        _delete_file_record(file_item)
        db.session.commit()
        return make_response("Файл удален", 200)
    return make_response("Restricted access (2)", 400)


@api.route("/api/rename_file", methods=["POST"])
@jwt_required()
@api_safe_route
def rename_file():
    payload = request.get_json(silent=True) or {}
    try:
        file_id = int(payload.get("fileId") or 0)
    except Exception:
        file_id = 0

    raw_name = str(payload.get("name") or "").strip()
    if not file_id or not raw_name:
        return make_response("fileId and name must be provided", 400)
    if len(raw_name) > 200 or "/" in raw_name or "\\" in raw_name:
        return make_response("Invalid file name", 400)

    # Имя хранится как логическое имя и не участвует в построении пути, но
    # управляющие символы и точки по краям всё равно запрещаем.
    new_name = re.sub(r"[\x00-\x1f\x7f]", "", raw_name).strip(" .")
    if not new_name:
        return make_response("Invalid file name", 400)

    file_item = FileDbTable.query.filter_by(id=file_id).first()
    if file_item is None:
        return make_response("File has already been deleted", 404)
    if not _has_file_access(file_item, api_current_user.id):
        return make_response("Restricted access (2)", 400)

    old_name = str(file_item.name or file_item.public_file_name or "")
    old_ext = os.path.splitext(old_name)[1].lower()
    new_ext = os.path.splitext(new_name)[1].lower()
    if old_ext != new_ext:
        return make_response("The file extension cannot be changed", 400)

    file_item.name = new_name
    db.session.commit()
    return jsonify({
        "fileId": file_item.id,
        "fileName": file_item.name,
        "status": "Файл переименован",
    })


# функция показывает картинку, вместо того чтобы ее скачивать
# обеспечивает защищенный доступ к отображению картинок

@api.route("/api/view_image/<int:image_id>", methods=["GET"])
@jwt_required(optional=True)
@api_safe_route
def view_image(image_id):
    image = FileDbTable.query.filter_by(id=image_id).first()
    user_id = getattr(api_current_user, "id", None)
    if image and _can_view_file(image, user_id):
        local_file_path = get_file_path(image)
        if os.path.exists(local_file_path):
            mime_type, _ = mimetypes.guess_type(image.name or "")
            return send_file(
                local_file_path,
                mimetype=mime_type or "image/jpeg",
                as_attachment=False,
                download_name=image.name,
            )
    return make_response("Restricted access", 400)


# функция показывает миниатюру (или иконку) файла, вместо того чтобы ее скачивать
# обеспечивает защищенный доступ к отображению миниатюр

@api.route("/api/view_thumb/<int:file_id>", methods=["GET"])
@jwt_required(optional=True)
@api_safe_route
def view_thumb(file_id):
    file_item = FileDbTable.query.filter_by(id=file_id).first()
    user_id = getattr(api_current_user, "id", None)
    if file_item and _can_view_file(file_item, user_id):
        if isinstance(file_item.meta, dict) and file_item.meta.get("imagePreview") is False:
            return make_response("Thumbnail not found", 404)
        thumb_name = os.path.basename(str(getattr(file_item, "thumb_name", "") or "").strip())
        public_file_name = os.path.basename(str(getattr(file_item, "public_file_name", "") or "").strip())

        candidates = []
        if thumb_name:
            _, thumbs_dir = get_source_storage(file_item.source)
            candidates.append(os.path.join(thumbs_dir, thumb_name))
            candidates.append(
                os.path.join(current_app.config["LOCAL_ACCESS_FILES"], "thumb", thumb_name)
            )
        if public_file_name and public_file_name != thumb_name:
            _, thumbs_dir = get_source_storage(file_item.source)
            candidates.append(os.path.join(thumbs_dir, public_file_name))

        for p in candidates:
            if p and os.path.exists(p):
                mime_type, _ = mimetypes.guess_type(p)
                response = send_file(
                    p,
                    mimetype=mime_type or "image/jpeg",
                    as_attachment=False,
                    download_name=file_item.name or os.path.basename(p),
                )
                # Миниатюра неизменна для данного id файла, а доступ к ней
                # проверен выше: приватный кэш клиента избавляет плохую сеть
                # от повторной загрузки после первой удачной.
                response.headers["Cache-Control"] = "private, max-age=86400"
                return response

        return make_response("Thumbnail not found", 404)
    return make_response("Restricted access", 400)

@api.route("/api/download_file/<int:file_id>", methods=["GET"])
@jwt_required(optional=True)
@api_safe_route
def download_file(file_id):
    file_item = FileDbTable.query.filter_by(id=file_id).first()
    if file_item == None:
        return make_response("Input data Error (2)", 400)

    user_id = getattr(api_current_user, "id", None)
    if _can_view_file(file_item, user_id):
        path_to_file = get_file_path(file_item)
        if not os.path.exists(path_to_file):
            return make_response("File not found", 404)
        download_name = file_item.name or file_item.public_file_name or "file"
        mime_type, _ = mimetypes.guess_type(download_name)
        if os.path.splitext(download_name)[1].lower() == ".m4a":
            mime_type = "audio/mp4"
        is_audio = bool(mime_type and mime_type.startswith("audio/"))
        return send_file(
            path_to_file,
            mimetype=mime_type or "application/octet-stream",
            as_attachment=not is_audio,
            download_name=download_name,
            conditional=True,
        )
    return make_response("Restricted access (2)", 400)


@api.route("/api/view_video/<int:file_id>", methods=["GET"])
@jwt_required(optional=True)
@api_safe_route
def view_video(file_id):
    file_item = FileDbTable.query.filter_by(id=file_id).first()
    user_id = getattr(api_current_user, "id", None)
    if not file_item or not _can_view_file(file_item, user_id):
        return jsonify(error="attachment_unavailable"), 404
    path = get_file_path(file_item) + VIDEO_PLAYBACK_SUFFIX
    if not os.path.isfile(path):
        return jsonify(error="attachment_unavailable"), 404
    return send_file(path, mimetype="video/mp4", conditional=True)


@api.route("/api/file_content/<int:file_id>", methods=["GET", "PUT"])
@jwt_required()
@api_safe_route
def file_content(file_id):
    """Read or replace the XML payload of an existing .drawio attachment."""
    file_item = FileDbTable.query.filter_by(id=file_id).first()
    if file_item is None:
        return make_response("File not found", 404)

    file_name = str(file_item.name or file_item.public_file_name or "").lower()
    if not file_name.endswith(".drawio"):
        return make_response("Only .drawio files can be edited", 400)

    if not _has_file_access(
        file_item, api_current_user.id, task_guest=request.method == "GET"
    ):
        return make_response("Restricted access", 400)

    path_to_file = get_file_path(file_item)
    if not os.path.exists(path_to_file):
        return make_response("File not found", 404)

    if request.method == "GET":
        return send_file(
            path_to_file,
            mimetype="application/xml",
            as_attachment=False,
            download_name=file_item.name or "diagram.drawio",
            conditional=True,
        )

    content = request.get_data(cache=False)
    if not content:
        return make_response("Diagram content is empty", 400)
    if len(content) > 25 * 1024 * 1024:
        return make_response("Diagram is too large", 413)
    try:
        content.decode("utf-8")
    except UnicodeDecodeError:
        return make_response("Diagram content must be UTF-8 XML", 400)

    files_dir, _ = get_source_storage(file_item.source)
    temporary_path = None
    try:
        with tempfile.NamedTemporaryFile(
            mode="wb",
            dir=files_dir,
            prefix=".drawio-",
            suffix=".tmp",
            delete=False,
        ) as temporary_file:
            temporary_file.write(content)
            temporary_path = temporary_file.name
        os.replace(temporary_path, path_to_file)
        temporary_path = None
    finally:
        if temporary_path and os.path.exists(temporary_path):
            os.remove(temporary_path)

    return jsonify({
        "fileId": file_item.id,
        "fileName": file_item.name or "diagram.drawio",
        "size": len(content),
        "status": "Diagram saved",
    })
