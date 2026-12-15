from .api_routes import *

import logging

from sqlalchemy import func, or_

from db_config.config import (
    CompanyDbTable,
    CompanyInvitationDbTable,
    CompanyManagementDbTable,
    UserDbTable,
    UserCompanyLinkDbTable,
    db,
)

from ..rate_limit import (
    RateLimitRule,
    key_by_ip,
    key_by_json_email,
    key_by_jwt_user_and_json_email,
    rate_limited,
)
from ..sockets import socketio
from services.companies import (
    CompanyInvitationError,
    CompanyStateError,
    accept_invitation,
    add_admin,
    company_has_subscription,
    company_name_passes_moderation,
    create_company_for_user,
    create_invitation,
    decline_invitation,
    is_company_admin,
    is_company_member,
    company_membership,
    normalize_email,
    pending_invitations_query,
    remove_admin,
    remove_member,
    revoke_invitation,
    active_company_license,
    seats_by_user,
    update_member_profile,
)
from services.teams import teams_by_user
from .team_routes import emit_project_membership
from services.scim import ScimError, issue_scim_token, revoke_scim_token

"""Company как владелец team-подписки.

Компанию можно создать без подписки (POST /api/companies) либо она появляется
при первой покупке team-лицензии (routes/api/license_routes.py). Подписка
привязывается к уже существующей компании. Здесь — просмотр своей компании,
список людей и управление администраторами.
"""


def _company_error(message, status_code=400, code="invalid_request"):
    return make_response(jsonify({"error": code, "message": message}), status_code)


def _user_payload(user):
    return {
        "id": user.id,
        "email": user.email,
        "firstName": user.first_name,
        "secondName": user.second_name,
        "userPic": user.user_pic,
    }


def _admin_company_or_error(company_id):
    company = CompanyDbTable.query.filter_by(id=company_id).first()
    if not company or not is_company_admin(api_current_user.id, company_id):
        return None, _company_error("Company not found", 404, "company_not_found")
    return company, None


def _admins_payload(company_id):
    rows = (
        db.session.query(UserDbTable)
        .join(CompanyManagementDbTable, CompanyManagementDbTable.user_id == UserDbTable.id)
        .filter(CompanyManagementDbTable.company_id == company_id)
        .order_by(CompanyManagementDbTable.id)
        .all()
    )
    return [_user_payload(user) for user in rows]


def _seats_summary(company_id):
    """Seat totals of the company's subscription (administrators only)."""
    license_row = active_company_license(company_id)
    if license_row is None:
        return None
    return {
        "licenseId": license_row.id,
        "total": license_row.seats_count,
        "used": len(seats_by_user(company_id)),
    }


def _my_company_payload(company):
    is_admin = is_company_admin(api_current_user.id, company.id)
    return {
        "id": company.id,
        "name": company.name,
        "currentUserId": api_current_user.id,
        "isAdmin": is_admin,
        "admins": _admins_payload(company.id) if is_admin else None,
        "hasSubscription": company_has_subscription(company.id),
        "seats": _seats_summary(company.id) if is_admin else None,
        "scimAutoAssignSeat": bool(company.scim_auto_assign_seat) if is_admin else None,
    }


@api.route("/api/companies/mine", methods=["GET"])
@jwt_required()
@api_safe_route
def get_my_company():
    company = api_current_user.company
    if not company:
        return jsonify({"company": None})
    return jsonify({"company": _my_company_payload(company)})


@api.route("/api/companies/mine/all", methods=["GET"])
@jwt_required()
@api_safe_route
def list_my_companies():
    rows = (db.session.query(CompanyDbTable)
            .join(UserCompanyLinkDbTable, UserCompanyLinkDbTable.company_id == CompanyDbTable.id)
            .filter(UserCompanyLinkDbTable.user_id == api_current_user.id)
            .order_by(CompanyDbTable.name, CompanyDbTable.id).all())
    return jsonify({"companies": [{"id": row.id, "name": row.name} for row in rows]})


@api.route("/api/companies/mine/selection", methods=["POST"])
@jwt_required()
@api_safe_route
def select_my_company():
    payload = request.get_json(silent=True) or {}
    company_id = payload.get("companyId")
    if type(company_id) is not int:
        return _company_error("Invalid company", 400)
    user = UserDbTable.query.filter_by(id=api_current_user.id).with_for_update().one()
    membership = company_membership(user.id, company_id)
    if not membership:
        return _company_error("Company not found", 404, "company_not_found")
    user.company_id = company_id
    user.company_position = membership.position
    db.session.commit()
    return jsonify({"status": "ok"})


