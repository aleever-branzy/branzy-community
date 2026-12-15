import os
from flask import (
    Blueprint,
    make_response,
    jsonify,
    request,
    current_app,
)
from kafka import KafkaProducer
from services.user_languages import SUPPORTED_USER_LANGUAGES

from google.oauth2 import id_token
from google.auth.transport import requests as google_requests
import jwt

from db_config.config import db, UserDbTable
from auth_connectors.auth_google import Auth
from functools import wraps
import json
import hashlib

from werkzeug.security import generate_password_hash, check_password_hash

from requests.exceptions import RequestException
from sqlalchemy import func
from sqlalchemy.exc import SQLAlchemyError
from datetime import datetime, timedelta

from flask_jwt_extended import (
    create_access_token,
    create_refresh_token,
    unset_jwt_cookies,
    jwt_required,
    get_jwt_identity,
    set_access_cookies,
    set_refresh_cookies,
)
from flask_jwt_extended import current_user as api_current_user
from validate_email import validate_email
from services.email_verification import (
    EmailCodeError, normalize_email, consume_signup_proof,
    request_signup_code, verify_signup_code,
    request_profile_code, verify_profile_code,
    request_login_code, verify_login_code, invalidate_login_code,
    RESEND_SECONDS, CODE_LIFETIME_SECONDS,
)
from services.project_creator import (
    create_project_for_user,
    my_tasks_project_name,
)
from services.dicebear_pictures import create_user_avatar
from services.user_name import (
    compose_display_name,
    normalize_name_part,
    split_legacy_full_name,
)
from ..rate_limit import (
    RateLimitRule,
    key_by_ip,
    key_by_ip_and_json_email,
    key_by_json_email,
    key_by_json_string,
    rate_limited,
)


administrator = Blueprint("administrator", __name__, template_folder="templates")

# Kafka продюсер (как было)
kafka_producer = KafkaProducer(
    bootstrap_servers=os.environ.get("KAFKA_BOOTSTRAP_SERVERS", "localhost:9092").split(","),
    value_serializer=lambda x: json.dumps(x).encode("utf-8"),
)

# date_format, used in kafka events
kafka_date_format = "%d %b %Y %H:%M:%S"
LOGIN_REQUEST_RULES = [
    RateLimitRule(name="ip", limit=200, window_seconds=300, key_builder=key_by_ip()),
]
LOGIN_FAILURE_RULES = [
    RateLimitRule(name="ip", limit=60, window_seconds=300, key_builder=key_by_ip()),
    RateLimitRule(
        name="email",
        limit=12,
        window_seconds=900,
        key_builder=key_by_json_email("email"),
    ),
    RateLimitRule(
        name="ip_email",
        limit=6,
        window_seconds=900,
        key_builder=key_by_ip_and_json_email("email"),
    ),
]
LOGIN_SUCCESS_RESET_RULES = [
    RateLimitRule(
        name="ip_email",
        limit=6,
        window_seconds=900,
        key_builder=key_by_ip_and_json_email("email"),
    ),
]

SIGNUP_REQUEST_RULES = [
    RateLimitRule(name="ip", limit=30, window_seconds=600, key_builder=key_by_ip()),
    RateLimitRule(
        name="email",
        limit=8,
        window_seconds=3600,
        key_builder=key_by_json_email("email"),
    ),
    RateLimitRule(
        name="ip_email",
        limit=5,
        window_seconds=3600,
        key_builder=key_by_ip_and_json_email("email"),
    ),
]

LOGIN_WITH_GOOGLE_REQUEST_RULES = [
    RateLimitRule(name="ip", limit=120, window_seconds=600, key_builder=key_by_ip()),
    RateLimitRule(
        name="google_token",
        limit=40,
        window_seconds=900,
        key_builder=key_by_json_string("googleToken"),
    ),
]

