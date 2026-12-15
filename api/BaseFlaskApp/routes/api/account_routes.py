from datetime import datetime, timedelta
import secrets

from flask import jsonify, request
from flask_jwt_extended import jwt_required, current_user, unset_jwt_cookies
from werkzeug.security import generate_password_hash, check_password_hash
from db_config.config import db, UserDbTable
from classes.Mail import Mail
from services.account_deletion import deletion_preview, mark_account_deleted, disconnect_account
from services.soft_delete import publish_project_deletion_events
from ..rate_limit import RateLimitRule, key_by_ip, rate_limited
from ..safe_decorator import api_safe_route
from . import api


# Письмо с кодом подтверждения удаления аккаунта — на языке пользователя.
_DELETION_MAIL = {
    "en": (
        "Confirm Branzy account deletion",
        "<p>Your Branzy account deletion confirmation code is: <strong>{code}</strong>.</p>"
        "<p>It expires in 10 minutes. If you did not request deletion, do not share this code.</p>",
    ),
    "ru": (
        "Подтверждение удаления аккаунта Branzy",
        "<p>Код подтверждения удаления аккаунта: <strong>{code}</strong>.</p>"
        "<p>Действует 10 минут. Если вы не запрашивали удаление, никому не сообщайте код.</p>",
    ),
    "fr": (
        "Confirmer la suppression du compte Branzy",
        "<p>Votre code de confirmation de suppression du compte Branzy : <strong>{code}</strong>.</p>"
        "<p>Il est valable 10 minutes. Si vous n’avez pas demandé la suppression, ne communiquez ce code à personne.</p>",
    ),
    "de": (
        "Löschung des Branzy-Kontos bestätigen",
        "<p>Ihr Bestätigungscode für die Löschung des Branzy-Kontos: <strong>{code}</strong>.</p>"
        "<p>Er ist 10 Minuten gültig. Wenn Sie die Löschung nicht angefordert haben, geben Sie diesen Code an niemanden weiter.</p>",
    ),
    "es": (
        "Confirma la eliminación de la cuenta de Branzy",
        "<p>Tu código de confirmación para eliminar la cuenta de Branzy es: <strong>{code}</strong>.</p>"
        "<p>Caduca en 10 minutos. Si no has solicitado la eliminación, no compartas este código con nadie.</p>",
    ),
    "pt": (
        "Confirme a exclusão da conta do Branzy",
        "<p>Seu código de confirmação para excluir a conta do Branzy é: <strong>{code}</strong>.</p>"
        "<p>Ele expira em 10 minutos. Se você não solicitou a exclusão, não compartilhe este código com ninguém.</p>",
    ),
    "it": (
        "Conferma l’eliminazione dell’account Branzy",
        "<p>Il tuo codice di conferma per eliminare l’account Branzy è: <strong>{code}</strong>.</p>"
        "<p>Scade tra 10 minuti. Se non hai richiesto l’eliminazione, non condividere questo codice con nessuno.</p>",
    ),
    "nl": (
        "Bevestig het verwijderen van je Branzy-account",
        "<p>Je bevestigingscode voor het verwijderen van je Branzy-account is: <strong>{code}</strong>.</p>"
        "<p>De code verloopt over 10 minuten. Heb je het verwijderen niet aangevraagd, deel deze code dan met niemand.</p>",
    ),
    "sv": (
        "Bekräfta radering av Branzy-kontot",
        "<p>Din bekräftelsekod för att radera Branzy-kontot är: <strong>{code}</strong>.</p>"
        "<p>Koden gäller i 10 minuter. Om du inte har begärt radering ska du inte dela koden med någon.</p>",
    ),
    "hi": (
        "Branzy खाता हटाने की पुष्टि करें",
        "<p>आपके Branzy खाते को हटाने का पुष्टि कोड: <strong>{code}</strong>।</p>"
        "<p>यह 10 मिनट तक मान्य है। अगर आपने खाता हटाने का अनुरोध नहीं किया है, तो यह कोड किसी को न बताएँ।</p>",
    ),
    "bn": (
        "Branzy অ্যাকাউন্ট মোছার নিশ্চিতকরণ",
        "<p>আপনার Branzy অ্যাকাউন্ট মোছার নিশ্চিতকরণ কোড: <strong>{code}</strong>।</p>"
        "<p>কোডটি ১০ মিনিট বৈধ। আপনি অ্যাকাউন্ট মোছার অনুরোধ না করে থাকলে এই কোড কাউকে জানাবেন না।</p>",
    ),
}


