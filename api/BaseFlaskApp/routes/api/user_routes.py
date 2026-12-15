from .api_routes import *
from services.user_languages import SUPPORTED_USER_LANGUAGES
from services import approvals as approval_store
from db_config.config import (
    ApprovalDbTable,
    ApprovalMemberDbTable,
    UserChatLinkDbTable,
    UserProjectLinkDbTable,
)
from services.paywall import get_user_subscription_summary
import os
import requests
from ..rate_limit import (
    RateLimitRule,
    key_by_ip,
    rate_limited,
)
from services.user_name import (
    compose_display_name,
    normalize_name_part,
)


ALLOWED_DEVICE_KINDS = {"mobile", "desktop", "unknown"}
ALLOWED_PLATFORMS = {"windows", "mac", "android", "ios", "unknown"}


def _normalize_device_kind(value, default="unknown"):
    normalized = str(value or default).strip().lower()
    if normalized not in ALLOWED_DEVICE_KINDS:
        normalized = default
    if normalized not in ALLOWED_DEVICE_KINDS:
        normalized = "unknown"
    return normalized


def _normalize_platform(value, default="unknown"):
    normalized = str(value or default).strip().lower()
    aliases = {
        "macos": "mac",
        "osx": "mac",
        "iphone": "ios",
        "ipad": "ios",
    }
    normalized = aliases.get(normalized, normalized)
    if normalized not in ALLOWED_PLATFORMS:
        normalized = default
    if normalized not in ALLOWED_PLATFORMS:
        normalized = "unknown"
    return normalized


def _normalize_browser(value, default="unknown"):
    browser = re.sub(r"[^a-z0-9_ .-]+", "", str(value or default).strip().lower())
    return browser[:32] or default



def _count_active_app_tokens(user_id):
    return (
        TokensDbTable.query.filter(
            TokensDbTable.user_id == user_id,
            TokensDbTable.token_type == "app",
            TokensDbTable.is_active == True,
        ).count()
    )


def _upsert_app_token(*, user_id, token_value, platform="unknown", device_id="", browser="branzy_app", device_kind="mobile"):
    token_row = TokensDbTable.query.filter(TokensDbTable.token_value == token_value).first()
    now = datetime.utcnow()
    normalized_platform = _normalize_platform(platform)
    provider = "apns" if normalized_platform == "ios" else "fcm"

    if token_row is None:
        token_row = TokensDbTable(
            user_id=user_id,
            token_type="app",
            provider=provider,
            token_value=token_value,
        )
        db.session.add(token_row)

    token_row.user_id = user_id
    token_row.token_type = "app"
    token_row.provider = provider
    token_row.endpoint = None
    token_row.subscription_json = None
    token_row.browser = _normalize_browser(browser, default="branzy_app")
    token_row.issued_at = now
    token_row.device_kind = _normalize_device_kind(device_kind, default="mobile")
    token_row.platform = normalized_platform
    token_row.device_id = str(device_id or "").strip()[:128]
    token_row.is_active = True
    token_row.revoked_at = None

    return token_row



def _can_see_card(viewer_id, user_id):
    """Карточку с email видят свои: компания, общая работа, проект, чат или согласование."""
    if approval_store.addable_user_ids(viewer_id, None, [user_id]):
        return True
    for model, key in (
        (UserProjectLinkDbTable, UserProjectLinkDbTable.project_id),
        (UserChatLinkDbTable, UserChatLinkDbTable.chat_id),
        (ApprovalMemberDbTable, ApprovalMemberDbTable.approval_id),
    ):
        mine = db.session.query(key).filter(model.user_id == viewer_id)
        if db.session.query(model.id).filter(model.user_id == user_id, key.in_(mine)).first():
            return True
    # Автора согласования среди его участников может не быть.
    for author, member in ((viewer_id, user_id), (user_id, viewer_id)):
        if (
            db.session.query(ApprovalMemberDbTable.id)
            .join(ApprovalDbTable, ApprovalDbTable.id == ApprovalMemberDbTable.approval_id)
            .filter(ApprovalDbTable.author_id == author, ApprovalMemberDbTable.user_id == member)
            .first()
        ):
            return True
    return False


@api.route("/api/users/<int:user_id>/card", methods=["GET"])
@jwt_required()
@api_safe_route
def user_card(user_id):
    user = db.session.get(UserDbTable, user_id)
    if user is None or not user.is_active or not _can_see_card(api_current_user.id, user_id):
        return make_response(jsonify({"status": "error", "message": "not_found"}), 404)
    return jsonify(
        {
            "user": {
                "userId": user.id,
                "userName": compose_display_name(
                    user.first_name, user.second_name, fallback=user.full_name or user.first_name
                ),
                "userPic": user.user_pic,
                "email": user.email,
                "aboutMe": user.about_me or "",
                "companyName": getattr(getattr(user, "company", None), "name", None) or "",
            }
        }
    )