@api.route("/api/companies", methods=["POST"])
@jwt_required()
@api_safe_route
def create_my_company():
    """Create a company without any subscription; the caller becomes its admin."""
    payload = request.get_json(silent=True) or {}
    name = " ".join(str(payload.get("name") or "").split())
    if not name or len(name) > 255:
        return _company_error("Company name must contain 1-255 characters", 400, "company_name_invalid")
    if not company_name_passes_moderation(name):
        return _company_error("The company name looks inappropriate", 400, "company_name_rejected")
    try:
        company = create_company_for_user(name, api_current_user)
    except CompanyStateError as error:
        db.session.rollback()
        return _company_error(str(error), 409, "already_in_company")
    db.session.commit()
    return make_response(jsonify({"company": _my_company_payload(company)}), 201)


@api.route("/api/companies/mine/members", methods=["GET"])
@jwt_required()
@api_safe_route
def get_my_company_members():
    """People of the caller's company. Seat info is visible to administrators only.

    Without ``limit`` the whole company is returned (web). With ``limit`` the
    list is a page ordered by name: ``offset``, ``q`` (name, email, position)
    and ``userId`` narrow it, ``total`` and ``hasMore`` describe it.
    """
    company = api_current_user.company
    if not company:
        return _company_error("Company not found", 404, "company_not_found")
    is_admin = is_company_admin(api_current_user.id, company.id)
    query = (
        db.session.query(UserDbTable, UserCompanyLinkDbTable.position)
        .join(UserCompanyLinkDbTable, UserCompanyLinkDbTable.user_id == UserDbTable.id)
        .filter(UserCompanyLinkDbTable.company_id == company.id, UserDbTable.is_active.is_(True))
    )
    limit = request.args.get("limit", type=int)
    offset = max(0, request.args.get("offset", 0, type=int))
    total = None
    if limit is None:
        rows = query.order_by(UserDbTable.id).all()
    else:
        limit = min(max(1, limit), 100)
        for word in (request.args.get("q") or "")[:100].split():
            query = query.filter(or_(*(
                column.icontains(word, autoescape=True)
                for column in (
                    UserDbTable.first_name,
                    UserDbTable.second_name,
                    UserDbTable.email,
                    UserCompanyLinkDbTable.position,
                )
            )))
        user_id = request.args.get("userId", type=int)
        if user_id is not None:
            query = query.filter(UserDbTable.id == user_id)
        total = query.count()
        rows = (
            query.order_by(
                func.lower(func.coalesce(UserDbTable.first_name, UserDbTable.email)),
                func.lower(UserDbTable.second_name),
                UserDbTable.id,
            )
            .offset(offset)
            .limit(limit)
            .all()
        )
    admin_ids = {
        row.user_id for row in CompanyManagementDbTable.query.filter_by(company_id=company.id).all()
    }
    seats = seats_by_user(company.id) if is_admin else {}
    teams_of = teams_by_user(api_current_user)
    members = []
    for user, position in rows:
        item = _user_payload(user)
        item["isAdmin"] = user.id in admin_ids
        item["isOwner"] = user.id == company.created_by_user_id
        item["position"] = position
        item["teams"] = teams_of.get(user.id, [])
        if is_admin:
            seat = seats.get(user.id)
            item["hasSeat"] = seat is not None
            item["seat"] = (
                {"licenseId": seat[0], "seatNumber": seat[1], "isOwnerSeat": seat[2]} if seat else None
            )
        members.append(item)
    result = {"members": members, "isAdmin": is_admin}
    if total is not None:
        result.update(total=total, hasMore=offset + len(members) < total)
    return jsonify(result)


@api.route("/api/companies/<int:company_id>", methods=["PATCH"])
@jwt_required()
@api_safe_route
def rename_company(company_id):
    company, error = _admin_company_or_error(company_id)
    if error:
        return error
    payload = request.get_json(silent=True) or {}
    if "scimAutoAssignSeat" in payload:
        if not isinstance(payload["scimAutoAssignSeat"], bool):
            return _company_error("scimAutoAssignSeat must be a boolean")
        company.scim_auto_assign_seat = payload["scimAutoAssignSeat"]
    if "name" in payload or "scimAutoAssignSeat" not in payload:
        name = " ".join(str(payload.get("name") or "").split())
        if not name or len(name) > 255:
            return _company_error("Company name must contain 1-255 characters")
        if not company_name_passes_moderation(name):
            return _company_error("The company name looks inappropriate", 400, "company_name_rejected")
        company.name = name
    db.session.commit()
    return jsonify(
        {
            "company": {
                "id": company.id,
                "name": company.name,
                "scimAutoAssignSeat": bool(company.scim_auto_assign_seat),
            }
        }
    )


