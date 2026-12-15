"""Account deletion keeps the user row and shared work; no nested commits."""
from datetime import datetime
from hashlib import sha256
import json

from sqlalchemy import exists, or_
from db_config.config import (
    db, UserDbTable, ProjectDbTable, UserProjectLinkDbTable,
    TaskDbTable, TokensDbTable, EmailVerificationDbTable,
)
from services.soft_delete import new_batch_id, soft_delete_project

DELETED_AVATAR = "/static_files/user_pics/deleted.svg"


def deletion_preview(user_id, *, lock=False):
    query = (
        ProjectDbTable.query
        .filter_by(owner_id=user_id, deleted=False)
        .filter(or_(ProjectDbTable.is_my_tasks.is_(False), ProjectDbTable.is_my_tasks.is_(None)))
        .order_by(ProjectDbTable.id)
    )
    if lock:
        query = query.with_for_update()
    projects = query.all()
    removable, shared = [], []
    for project in projects:
        # A retained link for an already deleted account is not another live
        # user. Active memberships are the ownership boundary for cleanup.
        other_member = db.session.query(exists().where(
            UserProjectLinkDbTable.project_id == project.id,
            UserProjectLinkDbTable.user_id != user_id,
            UserProjectLinkDbTable.user_id == UserDbTable.id,
            UserDbTable.is_active.is_(True),
        )).scalar()
        (shared if other_member else removable).append(project)
    ids = [p.id for p in removable]
    result = {
        "projects": [{"id": p.id, "name": p.name} for p in removable],
        "sharedProjects": [{"id": p.id, "name": p.name} for p in shared],
        "tasks": TaskDbTable.query.filter(TaskDbTable.project_id.in_(ids)).count() if ids else 0,
    }
    result["revision"] = sha256(json.dumps(result, sort_keys=True).encode()).hexdigest()
    return result, removable


def mark_account_deleted(user, projects):
    now = datetime.utcnow()
    batch_id = new_batch_id()
    cascades = []
    for project in projects:
        # The same soft-delete contract consumed by SchedulerFlaskApp
        # (deletion_log). Keep memberships until cleanup; account deletion
        # must retain links.
        cascades.append(
            (project.id, soft_delete_project(project, user.id, batch_id=batch_id, when=now))
        )
        project.public_access_user_flag = False
        project.public_access_readonly_flag = False

    user.is_active = False
    user.deactivated_reason = "deleted"
    user.deactivated_at = datetime.utcnow()
    user.first_name = "Удалённый пользователь"
    user.second_name = None
    user.full_name = "Удалённый пользователь"
    user.about_me = None
    user.user_pic = DELETED_AVATAR
    user.email = None
    user.email_verified = False
    user.apple_sub = None
    user.password = None
    user.deletion_code_hash = None
    user.deletion_code_expires_at = None
    user.mail_notification = False
    user.push_notifications = False
    TokensDbTable.query.filter_by(user_id=user.id).delete()
    EmailVerificationDbTable.query.filter_by(user_id=user.id).delete()
    # Каскадно удалённые задачи и заметки нужно убрать из индексов после commit
    # (publish_project_deletion_events) — их вернёт вызывающий код.
    return cascades


def disconnect_account(user_id):
    from routes.sockets import socketio
    from routes.sockets.sessions import session_data
    socketio.emit("account_deleted", {"userId": user_id}, room=f"user_{user_id}")
    # Redis-backed room inventory includes sessions on other workers.
    # Local sessions are a fallback; every event also checks the DB status.
    sids = {sid for sid, data in list(session_data.items()) if data.get("user", {}).get("id") == user_id}
    from services.presence_store import get_presence_store
    store = get_presence_store()
    if store:
        sids.update(store.user_session_ids(user_id))
    for sid in sids:
        socketio.server.disconnect(sid, namespace="/")