@api.route("/api/user_info", methods=["GET"])
@jwt_required()
@api_safe_route
def user_info():
    user = api_current_user

    last_seen_feature_release = int(getattr(user, "last_seen_feature_release", 0) or 0)
    finished_onboarding = bool(getattr(user, "finished_onboarding", False))
    subscription = get_user_subscription_summary(user.id)

    return jsonify(
        {
            "id": user.id,
            "firstName": user.first_name,
            "secondName": getattr(user, "second_name", None),
            "fullName": compose_display_name(
                user.first_name,
                getattr(user, "second_name", None),
                fallback=user.full_name or user.first_name,
            ),
            "aboutMe": user.about_me or "",
            "companyId": getattr(user, "company_id", None),
            "companyName": getattr(getattr(user, "company", None), "name", None) or "",
            "userPic": user.user_pic,
            "email": user.email,
            "deleted": not bool(getattr(user, "is_active", True)) and bool(user.user_pic and "deleted.svg" in user.user_pic),
            "isActive": bool(getattr(user, "is_active", True)),
            "is_active": bool(getattr(user, "is_active", True)),
            "emailVerified": bool(getattr(user, "email_verified", False)),
            "email_verified": bool(getattr(user, "email_verified", False)),
            "registrationDate": user.registration_date,
            "theme": user.theme,
            "language": user.language,
            "finishedOnboarding": finished_onboarding,
            "finished_onboarding": finished_onboarding,
            "lastSeenFeatureRelease": last_seen_feature_release,
            "last_seen_feature_release": last_seen_feature_release,
            "hasProAccess": subscription["access_open"],
            "subscription": subscription,
        }
    )


@api.route("/api/search_people", methods=["GET"])
@jwt_required()
@api_safe_route
def search_people():
    query = " ".join((request.args.get("q") or "").strip().split())
    if len(query) < 2 or len(query) > 100:
        return make_response(jsonify({"users": []}), 200)
    from .search_routes import _search_people

    return make_response(jsonify({"users": _search_people(query)}), 200)

@api.route("/api/load_notifications_for_project_list")
@jwt_required()
@api_safe_route
def load_notifications_for_project_list():
    # change_ntfc — из task-link; messageNtfc по проекту — из chat-link.
    notifications = {}
    for project_id_val, change_sum in (
        db.session.query(
            UserTaskLinkDbTable.project_id,
            func.sum(UserTaskLinkDbTable.change_ntfc),
        )
        .filter_by(user_id=api_current_user.id)
        .group_by(UserTaskLinkDbTable.project_id)
        .all()
    ):
        notifications[str(project_id_val)] = {"messageNtfc": 0, "changeNtfc": change_sum}

    for project_id_val, msg_sum in (
        db.session.query(
            ChatDbTable.project_id,
            func.sum(UserChatLinkDbTable.message_ntfc),
        )
        .join(ChatDbTable, ChatDbTable.id == UserChatLinkDbTable.chat_id)
        .filter(
            UserChatLinkDbTable.user_id == api_current_user.id,
            ChatDbTable.project_id.isnot(None),
        )
        .group_by(ChatDbTable.project_id)
        .all()
    ):
        key = str(project_id_val)
        entry = notifications.setdefault(key, {"messageNtfc": 0, "changeNtfc": 0})
        entry["messageNtfc"] = int(msg_sum or 0)

    direct_message_ntfc = (
        db.session.query(func.sum(UserChatLinkDbTable.message_ntfc))
        .join(ChatDbTable, ChatDbTable.id == UserChatLinkDbTable.chat_id)
        .filter(
            UserChatLinkDbTable.user_id == api_current_user.id,
            ChatDbTable.chat_kind == "direct",
            ChatDbTable.deleted.is_(False),
        )
        .scalar()
        or 0
    )
    if int(direct_message_ntfc or 0) > 0:
        notifications["direct"] = {"messageNtfc": int(direct_message_ntfc or 0), "changeNtfc": 0}

    response = {"allNotifications": notifications}
    return make_response(jsonify(response), 200)

@api.route("/api/clear_all_notifications_on_desk", methods = ["POST"])
@jwt_required()
@api_safe_route
def clear_all_notifications_on_desk():
    rqst = request.json
    try:
        project_id = int(rqst["projectId"])
    except:
        return make_response("Access error", 400)

    # message_ntfc на task-link удалён (непрочитанное живёт в chat-link); сбрасываем
    # только просмотр изменений по проекту.
    UserTaskLinkDbTable.query.filter_by(project_id = project_id, user_id = api_current_user.id).update({"change_ntfc": 0})
    db.session.commit()
    return make_response("Все уведомления прочитаны", 200)