@api.route("/api/companies/<int:company_id>/admins", methods=["POST"])
@jwt_required()
@api_safe_route
def add_company_admin(company_id):
    _, error = _admin_company_or_error(company_id)
    if error:
        return error
    payload = request.get_json(silent=True) or {}
    try:
        user_id = int(payload.get("userId", payload.get("user_id")))
    except (TypeError, ValueError):
        return _company_error("userId must be a positive integer")
    user = UserDbTable.query.filter_by(id=user_id, is_active=True).first()
    # Admins are picked among the company's own members.
    if not user or not is_company_member(user.id, company_id):
        return _company_error("User is not a member of this company", 404, "user_not_found")
    try:
        add_admin(company_id, user.id, created_by_user_id=api_current_user.id)
    except CompanyStateError as error:
        return _company_error(str(error), 409, "company_state_conflict")
    db.session.commit()
    return make_response(jsonify({"admins": _admins_payload(company_id)}), 201)


@api.route("/api/companies/<int:company_id>/admins/<int:user_id>", methods=["DELETE"])
@jwt_required()
@api_safe_route
def remove_company_admin(company_id, user_id):
    _, error = _admin_company_or_error(company_id)
    if error:
        return error
    try:
        remove_admin(company_id, user_id)
    except CompanyStateError as error:
        return _company_error(str(error), 409, "company_state_conflict")
    db.session.commit()
    return jsonify({"admins": _admins_payload(company_id)})


def _members_payload(company_id):
    users = (
        UserDbTable.query.join(UserCompanyLinkDbTable, UserCompanyLinkDbTable.user_id == UserDbTable.id)
        .filter(UserCompanyLinkDbTable.company_id == company_id, UserDbTable.is_active.is_(True))
        .order_by(UserDbTable.id)
        .all()
    )
    return [_user_payload(user) for user in users]


@api.route("/api/companies/<int:company_id>", methods=["GET"])
@jwt_required()
@api_safe_route
def get_company(company_id):
    company, error = _admin_company_or_error(company_id)
    if error:
        return error
    return jsonify(
        {
            "company": {
                "id": company.id,
                "name": company.name,
                "admins": _admins_payload(company.id),
                "members": _members_payload(company.id),
            }
        }
    )


def _tokens_payload(company):
    """Company integration tokens. Only SCIM exists today; one per company."""
    tokens = []
    if company.scim_token_hash:
        tokens.append(
            {
                "type": "scim",
                "last4": company.scim_token_last4,
                "issuedAt": _timestamp(company.scim_token_issued_at),
                "lastUsedAt": _timestamp(company.scim_token_last_used_at),
            }
        )
    return tokens


def _timestamp(value):
    return value.isoformat() + "Z" if value is not None else None


def _scim_base_url():
    return request.host_url.rstrip("/") + "/api/scim/v2"


@api.route("/api/companies/<int:company_id>/tokens", methods=["GET"])
@jwt_required()
@api_safe_route
def list_company_tokens(company_id):
    company, error = _admin_company_or_error(company_id)
    if error:
        return error
    return jsonify({"tokens": _tokens_payload(company), "scimBaseUrl": _scim_base_url()})


@api.route("/api/companies/<int:company_id>/tokens", methods=["POST"])
@jwt_required()
@api_safe_route
def create_company_token(company_id):
    """Issue (or re-issue) a token; the plaintext is returned exactly once."""
    company, error = _admin_company_or_error(company_id)
    if error:
        return error
    payload = request.get_json(silent=True) or {}
    if payload.get("type") != "scim":
        return _company_error("Unsupported token type", 400, "unsupported_token_type")
    try:
        token = issue_scim_token(company.id)
    except ScimError as scim_error:
        db.session.rollback()
        return _company_error(scim_error.detail, scim_error.status)
    db.session.commit()
    return make_response(
        jsonify({"token": token, "tokens": _tokens_payload(company), "scimBaseUrl": _scim_base_url()}),
        201,
    )


