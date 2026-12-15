"""SCIM 2.0 server for company identity providers (Microsoft Entra ID, Okta).

Base URL for the IdP: ``https://branzy.app/api/scim/v2`` with the company's
bearer token (issued by ``issue_scim_token.py``). The token only ever reaches
users that belong to its own company; accounts that exist outside it are never
adopted or touched (until domain verification exists).
"""

import json
import re
from functools import wraps

from sqlalchemy import or_
from flask import current_app, g, make_response, request, url_for

from db_config.config import db, CompanyDbTable, UserDbTable, UserCompanyLinkDbTable
from services.account_blocking import block_user, disconnect_blocked_user
from services.licenses import LicenseStateError, assign_available_seat
from services.scim import (
    ScimError,
    apply_active,
    authenticate_bearer,
    company_license,
    extract_email,
    extract_language,
    extract_names,
    has_free_seat,
    parse_active,
    user_in_scope,
)
from services.user_name import compose_display_name
from . import api

USER_SCHEMA = "urn:ietf:params:scim:schemas:core:2.0:User"
LIST_SCHEMA = "urn:ietf:params:scim:api:messages:2.0:ListResponse"
ERROR_SCHEMA = "urn:ietf:params:scim:api:messages:2.0:Error"
MAX_PAGE_SIZE = 100
_FILTER_RE = re.compile(r'^\s*(userName|emails\.value)\s+eq\s+"([^"]*)"\s*$', re.IGNORECASE)


def _scim_response(payload, status=200):
    response = make_response(json.dumps(payload), status)
    response.headers["Content-Type"] = "application/scim+json"
    return response


def _scim_error(status, detail, scim_type=None):
    body = {"schemas": [ERROR_SCHEMA], "status": str(status), "detail": detail}
    if scim_type:
        body["scimType"] = scim_type
    return _scim_response(body, status)