@api.route("/api/update_user_profile", methods=["POST"])
@jwt_required()
@api_safe_route
def update_user_profile():
    rqst = request.json or {}

    updates = {}

    first_name = normalize_name_part(rqst.get("firstName", rqst.get("first_name")))
    second_name = normalize_name_part(rqst.get("secondName", rqst.get("second_name")))
    if not first_name or not second_name:
        return make_response("First and last name are required", 400)

    updates[UserDbTable.first_name] = first_name
    updates[UserDbTable.second_name] = second_name
    # Transitional DB compatibility for old consumers; this is no longer the
    # source of truth and can be removed with the legacy column.
    updates[UserDbTable.full_name] = f"{first_name} {second_name}"

    if "aboutMe" in rqst or "about_me" in rqst:
        about_me = str(rqst.get("aboutMe", rqst.get("about_me", "")) or "").strip()
        if len(about_me) > 2000:
            return make_response("Description must be 2,000 characters or fewer", 400)
        updates[UserDbTable.about_me] = about_me

    if not updates:
        return make_response("Input data Error", 400)

    try:
        UserDbTable.query.filter_by(id=api_current_user.id).update(updates)
        db.session.commit()
    except Exception:
        db.session.rollback()
        return make_response("A database uniqueness constraint was violated", 400)

    user = UserDbTable.query.filter_by(id=api_current_user.id).first()

    # Return updated names for easier frontend sync
    return make_response(
        jsonify(
            {
                "message": "Данные сохранены",
                "fullName": compose_display_name(
                    user.first_name if user else None,
                    getattr(user, "second_name", None) if user else None,
                    fallback=user.full_name if user else None,
                ),
                "firstName": user.first_name if user else None,
                "secondName": getattr(user, "second_name", None) if user else None,
                "aboutMe": (user.about_me or "") if user else "",
                "companyId": getattr(user, "company_id", None) if user else None,
                "companyName": (getattr(getattr(user, "company", None), "name", None) or "") if user else "",
            }
        ),
        200,
    )

@api.route("/api/update_theme", methods=["POST"])
@jwt_required()
@api_safe_route
def update_theme():
    rqst = request.json or {}
    theme = (rqst.get("theme") or "").strip().lower()
    if theme not in {"light", "dark", "system"}:
        return make_response(jsonify({"message": "Invalid theme"}), 400)

    UserDbTable.query.filter_by(id=api_current_user.id).update(
        {UserDbTable.theme: theme}
    )
    db.session.commit()

    return make_response(jsonify({"message": "Theme updated", "theme": theme}), 200)

@api.route("/api/update_language", methods=["POST"])
@jwt_required()
@api_safe_route
def update_language():
    rqst = request.json or {}
    language = (rqst.get("language") or "").strip().lower()
    if language not in SUPPORTED_USER_LANGUAGES:
        return make_response(jsonify({"message": "Invalid language"}), 400)

    UserDbTable.query.filter_by(id=api_current_user.id).update(
        {UserDbTable.language: language}
    )
    db.session.commit()

    return make_response(jsonify({"message": "Language updated", "language": language}), 200)

@api.route("/api/load_notification_settings", methods=["GET"])
@jwt_required()
@api_safe_route
def load_notification_settings():
    user = UserDbTable.query.filter_by(id=api_current_user.id).first()
    result = {
        # Рабочие уведомления: задачи, встречи, звонки.
        "mailNotification": bool(user.mail_notification),
        "pushNotification": bool(getattr(user, "push_notifications", False)),
        # Личные уведомления: личные и групповые чаты.
        "privateMailNotification": bool(getattr(user, "private_mail_notification", True)),
        "privatePushNotification": bool(getattr(user, "private_push_notifications", False)),
    }
    return make_response(jsonify(result), 200)

@api.route("/api/update_notification_settings", methods=["POST"])
@jwt_required()
@api_safe_route
def update_notification_settings():
    rqst = request.json or {}
    try:
        notification_channel = rqst["notificationChannel"]
        notification_status = bool(rqst["notificationStatus"])
    except Exception:
        return make_response("Input data Error", 400)

    channel_columns = {
        "mail": "mail_notification",
        "push": "push_notifications",
        "private_mail": "private_mail_notification",
        "private_push": "private_push_notifications",
    }
    if notification_channel not in channel_columns:
        return make_response("Input data Error", 400)

    user_query = UserDbTable.query.filter_by(id=api_current_user.id)
    user_query.update({channel_columns[notification_channel]: notification_status})

    db.session.commit()

    return make_response(jsonify({"message": "Данные сохранены"}), 200)


