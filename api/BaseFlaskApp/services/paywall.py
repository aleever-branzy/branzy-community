"""Trial + paid-feature paywall gates, independent of a payment provider.

Entitlement is evaluated per acting user, not per project or project owner: a
user is "covered" when they own an active license or hold an assigned seat in
someone else's active license (see ACTIVE_SEAT_LICENSE_STATUSES), regardless
of which projects they belong to.

Gate functions never raise or touch the DB session's transaction state; they
return a JSON-able error dict (None means "allowed") so callers can turn it
straight into a 402 response inside their existing try/except.
"""

import os
from datetime import date, datetime, timedelta

from db_config.config import (
    db,
    LicenseDbTable,
    UserLicenceDbTable,
    UserDbTable,
)
from services.licenses import ACTIVE_SEAT_LICENSE_STATUSES

# Мессенджер (личные чаты, группы, каналы, быстрые звонки без записи) бесплатен
# всегда. Подписка (или триал) нужна для рабочих инструментов: задачи и чаты
# внутри задач, встречи и чаты встреч, групповые звонки, запись и
# расшифровка.
TRIAL_DAYS = 30
# Звонок на двоих бесплатен; третий человек в комнате — платная функция.
FREE_CALL_PARTICIPANTS_LIMIT = 2


def _grandfather_trial_until():
    """Дата, раньше которой триал не заканчивается ни у кого.

    Те, кто зарегистрировался давно, получают полный месяц с момента выката
    (TRIAL_GRANDFATHER_UNTIL=YYYY-MM-DD в env), а не мгновенную блокировку.
    """
    raw = os.getenv("TRIAL_GRANDFATHER_UNTIL", "").strip()
    if not raw:
        return None
    try:
        return date.fromisoformat(raw)
    except ValueError:
        return None


def trial_end_date(registration_date):
    """Последний день триала пользователя (включительно)."""
    base = registration_date or date.today()
    if isinstance(base, datetime):
        base = base.date()
    end = base + timedelta(days=TRIAL_DAYS)
    grandfathered = _grandfather_trial_until()
    if grandfathered and grandfathered > end:
        end = grandfathered
    return end


def user_in_trial(user_id: int) -> bool:
    row = db.session.query(UserDbTable.registration_date).filter(
        UserDbTable.id == user_id
    ).first()
    if row is None:
        return False
    return date.today() <= trial_end_date(row[0])


# A license that is no longer active but was clearly paid for at some point —
# distinct from a user who simply never subscribed (see get_user_entitlement_state).
LAPSED_LICENSE_STATUSES = {"past_due", "expired", "canceled"}

ENTITLEMENT_ACTIVE = "active"
ENTITLEMENT_LAPSED = "lapsed"
ENTITLEMENT_NONE = "none"


def _user_license_statuses(user_id: int) -> set:
    """Статусы всех лицензий пользователя: своих и тех, где у него назначено место."""
    owned_statuses = {
        status
        for (status,) in db.session.query(LicenseDbTable.status)
        .filter(LicenseDbTable.owner_user_id == user_id)
        .all()
    }
    seat_statuses = {
        status
        for (status,) in db.session.query(LicenseDbTable.status)
        .join(UserLicenceDbTable, UserLicenceDbTable.license_id == LicenseDbTable.id)
        .filter(UserLicenceDbTable.user_id == user_id)
        .all()
    }
    return owned_statuses | seat_statuses


def get_user_entitlement_state(user_id: int) -> str:
    """ACTIVE: covered right now (own license or an assigned seat).

    LAPSED: not covered right now, but owns or held a seat in a license that
    is past_due/expired/canceled — they used to pay and stopped.

    NONE: no license or seat history at all.

    Триал в это состояние не входит — его учитывает user_has_paid_access.
    """
    all_statuses = _user_license_statuses(user_id)
    if all_statuses & ACTIVE_SEAT_LICENSE_STATUSES:
        return ENTITLEMENT_ACTIVE
    if all_statuses & LAPSED_LICENSE_STATUSES:
        return ENTITLEMENT_LAPSED
    return ENTITLEMENT_NONE