def scim_route(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        company = authenticate_bearer(request.headers.get("Authorization"))
        if company is None:
            return _scim_error(401, "Invalid or revoked SCIM token")
        g.scim_company_id = company.id
        try:
            return fn(*args, **kwargs)
        except ScimError as error:
            db.session.rollback()
            return _scim_error(error.status, error.detail, error.scim_type)
        except Exception:
            db.session.rollback()
            current_app.logger.exception("SCIM request failed: %s %s", request.method, request.path)
            return _scim_error(500, "Internal error")

    return wrapper


def _resource(user):
    return {
        "schemas": [USER_SCHEMA],
        "id": str(user.id),
        "userName": user.email or "",
        "name": {
            "givenName": user.first_name or "",
            "familyName": user.second_name or "",
            "formatted": user.full_name or "",
        },
        "displayName": user.full_name or "",
        "emails": [{"value": user.email or "", "type": "work", "primary": True}],
        "active": bool(user.is_active),
        "meta": {
            "resourceType": "User",
            "location": url_for("api.scim_get_user", user_id=user.id, _external=True),
        },
    }


def _scoped_user(user_id):
    user = UserDbTable.query.filter_by(id=user_id).with_for_update().first()
    if not user_in_scope(user, g.scim_company_id):
        raise ScimError(404, "User not found")
    if UserCompanyLinkDbTable.query.filter_by(user_id=user.id).count() > 1:
        raise ScimError(409, "SCIM cannot modify an account that belongs to multiple companies")
    return user


def _body():
    body = request.get_json(force=True, silent=True)
    if not isinstance(body, dict):
        raise ScimError(400, "Request body must be a JSON object", "invalidSyntax")
    return body


def _update_profile(user, first, second, email):
    if first:
        user.first_name = first
        user.second_name = second or None
        user.full_name = compose_display_name(first, second, fallback=first)
    if email and email != user.email:
        taken = UserDbTable.query.filter(UserDbTable.email == email, UserDbTable.id != user.id).first()
        if taken:
            raise ScimError(409, "This email is already used by another account", "uniqueness")
        user.email = email
        user.email_verified = True


def _after_block(user, was_blocked):
    """Commit, then drop live sessions of a freshly blocked user."""
    db.session.commit()
    if was_blocked:
        disconnect_blocked_user(user.id)


@api.route("/api/scim/v2/ServiceProviderConfig", methods=["GET"])
@scim_route
def scim_service_provider_config():
    return _scim_response(
        {
            "schemas": ["urn:ietf:params:scim:schemas:core:2.0:ServiceProviderConfig"],
            "patch": {"supported": True},
            "bulk": {"supported": False, "maxOperations": 0, "maxPayloadSize": 0},
            "filter": {"supported": True, "maxResults": MAX_PAGE_SIZE},
            "changePassword": {"supported": False},
            "sort": {"supported": False},
            "etag": {"supported": False},
            "authenticationSchemes": [
                {"type": "oauthbearertoken", "name": "Bearer token", "description": "Company SCIM token"}
            ],
        }
    )


@api.route("/api/scim/v2/ResourceTypes", methods=["GET"])
@scim_route
def scim_resource_types():
    resources = [
        {
            "schemas": ["urn:ietf:params:scim:schemas:core:2.0:ResourceType"],
            "id": "User",
            "name": "User",
            "endpoint": "/Users",
            "schema": USER_SCHEMA,
        }
    ]
    return _scim_response(
        {"schemas": [LIST_SCHEMA], "totalResults": 1, "startIndex": 1, "itemsPerPage": 1, "Resources": resources}
    )


@api.route("/api/scim/v2/Schemas", methods=["GET"])
@scim_route
def scim_schemas():
    return _scim_response(
        {"schemas": [LIST_SCHEMA], "totalResults": 0, "startIndex": 1, "itemsPerPage": 0, "Resources": []}
    )


@api.route("/api/scim/v2/Users", methods=["GET"])
@scim_route
def scim_list_users():
    query = UserDbTable.query.join(UserCompanyLinkDbTable, UserCompanyLinkDbTable.user_id == UserDbTable.id).filter(
        UserCompanyLinkDbTable.company_id == g.scim_company_id,
        or_(UserDbTable.deactivated_reason.is_(None), UserDbTable.deactivated_reason != "deleted"),
    )
    raw_filter = request.args.get("filter")
    if raw_filter:
        match = _FILTER_RE.match(raw_filter)
        if not match:
            raise ScimError(400, "Only 'userName eq \"...\"' filters are supported", "invalidFilter")
        query = query.filter(UserDbTable.email == match.group(2).strip().lower())
    try:
        start_index = max(1, int(request.args.get("startIndex", 1)))
        count = min(MAX_PAGE_SIZE, max(0, int(request.args.get("count", MAX_PAGE_SIZE))))
    except ValueError:
        raise ScimError(400, "startIndex and count must be integers", "invalidValue")

    total = query.count()
    users = query.order_by(UserDbTable.id).offset(start_index - 1).limit(count).all()
    return _scim_response(
        {
            "schemas": [LIST_SCHEMA],
            "totalResults": total,
            "startIndex": start_index,
            "itemsPerPage": len(users),
            "Resources": [_resource(user) for user in users],
        }
    )


@api.route("/api/scim/v2/Users/<int:user_id>", methods=["GET"])
@scim_route
def scim_get_user(user_id):
    user = UserDbTable.query.filter_by(id=user_id).first()
    if not user_in_scope(user, g.scim_company_id):
        raise ScimError(404, "User not found")
    return _scim_response(_resource(user))


@api.route("/api/scim/v2/Users", methods=["POST"])
@scim_route
def scim_create_user():
    from routes.admin.admin_routes import (  # lazy: avoids an import cycle
        _create_user,
        publish_welcome_event,
    )

    body = _body()
    company_id = g.scim_company_id
    email = extract_email(body)
    first, second = extract_names(body, required=False)
    active = parse_active(body["active"]) if "active" in body else True

    existing = UserDbTable.query.filter_by(email=email).with_for_update().first()
    if existing:
        if not user_in_scope(existing, company_id):
            raise ScimError(
                409,
                "A user with this email already exists outside the company",
                "uniqueness",
            )
        if UserCompanyLinkDbTable.query.filter_by(user_id=existing.id).count() > 1:
            raise ScimError(409, "SCIM cannot modify an account that belongs to multiple companies")
        if existing.is_active:
            raise ScimError(409, "User already exists", "uniqueness")
        # Blocked earlier through SCIM: re-creating means "bring them back".
        _update_profile(existing, first, second, None)
        if active:
            apply_active(existing, True)
        db.session.commit()
        return _scim_response(_resource(existing), 201)

    company = db.session.get(CompanyDbTable, company_id)
    auto_seat = bool(company.scim_auto_assign_seat)
    license_row = company_license(company_id)
    # Seats are optional when auto-assignment is off: SCIM then only creates
    # people, and an administrator gives seats separately in People.
    if auto_seat and license_row is None:
        raise ScimError(403, "The company has no active subscription")
    if not first:
        raise ScimError(400, "name.givenName is required", "invalidValue")
    if auto_seat and active and not has_free_seat(license_row):
        raise ScimError(409, "No free seats left in the company subscription")

    user = _create_user(
        email,
        None,
        first_name=first,
        second_name=second,
        email_verified=True,
        company_id=company_id,
        language=extract_language(body),
        send_welcome=False,  # only once the user actually gets a seat, see below
    )
    try:
        user = UserDbTable.query.filter_by(id=user.id).with_for_update().first()
        if active and auto_seat:
            assign_available_seat(license_row.id, user_id=user.id, assigned_by_user_id=user.id)
        elif not active:
            block_user(user, "scim")
        db.session.commit()
        if active:
            publish_welcome_event(user.id, source="scim", language=extract_language(body))
    except (LicenseStateError, ScimError) as error:
        # Lost the race for the last seat: keep the account, but blocked, so a
        # retry from the IdP takes the "re-create a blocked user" path.
        db.session.rollback()
        user = UserDbTable.query.filter_by(id=user.id).with_for_update().first()
        block_user(user, "scim")
        db.session.commit()
        raise ScimError(409, str(error)) from error
    return _scim_response(_resource(user), 201)


def _patch_changes(operations):
    changes = {"active": None, "first": None, "second": None, "email": None}
    for operation in operations:
        if not isinstance(operation, dict):
            continue
        op = str(operation.get("op") or "").lower()
        if op not in {"add", "replace"}:
            continue  # "remove" and unknown attributes are ignored, as IdPs expect
        path = str(operation.get("path") or "").strip()
        value = operation.get("value")
        if not path and isinstance(value, dict):
            pairs = list(value.items())
        else:
            pairs = [(path, value)]
        for key, item in pairs:
            key = str(key)
            lowered = key.lower()
            if lowered == "active":
                changes["active"] = parse_active(item)
            elif lowered == "username" or lowered.startswith("emails"):
                candidate = item
                if isinstance(item, list) and item and isinstance(item[0], dict):
                    candidate = item[0].get("value")
                changes["email"] = extract_email({"userName": candidate})
            elif lowered == "name.givenname":
                changes["first"] = str(item or "").strip()[:50]
            elif lowered == "name.familyname":
                changes["second"] = str(item or "").strip()[:50]
            elif lowered == "name" and isinstance(item, dict):
                changes["first"] = str(item.get("givenName") or "").strip()[:50] or changes["first"]
                changes["second"] = str(item.get("familyName") or "").strip()[:50]
    return changes


@api.route("/api/scim/v2/Users/<int:user_id>", methods=["PATCH"])
@scim_route
def scim_patch_user(user_id):
    body = _body()
    user = _scoped_user(user_id)
    changes = _patch_changes(body.get("Operations") or [])
    if changes["first"] is not None or changes["email"]:
        first = changes["first"] or user.first_name
        second = changes["second"] if changes["second"] is not None else (user.second_name or "")
        _update_profile(user, first, second, changes["email"])
    was_blocked = False
    if changes["active"] is not None:
        was_blocked = apply_active(user, changes["active"]) and not changes["active"]
    _after_block(user, was_blocked)
    return _scim_response(_resource(user))


@api.route("/api/scim/v2/Users/<int:user_id>", methods=["PUT"])
@scim_route
def scim_replace_user(user_id):
    body = _body()
    user = _scoped_user(user_id)
    first, second = extract_names(body, required=False)
    email = None
    if body.get("userName") or body.get("emails"):
        email = extract_email(body)
    _update_profile(user, first, second, email)
    was_blocked = False
    if "active" in body:
        active = parse_active(body["active"])
        was_blocked = apply_active(user, active) and not active
    _after_block(user, was_blocked)
    return _scim_response(_resource(user))


@api.route("/api/scim/v2/Users/<int:user_id>", methods=["DELETE"])
@scim_route
def scim_delete_user(user_id):
    """Deprovisioning never deletes data: it blocks, so the user can come back."""
    user = _scoped_user(user_id)
    was_blocked = apply_active(user, False)
    _after_block(user, was_blocked)
    return make_response("", 204)