@api.route("/api/register_push_token", methods=["POST"])
@jwt_required()
@api_safe_route
def register_push_token():
    rqst = request.json or {}
    token = str(rqst.get("token") or "").strip()
    platform = str(rqst.get("platform") or "unknown").strip().lower()
    device_id = str(rqst.get("deviceId") or "").strip()
    browser = rqst.get("browser") or "branzy_app"
    device_kind = rqst.get("device_kind") or "mobile"

    if not token or len(token) > 4096:
        return make_response("Input data Error", 400)

    user = UserDbTable.query.filter_by(id=api_current_user.id).first()
    if user is None:
        return make_response("User not found", 404)

    _upsert_app_token(
        user_id=user.id,
        token_value=token,
        platform=platform,
        device_id=device_id,
        browser=browser,
        device_kind=device_kind,
    )
    db.session.commit()

    return make_response(
        jsonify(
            {
                "status": "ok",
                "registeredTokens": _count_active_app_tokens(user.id),
            }
        ),
        200,
    )


@api.route("/api/unregister_push_token", methods=["POST"])
@jwt_required()
@api_safe_route
def unregister_push_token():
    rqst = request.json or {}
    token = str(rqst.get("token") or "").strip()
    platform = str(rqst.get("platform") or "unknown").strip().lower()
    device_id = str(rqst.get("deviceId") or "").strip()

    if not token and not device_id:
        return make_response("Input data Error", 400)

    user = UserDbTable.query.filter_by(id=api_current_user.id).first()
    if user is None:
        return make_response("User not found", 404)

    token_query = TokensDbTable.query.filter(
        TokensDbTable.user_id == user.id,
        TokensDbTable.token_type == "app",
        TokensDbTable.is_active == True,
    )
    if token:
        token_query = token_query.filter(TokensDbTable.token_value == token)
    if device_id:
        token_query = token_query.filter(TokensDbTable.device_id == device_id)
    normalized_platform = _normalize_platform(platform)
    if device_id and normalized_platform != "unknown":
        token_query = token_query.filter(TokensDbTable.platform == normalized_platform)

    matched_rows = token_query.all()
    for item in matched_rows:
        item.is_active = False
        item.revoked_at = datetime.utcnow()

    db.session.commit()

    return make_response(
        jsonify(
            {
                "status": "ok",
                "registeredTokens": _count_active_app_tokens(user.id),
            }
        ),
        200,
    )

@api.route("/api/update_user_pic", methods=["POST"])
@jwt_required()
@api_safe_route
def update_user_pic():
    if "userPic" not in request.files:
        return make_response("Failed to update image", 400)

    user_pic = request.files["userPic"]
    if user_pic.filename == "":
        return make_response("Failed to update image", 400)

    cropped_pil_image = crop_image(user_pic, 400)

    file_ext = os.path.splitext(user_pic.filename)[1]

    user_pic_id = str(uuid.uuid4())
    final_user_pic_name = user_pic_id + file_ext

    cropped_pil_image.save(
        os.path.join(current_app.config["USERPIC_FOLDER"], final_user_pic_name)
    )
    internet_path = (
        current_app.config["INTERNET_ACCESS_USERPIC_FOLDER"] +"/"+ final_user_pic_name
    )
    UserDbTable.query.filter_by(id=api_current_user.id).update(
        {UserDbTable.user_pic: internet_path}
    )
    db.session.commit()
    user = UserDbTable.query.filter_by(id=api_current_user.id).first()
    return make_response(
        jsonify(
            {
                "message": "Картинка загружена",
                "imgPath": internet_path,
            }
        ),
        200,
    )

@api.route("/api/presence", methods=["GET"])
@jwt_required()
@api_safe_route
def get_presence():
    """Снапшот онлайн-статусов для набора userId.
    Запрос:  GET /api/presence?ids=1,2,3
    Ответ:   { "1": {"online": true, "lastSeen": null},
               "2": {"online": false, "lastSeen": 1717000000} }
    """
    from services.presence_store import get_presence_store

    raw = request.args.get("ids", "") or ""
    ids = []
    for chunk in raw.split(","):
        chunk = chunk.strip()
        if chunk.isdigit():
            ids.append(int(chunk))
    ids = list(dict.fromkeys(ids))[:500]  # дедуп + разумный предел

    if not ids:
        return make_response(jsonify({}), 200)

    store = get_presence_store()
    if store is None:
        # presence недоступен — деградируем мягко: все "неизвестны" = offline
        return make_response(
            jsonify({str(u): {"online": False, "lastSeen": None} for u in ids}),
            200,
        )

    online = store.filter_online(ids)
    offline_ids = [u for u in ids if not online.get(u)]
    last_seen = store.last_seen(offline_ids) if offline_ids else {}

    result = {}
    for u in ids:
        is_on = bool(online.get(u))
        result[str(u)] = {
            "online": is_on,
            "lastSeen": None if is_on else last_seen.get(u),
        }
    return make_response(jsonify(result), 200)
