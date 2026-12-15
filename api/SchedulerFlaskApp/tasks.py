from datetime import datetime, timedelta
from extensions import scheduler, log
from db_config.config import (
    ActiveSessionDbTable,
    db,
    EmailVerificationDbTable,
    ProjectDbTable,
)
from moderation_check import run_moderation_check
from purge import run_purge
from task_reminders import process_task_trigger
from task_notifications import process_task_notifications
from approval_deadlines import process_approval_deadlines
from request_tasks import materialize_requests
import os

# from flask import current_app


if os.environ.get("WERKZEUG_RUN_MAIN") in {None, "true"}:
    # Тестровый таск для проверки работоспособности
    @scheduler.task("interval", id="test", seconds=3600)
    def test():
        with scheduler.app.app_context():
            log.info(f"{datetime.now()}: Scheduler is alive")
            print(f"{datetime.now()}: Scheduler is alive")

    # Напоминания «за N минут до срока» (поле Notify у задачи): раз в минуту.
    @scheduler.task(
        "interval",
        id="process_task_notifications",
        seconds=60,
        max_instances=1,
        coalesce=True,
        misfire_grace_time=30,
    )
    def process_task_notifications_job():
        with scheduler.app.app_context():
            try:
                process_task_notifications()
            except Exception as exc:
                db.session.rollback()
                log.exception("Task notification job failed: %s", exc)

    # Сроки согласований: напоминания и «согласовано по умолчанию».
    @scheduler.task(
        "interval",
        id="process_approval_deadlines",
        seconds=60,
        max_instances=1,
        coalesce=True,
        misfire_grace_time=30,
    )
    def process_approval_deadlines_job():
        with scheduler.app.app_context():
            try:
                process_approval_deadlines()
            except Exception as exc:
                db.session.rollback()
                log.exception("Approval deadline job failed: %s", exc)

    # Согласованные заявки, ещё не ставшие задачами (закрытые по сроку): создаёт API.
    @scheduler.task(
        "interval",
        id="materialize_requests",
        seconds=60,
        max_instances=1,
        coalesce=True,
        misfire_grace_time=30,
    )
    def materialize_requests_job():
        try:
            materialize_requests()
        except Exception as exc:
            log.exception("Request materialize job failed: %s", exc)

    # Очистка устаревших активных сессий
    @scheduler.task(
        "cron",
        id="cleanup_stale_active_sessions",
        hour="3",
        minute="0",
        day="*/1",
        month="*",
    )
    def cleanup_stale_active_sessions():
        with scheduler.app.app_context():
            cutoff = datetime.utcnow() - timedelta(hours=12)
            try:
                deleted_count = (
                    ActiveSessionDbTable.query.filter(
                        ActiveSessionDbTable.session_start.isnot(None),
                        ActiveSessionDbTable.session_start <= cutoff,
                    ).delete(synchronize_session=False)
                )
                db.session.commit()
                log.info(
                    f"{datetime.now()}: Cleanup stale active sessions finished, "
                    f"deleted={deleted_count}, cutoff={cutoff.isoformat()}"
                )
            except Exception as e:
                db.session.rollback()
                log.error(
                    f"{datetime.now()}: Cleanup stale active sessions failed: {e}"
                )

    # Брошенные signup-коды (user_id IS NULL) никто не подчищает сам —
    # регистрация, которую не довели до конца, просто оставляет строку.
    # Профильные коды (user_id задан) сюда не попадают: они либо удаляются
    # при успешной верификации, либо один слот на юзера просто переиспользуется.
    @scheduler.task(
        "cron",
        id="cleanup_abandoned_signup_codes",
        hour="3",
        minute="30",
        day="*/1",
        month="*",
    )
    def cleanup_abandoned_signup_codes():
        with scheduler.app.app_context():
            cutoff = datetime.utcnow() - timedelta(days=1)
            try:
                deleted_count = (
                    EmailVerificationDbTable.query.filter(
                        EmailVerificationDbTable.user_id.is_(None),
                        EmailVerificationDbTable.expires_at <= cutoff,
                    ).delete(synchronize_session=False)
                )
                db.session.commit()
                log.info(
                    f"{datetime.now()}: Cleanup abandoned signup codes finished, "
                    f"deleted={deleted_count}, cutoff={cutoff.isoformat()}"
                )
            except Exception as e:
                db.session.rollback()
                log.error(
                    f"{datetime.now()}: Cleanup abandoned signup codes failed: {e}"
                )

    # Единая физическая чистка мягко удалённого (чаты, задачи, сообщения,
    # встречи, колонки, проекты). Трогает записи старше PURGE_AFTER_DAYS дней;
    # PURGE_AFTER_DAYS=0 — чистка выключена. После чистки удаляет из
    # deletion_log строки фактически стёртого — см. purge.py.
    @scheduler.task(
        "cron",
        id="purge_deleted",
        hour="2",
        minute="0",
        day="*/1",
        month="*",
    )
    def purge_deleted():
        with scheduler.app.app_context():
            try:
                run_purge()
            except Exception:
                db.session.rollback()
                log.exception("%s: purge_deleted crashed", datetime.now())

    # Автомодерация: проверяет пользователей из suspicious_user_db_table (блок или
    # жалоба), чей next_check_at наступил. Алгоритм и пороги — moderation_check.py.
    @scheduler.task(
        "cron",
        id="check_suspicious_users",
        hour="5",
        minute="0",
        day="*/1",
        month="*",
        max_instances=1,
        coalesce=True,
    )
    def check_suspicious_users():
        with scheduler.app.app_context():
            try:
                stats = run_moderation_check()
                log.info(f"{datetime.now()}: Проверка подозрительных пользователей: {stats}")
            except Exception:
                db.session.rollback()
                log.exception("%s: check_suspicious_users crashed", datetime.now())

    # Напоминания о задачах: единый job на триггер, сам решает push/mail по
    # настройкам каждого пользователя (UserDbTable.push_notifications /
    # mail_notification), доставка — в MessageNotificationKafka.
    @scheduler.task(
        "cron",
        id="remind_about_tasks_tomorrow",
        hour="8",
        minute="0",
        day="*/1",
        month="*",
    )
    def remind_about_tasks_tomorrow():
        with scheduler.app.app_context():
            try:
                counts = process_task_trigger("tomorrow")
                log.info(f"{datetime.now()}: Напоминания «завтра» обработаны: {counts}")
            except Exception as e:
                log.error(f"{datetime.now()}: Tomorrow reminders failed: {e}")

    @scheduler.task(
        "cron",
        id="remind_about_tasks_today",
        hour="8",
        minute="5",
        day="*/1",
        month="*",
    )
    def remind_about_tasks_today():
        with scheduler.app.app_context():
            try:
                counts = process_task_trigger("today")
                log.info(f"{datetime.now()}: Напоминания «сегодня» обработаны: {counts}")
            except Exception as e:
                log.error(f"{datetime.now()}: Today reminders failed: {e}")

    @scheduler.task(
        "cron",
        id="remind_about_tasks_expired",
        hour="8",
        minute="10",
        day="*/1",
        month="*",
    )
    def remind_about_tasks_expired():
        with scheduler.app.app_context():
            try:
                counts = process_task_trigger("expired")
                log.info(f"{datetime.now()}: Напоминания «просрочено» обработаны: {counts}")
            except Exception as e:
                log.error(f"{datetime.now()}: Overdue reminders failed: {e}")