LOGIN_WITH_APPLE_REQUEST_RULES = [
    RateLimitRule(name="ip", limit=120, window_seconds=600, key_builder=key_by_ip()),
    RateLimitRule(
        name="apple_token",
        limit=40,
        window_seconds=900,
        key_builder=key_by_json_string("identityToken"),
    ),
]

_APPLE_JWK_CLIENTS = {}
EMAIL_CODE_SEND_RULES = [
    RateLimitRule(name="ip", limit=30, window_seconds=3600, key_builder=key_by_ip()),
    RateLimitRule(name="email", limit=8, window_seconds=3600, key_builder=key_by_json_email("email")),
]
EMAIL_CODE_VERIFY_RULES = [
    RateLimitRule(name="ip", limit=60, window_seconds=600, key_builder=key_by_ip()),
]


def _normalize_client_mode(raw_mode):
    mode = str(raw_mode or "").strip().lower()
    if mode in {"app", "mobile", "native"}:
        return "app"
    return "web"


def _resolve_auth_client_mode():
    # web по умолчанию; app включается только явным признаком в запросе.
    candidates = [
        request.headers.get("X-Auth-Client"),
        request.headers.get("X-Client-Type"),
        request.args.get("auth_client"),
        request.args.get("client_type"),
        request.args.get("auth_mode"),
    ]

    payload = request.get_json(silent=True)
    if isinstance(payload, dict):
        candidates.extend(
            [
                payload.get("authClient"),
                payload.get("auth_client"),
                payload.get("clientType"),
                payload.get("client_type"),
                payload.get("authMode"),
                payload.get("auth_mode"),
            ]
        )

    for raw_mode in candidates:
        normalized_mode = _normalize_client_mode(raw_mode)
        if normalized_mode == "app":
            return normalized_mode

    return "web"


def _verify_apple_identity_token(identity_token: str):
    apple_config = current_app.config["APPLE_AUTH_DATA"]
    keys_url = apple_config["keys_url"]
    jwk_client = _APPLE_JWK_CLIENTS.get(keys_url)
    if jwk_client is None:
        jwk_client = jwt.PyJWKClient(keys_url)
        _APPLE_JWK_CLIENTS[keys_url] = jwk_client

    signing_key = jwk_client.get_signing_key_from_jwt(identity_token)
    return jwt.decode(
        identity_token,
        signing_key.key,
        algorithms=["RS256"],
        audience=apple_config["client_id"],
        issuer=apple_config["issuer"],
    )


def _normalize_user_name(raw_name):
    name = str(raw_name or "").strip()
    if not name or len(name) > 100:
        return None
    return name


def _requested_name_parts(payload, *, allow_legacy=True):
    """Read the two-field contract, with a temporary legacy fallback."""
    has_new_fields = any(
        field in payload
        for field in ("firstName", "first_name", "secondName", "second_name")
    )
    if has_new_fields:
        return (
            normalize_name_part(payload.get("firstName", payload.get("first_name"))),
            normalize_name_part(payload.get("secondName", payload.get("second_name"))),
        )

    if not allow_legacy:
        return "", ""
    return split_legacy_full_name(payload.get("fullName", payload.get("name")))


def _requested_language(payload):
    """Язык, который клиент уже определил (i18n на фронте) в момент регистрации."""
    value = str((payload or {}).get("language") or "").strip().lower()
    return value if value in SUPPORTED_USER_LANGUAGES else None


def publish_welcome_event(user_id, source="signup", language=None):
    """Письмо «Добро пожаловать в Branzy!». source: signup | scim.

    Приветствие носит информационный характер, поэтому сбой Kafka не должен
    ломать регистрацию. Владение адресом к этому моменту уже проверено.

    language — язык, явно выбранный при регистрации (en/ru) или None. В
    users.language пустой выбор превращается в server_default "ru", так что по
    колонке его не отличить от выбора русского: письму язык едет в событии.
    """
    try:
        kafka_producer.send("welcome-new-user", value={
            "user_id": user_id,
            "source": source,
            "language": language,
            "timestamp": datetime.now().strftime(kafka_date_format),
        })
    except Exception:
        current_app.logger.exception("Unable to publish welcome event for user_id=%s", user_id)