@api.route("/api/companies/<int:company_id>/tokens/<token_type>", methods=["DELETE"])
@jwt_required()
@api_safe_route
def revoke_company_token(company_id, token_type):
    company, error = _admin_company_or_error(company_id)
    if error:
        return error
    if token_type != "scim":
        return _company_error("Unsupported token type", 400, "unsupported_token_type")
    revoke_scim_token(company.id)
    db.session.commit()
    return jsonify({"tokens": _tokens_payload(company)})


log = logging.getLogger(__name__)

MAX_ACCOUNTS_PER_REQUEST = 50

COMPANY_INVITE_REQUEST_RULES = [
    RateLimitRule(name="ip", limit=100, window_seconds=600, key_builder=key_by_ip()),
    RateLimitRule(name="target_email", limit=20, window_seconds=3600, key_builder=key_by_json_email("email")),
    RateLimitRule(
        name="inviter_target",
        limit=12,
        window_seconds=3600,
        key_builder=key_by_jwt_user_and_json_email("email"),
    ),
]

COMPANY_INVITEE_LOOKUP_REQUEST_RULES = [
    RateLimitRule(name="ip", limit=120, window_seconds=600, key_builder=key_by_ip()),
]

COMPANY_INVITATION_ACTION_REQUEST_RULES = [
    RateLimitRule(name="ip", limit=120, window_seconds=600, key_builder=key_by_ip()),
]

COMPANY_ACCOUNTS_REQUEST_RULES = [
    RateLimitRule(name="ip", limit=30, window_seconds=600, key_builder=key_by_ip()),
]


def _invitation_payload(invitation, company_name=None, inviter=None):
    payload = {
        "id": invitation.id,
        "companyId": invitation.company_id,
        "email": invitation.email,
        "createdAt": invitation.created_at.isoformat() if invitation.created_at else None,
        "expiresAt": invitation.expires_at.isoformat() if invitation.expires_at else None,
    }
    if company_name is not None:
        payload["companyName"] = company_name
    if inviter is not None:
        payload["inviterName"] = inviter.first_name or ""
    return payload


def _emit_company_invitation(email, invitation, company, inviter, action):
    """Push to the invitee's personal room if the account exists; an address
    without an account (or offline) picks the invitation up from /pending."""
    user = UserDbTable.query.filter(func.lower(UserDbTable.email) == normalize_email(email)).first()
    if user is None:
        return
    try:
        socketio.emit(
            "company_invitation",
            {
                "action": action,
                "id": invitation.id,
                "companyId": company.id,
                "companyName": company.name,
                "inviterName": inviter.first_name or "",
            },
            room=f"user_{user.id}",
        )
    except Exception:
        log.exception("Failed to emit company_invitation event")


@api.route("/api/companies/<int:company_id>/invitations", methods=["GET"])
@jwt_required()
@api_safe_route
def list_company_invitations(company_id):
    company, error = _admin_company_or_error(company_id)
    if error:
        return error
    rows = pending_invitations_query(company.id).order_by(CompanyInvitationDbTable.id.desc()).all()
    return jsonify({"invitations": [_invitation_payload(row) for row in rows]})


@api.route("/api/companies/<int:company_id>/invitations", methods=["POST"])
@jwt_required()
@rate_limited(scope="api.company_invitations.create", request_rules=COMPANY_INVITE_REQUEST_RULES)
@api_safe_route
def create_company_invitation(company_id):
    company, error = _admin_company_or_error(company_id)
    if error:
        return error
    payload = request.get_json(silent=True) or {}
    email = normalize_email(payload.get("email"))
    if not email or re.fullmatch(regexp_email, email) is None:
        return _company_error("Enter a valid email address", 400, "invalid_email")
    try:
        invitation, created = create_invitation(company.id, email, api_current_user.id)
    except CompanyInvitationError as error:
        db.session.rollback()
        return _company_error(str(error), error.status, "already_member")
    db.session.commit()
    _emit_company_invitation(email, invitation, company, api_current_user, "new" if created else "updated")
    from support_functions import _safe_kafka_send
    _safe_kafka_send("company-invite", {"email": email, "company_name": company.name,
        "inviter_name": api_current_user.first_name or ""})
    return make_response(
        jsonify({"invitation": _invitation_payload(invitation), "created": created}),
        201 if created else 200,
    )