def get_user_subscription_summary(user_id: int) -> dict:
    """Блок subscription для /api/user_info: статус лицензии и открыт ли доступ.

    status — самый «живой» статус из лицензий пользователя (None, если лицензий
    нет). access_open — только оплаченный доступ; триал отдельно в in_trial.
    """
    statuses = _user_license_statuses(user_id)
    status = next(
        (
            item
            for item in ("active", "cancel_at_period_end", "past_due", "pending", "expired", "canceled")
            if item in statuses
        ),
        next(iter(sorted(statuses)), None),
    )
    return {
        "status": status,
        "access_open": bool(statuses & ACTIVE_SEAT_LICENSE_STATUSES),
        "in_trial": user_in_trial(user_id),
    }


def user_has_active_entitlement(user_id: int) -> bool:
    return get_user_entitlement_state(user_id) == ENTITLEMENT_ACTIVE


def user_has_paid_access(user_id: int) -> bool:
    """Подписка (своя или место в чужой) либо действующий триал."""
    return user_has_active_entitlement(user_id) or user_in_trial(user_id)


def _paywall_error(reason: str, message: str) -> dict:
    return {"error": "paywall_required", "reason": reason, "message": message}


def check_paid_feature(acting_user_id: int, reason: str = "paid_feature"):
    """Gate: любое действие рабочих инструментов. None — разрешено."""
    if user_has_paid_access(acting_user_id):
        return None
    if get_user_entitlement_state(acting_user_id) == ENTITLEMENT_LAPSED:
        return _paywall_error(
            "subscription_lapsed",
            "Your subscription payment failed. Update billing to keep using this feature.",
        )
    return _paywall_error(
        reason,
        "Your free trial has ended. Subscribe to keep using tasks, "
        "calls and task chats. Messaging stays free.",
    )


def check_invite_paywall(project_id: int, inviter_user_id: int):
    """Gate: inviting a member into a project."""
    return check_paid_feature(inviter_user_id, "trial_ended")


def check_write_paywall(project_id: int, acting_user_id: int):
    """Gate: any project-scoped write action (tasks, boards, project settings)."""
    return check_paid_feature(acting_user_id, "trial_ended")


def check_project_creation_paywall(acting_user_id: int):
    """Gate: creating a project."""
    return check_paid_feature(acting_user_id, "trial_ended")


def check_call_paywall(acting_user_id: int):
    """Gate: creating a call or changing its guest list."""
    return check_paid_feature(acting_user_id, "trial_ended")


def check_task_or_call_chat_paywall(acting_user_id: int):
    """Gate: writing to a task or call chat."""
    return check_paid_feature(acting_user_id, "trial_ended")


def check_recording_paywall(acting_user_id: int):
    """Gate: starting a call recording or a live recording (and thus a transcript)."""
    return check_paid_feature(acting_user_id, "trial_ended")


def check_call_participants_paywall(
    active_count: int, room_owner_id: int, is_meeting_room: bool = False
):
    """Gate: adding a third participant to a regular chat call.

    Вход в уже созданный звонок по расписанию свободный, включая внешних гостей и случай,
    когда подписка организатора истекла. Подписка проверяется при создании.
    Для обычных звонков чата лимит по-прежнему зависит от создателя комнаты.
    """
    if is_meeting_room or active_count < FREE_CALL_PARTICIPANTS_LIMIT:
        return None
    if user_has_paid_access(room_owner_id):
        return None
    return _paywall_error(
        "call_participants_limit",
        f"Calls are free for up to {FREE_CALL_PARTICIPANTS_LIMIT} people and for "
        "1:1 chats. The call organizer can subscribe to host meetings and larger calls.",
    )