def _create_user(
    email,
    password=None,
    first_name=None,
    second_name=None,
    full_name=None,
    email_verified=False,
    language=None,
    company_id=None,
    send_welcome=True,
    welcome_source="signup",
):
    # Единственное место, где заводится пользователь: адрес нормализуем здесь,
    # чтобы приглашения (они живут по email) потом сходились по точному равенству.
    email = str(email or "").strip().lower()

    if first_name is None and second_name is None:
        first_name, second_name = split_legacy_full_name(full_name)
    first_name = normalize_name_part(first_name)
    second_name = normalize_name_part(second_name)
    legacy_full_name = _normalize_user_name(full_name)
    display_name = compose_display_name(first_name, second_name, fallback=legacy_full_name)
    if not display_name or not first_name:
        raise ValueError("User name is required")

    # user_pic формируем сразу; сам файл — best-effort
    picture_internet_path = create_user_avatar(
        hashlib.sha256(email.encode("utf-8")).hexdigest()[:24]
    )

    normalized_language = language if language in SUPPORTED_USER_LANGUAGES else None

    user_item = None

    try:
        user_item = UserDbTable(
            email=email,
            first_name=first_name,
            second_name=second_name or None,
            full_name=display_name,
            password=password,
            registration_date=datetime.today(),
            user_pic=picture_internet_path,
            email_verified=bool(email_verified),
            theme="dark",
            # Не передаём language=None: иначе SQLAlchemy вставит NULL вместо
            # server_default="ru" колонки.
            **({"language": normalized_language} if normalized_language else {}),
            **({"company_id": company_id} if company_id else {}),
        )
        db.session.add(user_item)
        db.session.flush()

        if company_id:
            from services.companies import attach_user
            attach_user(user_item, company_id)

        my_tasks_project = create_project_for_user(
            user_id=user_item.id,
            name=my_tasks_project_name(normalized_language),
            is_my_tasks=True,
            language=normalized_language,
        )

        db.session.commit()
        my_tasks_project_id = my_tasks_project.id

    except SQLAlchemyError as e:
        db.session.rollback()
        current_app.logger.exception("DB error during create_user for %s: %s", email, e)
        # пробрасываем наверх — это реально фатально (пользователь не создан)
        raise

    except Exception as e:
        db.session.rollback()
        current_app.logger.exception("Unexpected error during create_user for %s: %s", email, e)
        raise
    
    # Пользователь, заведённый через SCIM, получает письмо позже: только если
    # ему в итоге выдали место (см. scim_create_user).
    if send_welcome:
        publish_welcome_event(
            user_item.id, source=welcome_source, language=normalized_language
        )

    return user_item

def create_response_with_access_and_refresh_tokens(user_item, client_mode="web"):
    if not user_item.is_active:
        return jsonify({"error": "account_inactive"}), 403
    access_token = create_access_token(
        identity=user_item, expires_delta=current_app.config["JWT_ACCESS_TOKEN_EXPIRES"]
    )
    refresh_token = create_refresh_token(
        identity=user_item, expires_delta=current_app.config["JWT_REFRESH_TOKEN_EXPIRES"]
    )

    is_app_client = client_mode == "app"
    response_payload = {
        "message": "Вы авторизованы!",
        "email_verified": bool(getattr(user_item, "email_verified", False)),
        "emailVerified": bool(getattr(user_item, "email_verified", False)),
    }
    if is_app_client:
        response_payload.update(
            {
                "access_token": access_token,
                "refresh_token": refresh_token,
                # Для совместимости со старым фронтовым контрактом.
                "accessToken": access_token,
                "refreshToken": refresh_token,
                "token_type": "Bearer",
                "expires_in": int(current_app.config["JWT_ACCESS_TOKEN_EXPIRES"].total_seconds()),
                "refresh_expires_in": int(
                    current_app.config["JWT_REFRESH_TOKEN_EXPIRES"].total_seconds()
                ),
            }
        )

    response = make_response(
        jsonify(response_payload),
        201,
    )
    if not is_app_client:
        set_refresh_cookies(response, refresh_token)
        set_access_cookies(response, access_token)
    return response