@api.route("/api/account/deletion-preview", methods=["GET"])
@jwt_required()
@api_safe_route
def account_deletion_preview():
    result, _ = deletion_preview(current_user.id)
    result["confirmationMethod"] = "password" if current_user.password else "email"
    result["canSendCode"] = bool(current_user.email_verified and current_user.email)
    return jsonify(result)


@api.route("/api/account/deletion-code", methods=["POST"])
@jwt_required()
@rate_limited(scope="account.deletion_code", request_rules=[
    RateLimitRule(name="ip", limit=3, window_seconds=600, key_builder=key_by_ip()),
])
@api_safe_route
def request_deletion_code():
    user = UserDbTable.query.filter_by(id=current_user.id, is_active=True).with_for_update(of=UserDbTable).first()
    if not user or not user.email_verified or not user.email:
        return jsonify({"error": "verified_email_required"}), 400
    code = f"{secrets.randbelow(1000000):06d}"
    user.deletion_code_hash = generate_password_hash(f"{user.email}:{code}")
    user.deletion_code_expires_at = datetime.utcnow() + timedelta(minutes=10)
    subject_tpl, body_tpl = _DELETION_MAIL.get(user.language) or _DELETION_MAIL["ru"]
    subject = subject_tpl
    body = body_tpl.format(code=code)
    if not Mail().send_mail(user.email, subject, body):
        db.session.rollback()
        return jsonify({"error": "email_delivery_failed"}), 502
    db.session.commit()
    return jsonify({"status": "sent"})


@api.route("/api/account/delete", methods=["POST"])
@jwt_required()
@rate_limited(scope="account.delete", request_rules=[
    RateLimitRule(name="ip", limit=5, window_seconds=600, key_builder=key_by_ip()),
])
@api_safe_route
def delete_account():
    payload = request.get_json(silent=True) or {}
    if payload.get("confirmation") != "DELETE":
        return jsonify({"error": "confirmation_required"}), 400
    try:
        user = UserDbTable.query.filter_by(id=current_user.id, is_active=True).with_for_update(of=UserDbTable).first()
        if not user:
            return jsonify({"error": "account_deleted"}), 401
        if user.password:
            verified = check_password_hash(user.password, str(payload.get("password") or ""))
        else:
            verified = bool(user.email_verified and user.deletion_code_hash and
                user.deletion_code_expires_at and user.deletion_code_expires_at > datetime.utcnow() and
                check_password_hash(user.deletion_code_hash, f"{user.email}:{str(payload.get('code') or '')}"))
        if not verified:
            db.session.rollback()
            return jsonify({"error": "invalid_confirmation"}), 400
        preview, projects = deletion_preview(user.id, lock=True)
        if payload.get("revision") != preview["revision"]:
            db.session.rollback()
            return jsonify({"error": "preview_changed"}), 409
        user_id = user.id
        cascades = mark_account_deleted(user, projects)
        db.session.commit()
    except Exception:
        db.session.rollback()
        # Credentials and confirmation codes must never enter request logs.
        from flask import current_app
        current_app.logger.exception("Account deletion failed")
        return jsonify({"error": "deletion_failed"}), 500
    try:
        for project_id, cascade in cascades:
            publish_project_deletion_events(project_id, cascade)
    except Exception:
        from flask import current_app
        current_app.logger.exception("Account deleted; index cleanup events not sent")
    try:
        disconnect_account(user_id)
    except Exception:
        from flask import current_app
        current_app.logger.exception("Account deleted; socket cleanup will retry on next event")
    response = jsonify({"status": "deleted"})
    unset_jwt_cookies(response)
    return response