@api.route("/api/companies/<int:company_id>/invitee_lookup", methods=["GET"])
@jwt_required()
@rate_limited(scope="api.company_invitee_lookup", request_rules=COMPANY_INVITEE_LOOKUP_REQUEST_RULES)
@api_safe_route
def lookup_company_invitee(company_id):
    """Превью человека по полному email перед приглашением.

    Только точное совпадение подтверждённого адреса и только для администратора
    компании: префиксный поиск позволил бы перебирать чужие адреса.
    """
    company, error = _admin_company_or_error(company_id)
    if error:
        return error
    email = normalize_email(request.args.get("email"))
    if not email or re.fullmatch(regexp_email, email) is None:
        return _company_error("Enter a valid email address", 400, "invalid_email")
    user = (
        UserDbTable.query
        .filter(func.lower(UserDbTable.email) == email)
        .filter(UserDbTable.email_verified.is_(True), UserDbTable.is_active.is_(True))
        .first()
    )
    if user is None:
        return jsonify({"found": False, "email": email})
    companies = (
        db.session.query(CompanyDbTable.id, CompanyDbTable.name)
        .join(UserCompanyLinkDbTable, UserCompanyLinkDbTable.company_id == CompanyDbTable.id)
        .filter(UserCompanyLinkDbTable.user_id == user.id)
        .order_by(CompanyDbTable.name)
        .all()
    )
    return jsonify({
        "found": True,
        "email": user.email,
        "user": {
            "id": user.id,
            "firstName": user.first_name or "",
            "secondName": user.second_name or "",
            "fullName": " ".join(part for part in (user.first_name, user.second_name) if part),
            "userPic": user.user_pic or None,
            "email": user.email,
        },
        "companies": [{"id": row.id, "name": row.name} for row in companies],
        "alreadyMember": any(row.id == company.id for row in companies),
        "alreadyInvited": pending_invitations_query(company.id, email).first() is not None,
    })


@api.route("/api/companies/<int:company_id>/invitations/<int:invitation_id>", methods=["DELETE"])
@jwt_required()
@api_safe_route
def revoke_company_invitation(company_id, invitation_id):
    company, error = _admin_company_or_error(company_id)
    if error:
        return error
    try:
        invitation = revoke_invitation(company.id, invitation_id)
    except CompanyInvitationError as error:
        db.session.rollback()
        return _company_error(str(error), error.status, "invitation_not_found")
    db.session.commit()
    _emit_company_invitation(invitation.email, invitation, company, api_current_user, "revoked")
    return jsonify({"revoked": invitation.id})


@api.route("/api/company_invitations/pending", methods=["GET"])
@jwt_required()
@api_safe_route
def get_pending_company_invitations():
    rows = pending_invitations_query(email=api_current_user.email).order_by(CompanyInvitationDbTable.id).all()
    result = []
    for row in rows:
        company = db.session.get(CompanyDbTable, row.company_id)
        if company is None:
            continue
        inviter = db.session.get(UserDbTable, row.invited_by_user_id)
        result.append(_invitation_payload(row, company_name=company.name, inviter=inviter))
    return jsonify(result)


@api.route("/api/company_invitations/<int:invitation_id>/accept", methods=["POST"])
@jwt_required()
@rate_limited(scope="api.company_invitations.accept", request_rules=COMPANY_INVITATION_ACTION_REQUEST_RULES)
@api_safe_route
def accept_company_invitation(invitation_id):
    try:
        user = UserDbTable.query.filter_by(id=api_current_user.id).with_for_update().one()
        invitation = accept_invitation(invitation_id, user)
    except CompanyInvitationError as error:
        db.session.rollback()
        return _company_error(str(error), error.status, "invitation_unavailable")
    except CompanyStateError as error:
        db.session.rollback()
        return _company_error(str(error), 409, "already_in_company")
    db.session.commit()
    return jsonify({"status": "ok", "companyId": invitation.company_id})


@api.route("/api/company_invitations/<int:invitation_id>/decline", methods=["POST"])
@jwt_required()
@rate_limited(scope="api.company_invitations.decline", request_rules=COMPANY_INVITATION_ACTION_REQUEST_RULES)
@api_safe_route
def decline_company_invitation(invitation_id):
    try:
        decline_invitation(invitation_id, api_current_user)
    except CompanyInvitationError as error:
        db.session.rollback()
        return _company_error(str(error), error.status, "invitation_unavailable")
    db.session.commit()
    return jsonify({"status": "ok"})