@administrator.route("/api/check_email", methods=["POST"])
@rate_limited(
    scope="admin.check_email",
    request_rules=SIGNUP_REQUEST_RULES,
)
def check_email():
    rqst = request.get_json(silent=True) or {}
    email = str(rqst.get("email", "")).strip().lower()

    if validate_email(email) == False:
        return make_response("Invalid email address", 400)

    return jsonify(
        {
            "exists": UserDbTable.query.filter_by(email=email).first() is not None,
        }
    )


@administrator.route("/api/sign_up", methods=["POST"])
@rate_limited(
    scope="admin.sign_up",
    request_rules=SIGNUP_REQUEST_RULES,
)
def sign_up():
    rqst = request.get_json(silent=True) or {}
    try:
        email = str(rqst.get("email", "")).strip().lower()
        password = str(rqst.get("password", ""))
        first_name, second_name = _requested_name_parts(rqst, allow_legacy=False)
    except Exception:
        return make_response("Invalid input", 400)

    if validate_email(email) == False:
        return make_response("Invalid email address", 400)
    if not first_name or not second_name:
        return make_response("First and last name are required to register", 400)
    if not 6 <= len(password) <= 80 or len(first_name) > 50 or len(second_name) > 50:
        return make_response("Check the length of the password, first name, and last name", 400)
    password = generate_password_hash(password, method="scrypt")

    user_check = UserDbTable.query.filter_by(email=email).first()
    if user_check:
        return make_response("A user with these details already exists", 403)

    client_mode = _resolve_auth_client_mode()

    try:
        consume_signup_proof(rqst.get("verificationToken"), email)
        user_item = _create_user(
            email,
            password,
            first_name=first_name,
            second_name=second_name,
            email_verified=True,
            language=_requested_language(rqst),
        )
    except EmailCodeError as error:
        return _email_code_error_response(error)
    except Exception:
        db.session.rollback()
        current_app.logger.exception("Sign up failed for %s", email)
        return make_response("Registration failed. Please try again later.", 500)

    response = create_response_with_access_and_refresh_tokens(user_item, client_mode=client_mode)
    return response


@administrator.route("/api/login", methods=["POST"])
@rate_limited(
    scope="admin.login",
    request_rules=LOGIN_REQUEST_RULES,
    failure_rules=LOGIN_FAILURE_RULES,
    success_reset_rules=LOGIN_SUCCESS_RESET_RULES,
)
def api_login():
    auth = request.json or {}
    email = str(auth.get("email", False)).strip().lower()
    password = auth.get("password", False)

    if not email or not password:
        return make_response(jsonify({"response": "Incorrect email or password"}), 400)

    user = UserDbTable.query.filter_by(email=email).first()
    if not user:
        return make_response("Incorrect email or password", 400)
    # Проверка для клиентов, которые вошли через Google, у них нет пароля
    if user.password:
        if check_password_hash(user.password, password):
            if user.password.startswith("sha256$"):
                user.password = generate_password_hash(password, method="scrypt")
                db.session.commit()
            client_mode = _resolve_auth_client_mode()
            response = create_response_with_access_and_refresh_tokens(user, client_mode=client_mode)
            return response
    return make_response("Incorrect email or password", 400)


@administrator.route("/api/login_with_google", methods=["POST"])
@rate_limited(
    scope="admin.login_with_google",
    request_rules=LOGIN_WITH_GOOGLE_REQUEST_RULES,
)
def login_with_google():
    rqst = request.json or {}
    google_token = rqst.get("googleToken", False)
    if not google_token:
        return make_response("Google authorization token was not provided", 400)

    google_client_id = current_app.config["GOOGLE_AUTH_DATA"]["client_id"]
    idinfo = id_token.verify_oauth2_token(
        google_token, google_requests.Request(), google_client_id
    )
    if idinfo:
        email = str(idinfo.get("email") or "").strip().lower()
        if not email:
            return make_response("Google did not return the user's email address", 400)
        provider_email_verified = idinfo.get("email_verified") in {True, "true", "1"}
        # OAuth registration must receive the two explicit fields. In
        # particular, never auto-create from a provider's combined full name:
        # the native app must show its own confirmation form first.
        requested_first_name, requested_second_name = _requested_name_parts(
            rqst, allow_legacy=False
        )

        user = (
            UserDbTable.query
            .filter(func.lower(UserDbTable.email) == email)
            .first()
        )
        if user:
            if provider_email_verified and not user.email_verified:
                user.email_verified = True
                db.session.commit()
            client_mode = _resolve_auth_client_mode()
            response = create_response_with_access_and_refresh_tokens(user, client_mode=client_mode)
            return response
        else:
            if not requested_first_name or not requested_second_name:
                return jsonify(
                    {
                        "registrationRequired": True,
                        "email": email,
                    }
                ), 200
            try:
                user_item = _create_user(
                    email,
                    password=None,
                    first_name=requested_first_name,
                    second_name=requested_second_name,
                    email_verified=provider_email_verified,
                    language=_requested_language(rqst),
                )
            except Exception:
                current_app.logger.exception("Sign up failed for %s", email)
                return make_response("Registration failed. Please try again later.", 500)
            client_mode = _resolve_auth_client_mode()
            response = create_response_with_access_and_refresh_tokens(
                user_item, client_mode=client_mode
            )
            return response

    return make_response("RESPONSE RECEIVED", 200)


@administrator.route("/api/login_with_apple", methods=["POST"])
@rate_limited(
    scope="admin.login_with_apple",
    request_rules=LOGIN_WITH_APPLE_REQUEST_RULES,
)
def login_with_apple():
    rqst = request.json or {}
    identity_token = str(rqst.get("identityToken", "")).strip()
    if not identity_token:
        return make_response("Apple identity token was not provided", 400)

    try:
        claims = _verify_apple_identity_token(identity_token)
    except (jwt.PyJWTError, RequestException, ValueError):
        current_app.logger.warning("Apple identity token verification failed")
        return make_response("Invalid Apple identity token", 401)
    except Exception:
        current_app.logger.exception("Unexpected Apple identity token verification error")
        return make_response("Could not verify Apple authorization", 502)

    apple_sub = str(claims.get("sub", "")).strip()
    if not apple_sub:
        return make_response("Apple did not return a user identifier", 401)

    raw_email = claims.get("email")
    email = str(raw_email or "").strip().lower() or None
    email_verified = claims.get("email_verified") in {True, "true", "1"}
    requested_first_name, requested_second_name = _requested_name_parts(
        rqst, allow_legacy=False
    )

    user = UserDbTable.query.filter_by(apple_sub=apple_sub).first()
    # Apple подтверждает только тот адрес, который сам же и вернул. Если
    # пользователь сменил почту в профиле, повторный вход через Apple не
    # должен помечать новый адрес подтверждённым.
    if (
        user is not None
        and email_verified
        and email
        and not user.email_verified
        and str(user.email or "").strip().lower() == email
    ):
        user.email_verified = True
        db.session.commit()

    # Безопасно связываем с существующим аккаунтом только по email,
    # подтверждённому Apple в identity token.
    if user is None and email:
        email_user = (
            UserDbTable.query
            .filter(func.lower(UserDbTable.email) == email)
            .first()
        )
        if email_user is not None:
            if email_user.apple_sub and email_user.apple_sub != apple_sub:
                return make_response(
                    "This email is already linked to another Apple account",
                    409,
                )
            if not email_verified:
                return make_response("Apple email is not verified", 401)
            user = email_user
            if not user.email_verified:
                user.email_verified = True
            if not user.apple_sub:
                user.apple_sub = apple_sub
                db.session.commit()

    if user is None:
        if not email:
            return make_response("Apple did not return the new user's email address", 400)

        try:
            # Apple may return the user's name only during the first
            # authorization. The app must not block Sign in with Apple on a
            # second name form, so a missing name is completed with a neutral
            # display value and can be edited later from the profile.
            first_name = requested_first_name or "Apple User"
            user = _create_user(
                email,
                password=None,
                first_name=first_name,
                second_name=requested_second_name,
                email_verified=email_verified,
                language=_requested_language(rqst),
            )
            user.apple_sub = apple_sub
            db.session.commit()
        except Exception:
            db.session.rollback()
            current_app.logger.exception("Apple sign up failed for %s", email)
            return make_response("Registration failed. Please try again later.", 500)

    client_mode = _resolve_auth_client_mode()
    return create_response_with_access_and_refresh_tokens(
        user,
        client_mode=client_mode,
    )