@api.route("/api/companies/<int:company_id>/accounts", methods=["POST"])
@jwt_required()
@rate_limited(scope="api.company_accounts.create", request_rules=COMPANY_ACCOUNTS_REQUEST_RULES)
@api_safe_route
def create_company_accounts(company_id):
    """Create accounts inside the company: one or many in a single call.

    Accounts have no password: the person signs in with a code sent to the
    email. No seat is given: seats are assigned separately.
    """
    from routes.admin.admin_routes import _create_user, publish_welcome_event  # lazy: avoids an import cycle

    company, error = _admin_company_or_error(company_id)
    if error:
        return error
    payload = request.get_json(silent=True) or {}
    items = payload.get("accounts")
    if not isinstance(items, list) or not items:
        return _company_error("accounts must be a non-empty list", 400, "invalid_request")
    if len(items) > MAX_ACCOUNTS_PER_REQUEST:
        return _company_error(
            "At most %d accounts per request" % MAX_ACCOUNTS_PER_REQUEST, 400, "too_many_accounts"
        )

    results = []
    seen = set()
    for item in items:
        item = item if isinstance(item, dict) else {}
        email = normalize_email(item.get("email"))
        first = " ".join(str(item.get("firstName") or "").split())
        second = " ".join(str(item.get("secondName") or "").split())
        row = {"email": email}
        if not email or re.fullmatch(regexp_email, email) is None:
            row.update(ok=False, error="invalid_email")
        elif not first:
            row.update(ok=False, error="first_name_required")
        elif email in seen:
            row.update(ok=False, error="duplicate_in_request")
        elif UserDbTable.query.filter(func.lower(UserDbTable.email) == email).first():
            # Existing account: it cannot be created again; invite it instead.
            row.update(ok=False, error="email_taken")
        else:
            seen.add(email)
            try:
                user = _create_user(
                    email,
                    None,
                    first_name=first,
                    second_name=second or None,
                    email_verified=True,
                    company_id=company.id,
                    language=item.get("language"),
                    send_welcome=False,
                )
                publish_welcome_event(user.id, source="scim", language=item.get("language"))
                row.update(ok=True, user=_user_payload(user))
            except Exception:
                db.session.rollback()
                log.exception("Failed to create company account for %s", email)
                row.update(ok=False, error="create_failed")
        results.append(row)
    return make_response(jsonify({"results": results}), 201 if any(r["ok"] for r in results) else 200)


def _member_or_error(company, user_id):
    user = (UserDbTable.query.join(UserCompanyLinkDbTable, UserCompanyLinkDbTable.user_id == UserDbTable.id)
            .filter(UserDbTable.id == user_id, UserCompanyLinkDbTable.company_id == company.id)
            .with_for_update(of=UserDbTable).first())
    if user is None:
        return None, _company_error("Member not found", 404, "member_not_found")
    return user, None


@api.route("/api/companies/<int:company_id>/members/<int:user_id>", methods=["PATCH"])
@jwt_required()
@api_safe_route
def update_company_member(company_id, user_id):
    """Position of a member: set by company administrators."""
    company, error = _admin_company_or_error(company_id)
    if error:
        return error
    user, error = _member_or_error(company, user_id)
    if error:
        return error
    payload = request.get_json(silent=True) or {}
    try:
        position = update_member_profile(
            company.id,
            user,
            position=payload.get("position", company_membership(user.id, company.id).position),
        )
    except CompanyStateError as exc:
        db.session.rollback()
        return _company_error(str(exc), 400, "invalid_request")
    db.session.commit()
    return jsonify({"member": {"id": user.id, "position": position}})


@api.route("/api/companies/<int:company_id>/members/<int:user_id>", methods=["DELETE"])
@jwt_required()
@api_safe_route
def remove_company_member(company_id, user_id):
    """Take a person out of the company. The account and its data stay."""
    company, error = _admin_company_or_error(company_id)
    if error:
        return error
    user, error = _member_or_error(company, user_id)
    if error:
        return error
    try:
        remove_member(company.id, user)
    except CompanyStateError as exc:
        db.session.rollback()
        return _company_error(str(exc), 409, "cannot_remove_member")
    db.session.commit()
    emit_project_membership()
    return jsonify({"removed": user_id})


@api.route("/api/companies/mine/membership", methods=["DELETE"])
@jwt_required()
@api_safe_route
def leave_my_company():
    """A member leaves their own company."""
    company = api_current_user.company
    if not company:
        return _company_error("Company not found", 404, "company_not_found")
    user = UserDbTable.query.filter_by(id=api_current_user.id).with_for_update().first()
    try:
        remove_member(company.id, user)
    except CompanyStateError as exc:
        db.session.rollback()
        return _company_error(str(exc), 409, "cannot_leave_company")
    db.session.commit()
    emit_project_membership()
    return jsonify({"left": company.id})