@administrator.route("/api/logout", methods=["POST"])
@jwt_required()
def logout():
    response = make_response(jsonify({"msg": "logout successful"}))
    unset_jwt_cookies(response)
    return response


@administrator.route("/api/refresh_token", methods=["GET"])
@jwt_required(refresh=True)
def refresh():
    identity = get_jwt_identity()
    try:
        user_id = int(identity)
    except (TypeError, ValueError):
        return make_response("Invalid user token", 401)

    user = UserDbTable.query.filter_by(id=user_id, is_active=True).one_or_none()
    if user:
        client_mode = _resolve_auth_client_mode()
        access_token = create_access_token(
            identity=user,
            fresh=False,
            expires_delta=current_app.config["JWT_ACCESS_TOKEN_EXPIRES"]
        )
        response_payload = {
            "access_token": access_token,
            "expires_in": int(current_app.config["JWT_ACCESS_TOKEN_EXPIRES"].total_seconds()),
        }
        if client_mode == "app":
            response_payload["token_type"] = "Bearer"
        resp = jsonify(response_payload)
        if client_mode != "app":
            set_access_cookies(resp, access_token)
        return resp
    else:
        return make_response("User not found", 400)


def _email_code_error_response(error):
    db.session.rollback()
    payload = {"message": str(error)}
    if error.retry_after is not None:
        payload["retryAfter"] = error.retry_after
    response = make_response(jsonify(payload), error.status)
    if error.retry_after is not None:
        response.headers["Retry-After"] = str(error.retry_after)
    return response


def _ensure_email_available(email, user=None):
    query = UserDbTable.query.filter(func.lower(UserDbTable.email) == email)
    if user:
        query = query.filter(UserDbTable.id != user.id)
    if query.first():
        raise EmailCodeError("This email is already used by another account", 409)


@administrator.route("/api/signup/email-code", methods=["POST"])
@rate_limited(scope="admin.signup_email_code", request_rules=EMAIL_CODE_SEND_RULES)
def request_signup_email_code():
    payload = request.get_json(silent=True) or {}
    try:
        email = normalize_email(payload.get("email"))
        _ensure_email_available(email)
        # The challenge endpoint is protected by IP/email rate limits; the
        # one-time code itself is the ownership proof.
        return jsonify(request_signup_code(email, language=_requested_language(payload)))
    except EmailCodeError as error:
        return _email_code_error_response(error)


@administrator.route("/api/signup/verify-email", methods=["POST"])
@rate_limited(scope="admin.signup_verify_email", request_rules=EMAIL_CODE_VERIFY_RULES)
def verify_signup_email_code():
    payload = request.get_json(silent=True) or {}
    try:
        email = normalize_email(payload.get("email"))
        row = verify_signup_code(payload.get("challengeId"), email, payload.get("code"))
        db.session.commit()
        return jsonify({"email": email, "emailVerified": True, "verificationToken": row.challenge_id})
    except EmailCodeError as error:
        return _email_code_error_response(error)


@administrator.route("/api/request_email_verification", methods=["POST"])
@jwt_required()
@rate_limited(scope="admin.profile_email_code", request_rules=EMAIL_CODE_SEND_RULES)
def request_email_verification():
    user = api_current_user
    if not user or not user.is_active:
        return make_response("User not found", 401)
    payload = request.get_json(silent=True) or {}
    try:
        email = normalize_email(payload.get("email", user.email))
        _ensure_email_available(email, user)
        return jsonify(request_profile_code(user, email))
    except EmailCodeError as error:
        return _email_code_error_response(error)


@administrator.route("/api/verify_email", methods=["POST"])
@jwt_required()
@rate_limited(scope="admin.profile_verify_email", request_rules=EMAIL_CODE_VERIFY_RULES)
def verify_email():
    payload = request.get_json(silent=True) or {}
    user = UserDbTable.query.filter_by(id=api_current_user.id, is_active=True).with_for_update().first()
    if not user:
        return make_response("User not found", 401)
    try:
        email = normalize_email(payload.get("email"))
        row = verify_profile_code(user, payload.get("challengeId"), email, payload.get("code"))
        _ensure_email_available(email, user)
        user.email = email
        user.email_verified = True
        # A pending login code was sent to the address they're changing
        # away from — it must not remain usable after this.
        invalidate_login_code(user)
        db.session.delete(row)
        db.session.commit()
        return jsonify({"email": email, "emailVerified": True, "email_verified": True})
    except EmailCodeError as error:
        return _email_code_error_response(error)
    except SQLAlchemyError:
        db.session.rollback()
        return make_response("Could not change the email address. It may already be in use.", 409)


@administrator.route("/api/login/email-code", methods=["POST"])
@rate_limited(scope="admin.login_email_code", request_rules=EMAIL_CODE_SEND_RULES)
def request_login_email_code():
    payload = request.get_json(silent=True) or {}
    try:
        email = normalize_email(payload.get("email"))
    except EmailCodeError as error:
        return _email_code_error_response(error)

    user = UserDbTable.query.filter_by(email=email, is_active=True).first()
    if not user:
        return _email_code_error_response(
            EmailCodeError("No account with this email address was found", 404)
        )
    try:
        return jsonify(request_login_code(user, email))
    except EmailCodeError as error:
        return _email_code_error_response(error)


@administrator.route("/api/login/verify-email-code", methods=["POST"])
@rate_limited(scope="admin.login_verify_email_code", request_rules=EMAIL_CODE_VERIFY_RULES)
def verify_login_email_code():
    payload = request.get_json(silent=True) or {}
    try:
        email = normalize_email(payload.get("email"))
    except EmailCodeError as error:
        return _email_code_error_response(error)

    user = UserDbTable.query.filter_by(email=email, is_active=True).first()
    if not user:
        return _email_code_error_response(EmailCodeError("The code is incorrect. Check the digits in the email."))

    try:
        row = verify_login_code(user, payload.get("challengeId"), email, payload.get("code"))
        db.session.delete(row)
        db.session.commit()
    except EmailCodeError as error:
        return _email_code_error_response(error)

    client_mode = _resolve_auth_client_mode()
    return create_response_with_access_and_refresh_tokens(user, client_mode=client_mode)


@administrator.route("/api/update_password", methods=["POST"])
@jwt_required()
def update_password():
    rqst = request.json or {}

    try:
        new_password = str(rqst["password"])
    except (KeyError, TypeError):
        return make_response("Invalid input", 400)

    UserDbTable.query.filter_by(id=api_current_user.id).update(
        {UserDbTable.password: generate_password_hash(new_password, method="scrypt")}
    )
    db.session.commit()
    return make_response("Пароль обновлен", 200)
