# from email.policy import default
# from xml.dom.pulldom import default_bufsize
from flask_sqlalchemy import SQLAlchemy
from flask_login import UserMixin
from sqlalchemy import true, desc, UniqueConstraint
from sqlalchemy.orm import backref
from sqlalchemy.sql.expression import false
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy import Index, CheckConstraint, text
from datetime import datetime
import enum
from uuid import uuid4
from sqlalchemy.sql import func

db = SQLAlchemy()

class UserDbTable(UserMixin, db.Model):
    id = db.Column(db.Integer, primary_key=True)
    first_name = db.Column(db.String(50))
    # Nullable until legacy accounts without a separable surname are migrated.
    second_name = db.Column(db.String(50))
    # Transitional compatibility column; first_name/second_name are canonical.
    full_name = db.Column(db.String(255))
    about_me = db.Column(db.Text)
    email = db.Column(db.String(255), unique=True, index=True)
    # Стабильный идентификатор пользователя Apple Sign in with Apple.
    # Email Apple может быть relay-адресом и не должен быть единственным ключом.
    apple_sub = db.Column(db.String(255), unique=True, index=True, nullable=True)
    registration_date = db.Column(db.Date)
    user_pic = db.Column(db.Text)
    # Email подтверждается одноразовым кодом до завершения регистрации.
    email_verified = db.Column(db.Boolean, nullable=False, default=False)
    password = db.Column(db.String(255))

    deletion_code_hash = db.Column(db.String(255))
    deletion_code_expires_at = db.Column(db.DateTime)

    # Способы уведомления (рабочие: задачи, встречи, звонки)
    mail_notification = db.Column(db.Boolean, default=True)
    push_notifications = db.Column(db.Boolean, default=False)
    # Личные уведомления: личные и групповые чаты
    private_mail_notification = db.Column(db.Boolean, default=True)
    private_push_notifications = db.Column(db.Boolean, default=False)

    project_links = db.relationship("UserProjectLinkDbTable", backref="user_info")
    task_links = db.relationship("UserTaskLinkDbTable", backref="user_info")
    chat_links = db.relationship("UserChatLinkDbTable", backref="user_info")
    messages_links = db.relationship("MessagesDbTable", backref="user_info")
    changes_links = db.relationship("ChangesDbTable", backref="user_info")
    tokens_list = db.relationship("TokensDbTable", backref="user_info")

    # Тема
    theme = db.Column(db.String(10), default="dark") # light, dark, system

    # Язык интерфейса и уведомлений
    language = db.Column(db.String(5), default="ru", server_default="ru") # en, ru
    # Профиль разбора записей: general, study, sales, management, client, product, hiring

    # Onboarding
    finished_onboarding = db.Column(db.Boolean, default=False)

    # Feature releases (what's new modal)
    last_seen_feature_release = db.Column(db.Integer, default=0)

    # Account activity. Deleted accounts are always inactive.
    # Moderation may also deactivate a retained account.
    is_active = db.Column(
        db.Boolean,
        nullable=False,
        default=True,
        server_default="true",
        index=True,
    )
    # Why the account is inactive: NULL while active, otherwise
    # 'deleted' | 'scim' | 'moderation' (see services/account_blocking.py).
    deactivated_reason = db.Column(db.String(16), nullable=True)
    deactivated_at = db.Column(db.DateTime, nullable=True)

    # Блокировки пользователей (UGC, App Store 1.2). Два зеркальных списка id,
    # чтобы оба направления читались без запросов: blocked_user_ids — кого
    # заблокировал я (фильтр ленты при чтении), blocked_by_user_ids — кто
    # заблокировал меня (пропуск получателей при рассылке/счётчиках/пушах).
    # Пишутся только через services/user_blocks.py, лимит MAX_BLOCKED_USERS.
    blocked_user_ids = db.Column(JSONB, nullable=False, default=list, server_default="[]")
    blocked_by_user_ids = db.Column(JSONB, nullable=False, default=list, server_default="[]")

    # Выбранная компания; членство хранится в UserCompanyLinkDbTable.
    company_id = db.Column(db.Integer, db.ForeignKey("company_db_table.id"), nullable=True)
    # foreign_keys обязателен: между таблицами два FK-пути (ещё и
    # CompanyDbTable.created_by_user_id -> user_db_table.id), без явного
    # указания SQLAlchemy не может выбрать нужный при configure_mappers().
    company = db.relationship("CompanyDbTable", foreign_keys=[company_id], backref="users")
    # Совместимость со старым кодом: должность в выбранной компании.
    company_position = db.Column(db.String(100), nullable=True)


class SuspiciousUserDbTable(db.Model):
    """Очередь автопроверки пользователей, на которых пожаловались или которых
    заблокировали (App Store 1.2). Ночную проверку тех, у кого наступил
    next_check_at, делает SchedulerFlaskApp/moderation_check.py (задача в tasks.py)."""
    __tablename__ = "suspicious_user_db_table"
    __table_args__ = (
        CheckConstraint("score >= 0 AND score <= 1", name="ck_suspicious_user_score"),
        CheckConstraint("status IN ('pending', 'banned')", name="ck_suspicious_user_status"),
        Index("ix_suspicious_user_status", "status"),
        Index("ix_suspicious_user_next_check", "status", "next_check_at"),
    )

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(
        db.Integer,
        db.ForeignKey("user_db_table.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )
    score = db.Column(db.Float, nullable=False, default=0.0, server_default="0")
    status = db.Column(db.String(16), nullable=False, default="pending", server_default="pending")
    # Курсор: id последнего сообщения, уже отправленного на проверку.
    last_checked_message_id = db.Column(db.Integer, nullable=False, default=0, server_default="0")
    last_checked_at = db.Column(db.DateTime, nullable=True)
    # Когда проверять следующий раз: сразу после попадания, потом +7 дней.
    next_check_at = db.Column(db.DateTime, nullable=False, default=datetime.utcnow)
    last_check_summary = db.Column(JSONB, nullable=True)
    created_at = db.Column(db.DateTime, nullable=False, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)


class CompanyDbTable(db.Model):
    """Компания и настройки её интеграций и подписки."""

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(255), nullable=False)
    created_by_user_id = db.Column(db.Integer, db.ForeignKey("user_db_table.id"), nullable=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    # SCIM bearer token issued to the company's identity provider. Only the
    # sha256 hash is stored (plaintext is shown once, see services/scim.py);
    # NULL hash = no active token. Re-issuing replaces the hash.
    scim_token_hash = db.Column(db.String(64), nullable=True, unique=True)
    scim_token_last4 = db.Column(db.String(4), nullable=True)
    scim_token_issued_at = db.Column(db.DateTime, nullable=True)
    scim_token_last_used_at = db.Column(db.DateTime, nullable=True)
    # Автоназначение места при SCIM-создании/активации. Выключено — SCIM только
    # заводит людей в компании, а места выдаёт администратор.
    scim_auto_assign_seat = db.Column(
        db.Boolean, nullable=False, default=True, server_default="true"
    )


class UserCompanyLinkDbTable(db.Model):
    """Company membership; user.company_id identifies the selected company."""
    __tablename__ = "user_company_link_db_table"
    __table_args__ = (UniqueConstraint("user_id", "company_id", name="uq_user_company_link"),)

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("user_db_table.id", ondelete="CASCADE"), nullable=False, index=True)
    company_id = db.Column(db.Integer, db.ForeignKey("company_db_table.id", ondelete="CASCADE"), nullable=False, index=True)
    position = db.Column(db.String(100), nullable=True)
    created_at = db.Column(db.DateTime, nullable=False, server_default=func.now())


class CompanyManagementDbTable(db.Model):
    """Администраторы компании: полные права на подписку, места и участников.

    Обычные сотрудники строк здесь не имеют; членство хранится отдельно.
    """

    __tablename__ = "company_management_db_table"
    __table_args__ = (
        UniqueConstraint("company_id", "user_id", name="uq_company_management_user"),
    )

    id = db.Column(db.Integer, primary_key=True)
    company_id = db.Column(
        db.Integer, db.ForeignKey("company_db_table.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id = db.Column(
        db.Integer, db.ForeignKey("user_db_table.id", ondelete="CASCADE"), nullable=False, index=True
    )
    created_by_user_id = db.Column(db.Integer, db.ForeignKey("user_db_table.id"), nullable=True)
    created_at = db.Column(db.DateTime, nullable=False, server_default=func.now())


class CompanyInvitationDbTable(db.Model):
    """Приглашение существующего пользователя в компанию.

    Живёт по email (как project_invitation_db_table), а не по user_id: адресат
    увидит его при следующем входе, даже если зарегистрируется позже.
    Членство добавляется только при принятии.
    Отказ адресата и отзыв администратором одинаково ставят revoked.
    """

    __tablename__ = "company_invitation_db_table"

    id = db.Column(db.Integer, primary_key=True)
    company_id = db.Column(
        db.Integer,
        db.ForeignKey("company_db_table.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    invited_by_user_id = db.Column(db.Integer, db.ForeignKey("user_db_table.id"), nullable=False)
    email = db.Column(db.Text, nullable=False, index=True)
    created_at = db.Column(db.DateTime, nullable=False, server_default=func.now())
    expires_at = db.Column(db.DateTime, nullable=False)
    accepted_at = db.Column(db.DateTime, nullable=True)
    revoked = db.Column(db.Boolean, nullable=False, default=False, server_default="false")


class TeamDbTable(db.Model):
    """Команда — подгруппа людей внутри одной компании (не групповой чат).

    Название уникально в пределах компании без учёта регистра (индекс в миграции).
    Видна только участникам и администраторам компании; вступить можно лишь по приглашению.
    """

    __tablename__ = "team_db_table"

    id = db.Column(db.Integer, primary_key=True)
    company_id = db.Column(
        db.Integer,
        db.ForeignKey("company_db_table.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    name = db.Column(db.String(100), nullable=False)
    description = db.Column(db.Text, nullable=True)
    cover = db.Column(db.String(255), nullable=True)
    created_by_user_id = db.Column(db.Integer, db.ForeignKey("user_db_table.id"), nullable=True)
    created_at = db.Column(db.DateTime, nullable=False, server_default=func.now())


class TeamMemberDbTable(db.Model):
    """Участник команды; role — 'admin' или 'member'."""

    __tablename__ = "team_member_db_table"
    __table_args__ = (db.UniqueConstraint("team_id", "user_id", name="uq_team_member"),)

    id = db.Column(db.Integer, primary_key=True)
    team_id = db.Column(
        db.Integer,
        db.ForeignKey("team_db_table.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id = db.Column(
        db.Integer,
        db.ForeignKey("user_db_table.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    role = db.Column(db.String(16), nullable=False, default="member", server_default="member")
    created_at = db.Column(db.DateTime, nullable=False, server_default=func.now())


class TeamLinkDbTable(db.Model):
    """Привязка команды к проекту или чату (заполнено ровно одно из двух).

    Пока привязка есть, изменения состава команды повторяются в проекте или чате
    (services/team_sync.py). permissions — права, с которыми добавлять в проект.
    """

    __tablename__ = "team_link_db_table"
    __table_args__ = (
        db.UniqueConstraint("team_id", "project_id", name="uq_team_link_project"),
        db.UniqueConstraint("team_id", "chat_id", name="uq_team_link_chat"),
        db.CheckConstraint(
            "(project_id IS NULL) <> (chat_id IS NULL)", name="ck_team_link_one_target"
        ),
    )

    id = db.Column(db.Integer, primary_key=True)
    team_id = db.Column(
        db.Integer,
        db.ForeignKey("team_db_table.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    project_id = db.Column(
        db.Integer,
        db.ForeignKey("project_db_table.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    chat_id = db.Column(
        db.Integer,
        db.ForeignKey("chat_db_table.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    permissions = db.Column(JSONB, nullable=True)
    created_by_user_id = db.Column(
        db.Integer, db.ForeignKey("user_db_table.id", ondelete="SET NULL"), nullable=True
    )
    created_at = db.Column(db.DateTime, nullable=False, server_default=func.now())


class EmailVerificationDbTable(db.Model):
    """One pending 6-digit email code — three flavors in one table:
    - signup: user_id IS NULL, one active row per email (no account yet);
    - login: user_id is set, purpose='login' — passwordless sign-in for an
      existing, currently logged-out user;
    - profile: user_id is set, purpose='profile' — changing/re-verifying
      the email of a currently logged-in user.
    `login` and `profile` are mutually exclusive by auth state in practice
    (you can't be both logged out requesting a login code and logged in
    changing your email), but `purpose` keeps them from silently
    overwriting each other's row on the rare cross-device overlap. A
    partial unique index enforces one active row per email (signup) or
    per (user_id, purpose) (login/profile) — see the migration.
    """
    __tablename__ = "email_verification_db_table"
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("user_db_table.id", ondelete="CASCADE"))
    purpose = db.Column(db.String(16), nullable=False)
    email = db.Column(db.String(255), nullable=False)
    challenge_id = db.Column(db.String(64), nullable=False)
    code_hash = db.Column(db.String(64), nullable=False)
    sent_at = db.Column(db.DateTime, nullable=False)
    expires_at = db.Column(db.DateTime, nullable=False)
    attempts = db.Column(db.Integer, nullable=False, default=0)
    verified_at = db.Column(db.DateTime)
    consumed_at = db.Column(db.DateTime)


class ContentReportDbTable(db.Model):
    """Immutable user report with a server-captured evidence snapshot.

    target_id is intentionally polymorphic: reports can point to a task,
    chat, or message. The snapshot is kept in JSONB so future
    moderation screens can render the exact content that existed at report time.
    """

    __tablename__ = "content_report_db_table"

    id = db.Column(db.Integer, primary_key=True)
    reporter_user_id = db.Column(
        db.Integer,
        db.ForeignKey("user_db_table.id"),
        nullable=False,
        index=True,
    )
    target_type = db.Column(db.String(16), nullable=False)
    target_id = db.Column(db.Integer, nullable=False)
    reason_code = db.Column(db.String(32), nullable=False)
    reason_text = db.Column(db.Text, nullable=True)
    snapshot = db.Column(JSONB, nullable=False)
    status = db.Column(db.String(16), nullable=False, default="new", server_default="new")
    created_at = db.Column(db.DateTime, nullable=False, server_default=func.now(), index=True)
    reviewed_at = db.Column(db.DateTime, nullable=True)
    reviewed_by_user_id = db.Column(
        db.Integer,
        db.ForeignKey("user_db_table.id"),
        nullable=True,
    )
    review_note = db.Column(db.Text, nullable=True)

    __table_args__ = (
        CheckConstraint(
            "target_type IN ('task', 'chat', 'message')",
            name="ck_content_report_target_type",
        ),
        CheckConstraint(
            "status IN ('new', 'reviewed', 'rejected', 'confirmed')",
            name="ck_content_report_status",
        ),
        UniqueConstraint(
            "reporter_user_id",
            "target_type",
            "target_id",
            name="uq_content_report_reporter_target",
        ),
        Index("ix_content_report_target", "target_type", "target_id"),
    )



class TokensDbTable(db.Model):
    __tablename__ = "tokens_db_table"
    __table_args__ = (
        CheckConstraint(
            "token_type in ('web', 'app')",
            name="ck_tokens_db_table_token_type",
        ),
        CheckConstraint(
            "provider in ('vapid_webpush', 'fcm', 'apns', 'unknown')",
            name="ck_tokens_db_table_provider",
        ),
        CheckConstraint(
            "device_kind in ('mobile', 'desktop', 'unknown')",
            name="ck_tokens_db_table_device_kind",
        ),
        CheckConstraint(
            "platform in ('windows', 'mac', 'android', 'ios', 'unknown')",
            name="ck_tokens_db_table_platform",
        ),
        Index(
            "ix_tokens_db_table_user_type_active",
            "user_id",
            "token_type",
            "is_active",
        ),
    )

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(
        db.Integer,
        db.ForeignKey("user_db_table.id"),
        nullable=False,
        index=True,
    )
    token_type = db.Column(db.String(16), nullable=False)
    provider = db.Column(db.String(32), nullable=False, default="unknown")
    endpoint = db.Column(db.Text, unique=True, index=True)
    token_value = db.Column(db.Text, unique=True, index=True)
    subscription_json = db.Column(JSONB)
    browser = db.Column(db.String(32), default="unknown")
    issued_at = db.Column(db.DateTime, nullable=False, default=datetime.utcnow, index=True)
    updated_at = db.Column(
        db.DateTime,
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )
    device_kind = db.Column(db.String(16), nullable=False, default="unknown")
    platform = db.Column(db.String(16), nullable=False, default="unknown")
    device_id = db.Column(db.String(128))
    is_active = db.Column(db.Boolean, nullable=False, default=True, index=True)
    revoked_at = db.Column(db.DateTime)

class ActiveSessionDbTable(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    target_type = db.Column(db.Integer, index=True)  # 1: "project", 2: "task"
    target_id = db.Column(db.Integer, index=True)  # id проекта или задачи
    user_session_id = db.Column(db.String(25), index=True)
    user_id = db.Column(db.Integer, db.ForeignKey("user_db_table.id"))
    user_name = db.Column(db.String(50))
    user_pic = db.Column(db.Text)

    session_start = db.Column(db.DateTime)


class VideoCallDbTable(db.Model):
    """Видеозвонок по ссылке /call/<room_key>. Сам разговор идёт в LiveKit,
    room_key — имя комнаты там. Войти может любой, у кого есть ссылка."""

    id = db.Column(db.Integer, primary_key=True)
    room_key = db.Column(db.String(32), nullable=False, unique=True, index=True)
    created_by_user_id = db.Column(
        db.Integer,
        db.ForeignKey("user_db_table.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    created_at = db.Column(
        db.DateTime, nullable=False, default=datetime.utcnow, server_default=func.now()
    )


class ProjectDbTable(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    enabled_views = db.Column(JSONB, nullable=False, default=lambda: ["table"], server_default='["table"]')
    owner_id = db.Column(db.Integer, db.ForeignKey("user_db_table.id"), index=True)
    name = db.Column(db.String(200))
    registration_date = db.Column(db.Date)
    deleted = db.Column(
        db.Boolean,
        nullable=False,
        default=False,
        server_default="false",
        index=True,
    )
    deleted_date = db.Column(db.DateTime, nullable=True, index=True)
    project_pic = db.Column(db.Text)
    # Ревизия доски: время последней правки того, что видно на карточках и
    # колонках. Бампится support_functions.touch_board, клиент сравнивает её
    # с сохранённой и перечитывает доску, если пропустил сокет-события.
    last_update_timestamp = db.Column(
        db.DateTime,
        nullable=False,
        default=datetime.now,
        server_default=func.now(),
    )
    currency = db.Column(db.String(10))  # не используется
    # кол-во посещений проекта всеми пользователями
    visits_cnt = db.Column(db.Integer, default=0)
    last_chat_timestamp = db.Column(db.DateTime)

    # публичный доступ в прокт
    public_access_user_flag = db.Column(db.Boolean, default=False)
    public_access_user_key = db.Column(db.String(128))
    public_access_readonly_flag = db.Column(db.Boolean, default=False)
    public_access_readonly_key = db.Column(db.String(128))

    column_list = db.relationship("ColumnDbTable", backref="project_info")
    task_list = db.relationship("TaskDbTable", backref="project_info")
    user_links = db.relationship("UserProjectLinkDbTable", backref="project_info")
    user_task_links = db.relationship(
        "UserTaskLinkDbTable", backref="project_info"
    )  # применяется для того, чтобы с уровня проекта можно было посчитать кол-во непрочитанных нотификаций
    chat_list = db.relationship("ChatDbTable", backref="project_info")

    # Special system project per-user: "Мои задачи"
    is_my_tasks = db.Column(db.Boolean, default=False, nullable=False, index=True)

    business_context = db.Column(db.Text, nullable=True)  # legacy field
    project_knowlendge = db.Column(
        db.Boolean,
        nullable=False,
        default=False,
        server_default="false",
    )

class ColumnDbTable(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    project_id = db.Column(db.Integer, db.ForeignKey("project_db_table.id"), index=True)
    name = db.Column(db.String(200))
    # Порядковые номер колонки на доске
    order_id = db.Column(db.Integer)
    # информация о типе сортировки внутри колонки
    sort_order = db.Column(db.String(20), default="id_desc")
    # сам массив данных, который хранит сортировку задач в колонке
    sort_array = db.Column(db.Text, default="")
    # Поля, отвечают за отображение или скрытие элементов на карточке задачи
    show_date_to = db.Column(db.Boolean, default=True)
    show_date_of_last_shift = db.Column(db.Boolean, default=False)
    show_users = db.Column(db.Boolean, default=True)

    # поле указывает на то, нужно ли архивировать задачи
    active_archivation = db.Column(db.Boolean, default=False)  # не используется

    # тип колонки для выделения finish и decline
    column_type = db.Column(db.String(20))
    color = db.Column(db.String(7), nullable=False, default="#3B82F6", server_default="#3B82F6")

    is_deleted = db.Column(db.Boolean, default=False)

    task_list = db.relationship("TaskDbTable", backref="column_info")
    task_column_history_list = db.relationship(
        "TaskColumnHistoryDbTable", backref="column_info"
    )


class ProjectOwlSettingsDbTable(db.Model):
    """Настройки совят-напоминателей проекта (см. services/task_nudges.py)."""

    __tablename__ = "project_owl_settings_db_table"

    project_id = db.Column(
        db.Integer,
        db.ForeignKey("project_db_table.id", ondelete="CASCADE"),
        primary_key=True,
    )
    settings = db.Column(JSONB, nullable=False, default=dict, server_default="{}")


class ProjectPhaseDbTable(db.Model):
    """Этап проекта: группа задач со своими сроками (см. services/phases.py)."""

    __tablename__ = "project_phase_db_table"

    id = db.Column(db.Integer, primary_key=True)
    project_id = db.Column(
        db.Integer,
        db.ForeignKey("project_db_table.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    name = db.Column(db.String(200), nullable=False)
    description = db.Column(db.Text, nullable=True)
    color = db.Column(db.String(7), nullable=False, default="#3B82F6", server_default="#3B82F6")
    date_from = db.Column(db.Date, nullable=True)
    date_to = db.Column(db.Date, nullable=True)
    order_id = db.Column(db.Integer, nullable=False, default=0, server_default="0")
    # active | done | archived
    status = db.Column(db.String(16), nullable=False, default="active", server_default="active")
    deleted = db.Column(db.Boolean, nullable=False, default=False, server_default="false")
    created_by = db.Column(db.Integer, nullable=True)
    registration_datetime = db.Column(db.DateTime, nullable=False, default=datetime.now, server_default=func.now())


class TaskDbTable(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    project_id = db.Column(
        db.Integer,
        db.ForeignKey("project_db_table.id"),
        nullable=False,
        index=True,
    )
    column_id = db.Column(db.Integer, db.ForeignKey("column_db_table.id"), index=True)
    # Этап проекта, не более одного. Подзадачи того же проекта следуют за главной.
    phase_id = db.Column(
        db.Integer,
        db.ForeignKey("project_phase_db_table.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    phase = db.relationship("ProjectPhaseDbTable")
    column_success_status = db.Column(
        db.Boolean, default=False
    )  # указыват на то, что задаче для этой колонки/статуса была поставлена метка "выполнено"
    children_collapsed = db.Column(db.Boolean, nullable=False, default=False, server_default="false")
    name = db.Column(db.String(200))
    description = db.Column(db.Text)  # устарело
    description_ver = db.Column(db.Integer)  # устарело: версий описания больше нет, см. services/task_documents.py

    # Immutable creation timestamp (set once on task creation)
    registration_datetime = db.Column(db.DateTime, default=datetime.now, index=True)

    date_to = db.Column(db.Date, index=True)  # целевая дата окончания проекта
    date_from = db.Column(db.Date, index=True)  # базовая дата таймера
    # время срока (необязательное): имеет смысл только вместе с date_to
    due_time = db.Column(db.Time, nullable=True)
    # цвет задачи из фиксированной палитры (простой вид задач); None — без цвета
    color = db.Column(db.String(16), nullable=True)
    # Напоминание: за сколько минут до срока прислать пуш (None — не напоминать)
    notify_before_minutes = db.Column(db.Integer, nullable=True)
    # Когда напоминание уже отправлено; сбрасывается при смене срока/времени/настройки
    notify_sent_at = db.Column(db.DateTime, nullable=True)
    # color = db.Column(db.String(20))
    # Дата последнего переноса карточки в новую колонку
    date_of_last_shift = db.Column(db.Date)

    priority = db.Column(db.Integer, nullable=False, default=1, server_default="1")  # Стандартный
    client_id = db.Column(
        db.Integer,
        db.ForeignKey("external_user_db_table.id"),
        nullable=True,
        index=True,
    )

    # Связи
    user_links = db.relationship("UserTaskLinkDbTable", backref="task_info")
    # Теги задачи: many-to-many через task_label_link_db_table, порядок — по имени тега
    labels = db.relationship(
        "LabelsDbTable",
        secondary="task_label_link_db_table",
        order_by="LabelsDbTable.name, LabelsDbTable.id",
        lazy="select",
    )
    # chat_list (ChatDbTable, backref="task_info") удалён 2026-08-18 вместе с
    # ChatDbTable.task_id — чат задачи теперь находится через ChatTaskLinkDbTable
    # (см. chat_helpers.get_task_internal_chat / get_task_for_chat).
    message_list = db.relationship("MessagesDbTable", backref="task_info")
    changes_list = db.relationship("ChangesDbTable", backref="task_info")

    # Files Widget
    count_files = db.Column(db.Integer)  # кол-во файлов

    # List Widget - список, описанный в json
    list_data = db.Column(db.Text, default='{"data": [], "nextId": 1}')

    # id задачи, с которой было делегированиеа
    init_task_id = db.Column(db.Integer)

    # Идентификатор попытки создания, сгенерированный клиентом. Нужен мобильному
    # приложению: задача, созданная офлайн, отправляется повторно при появлении
    # сети, и по этому полю сервер отличает повтор от новой задачи.
    # Аналог frontend_message_id у сообщений (там колонка называется client_id,
    # здесь это имя уже занято FK на CRM-клиента — см. client_id выше).
    frontend_task_id = db.Column(db.String(120), nullable=True)

    # Токен публичной read-only ссылки на задачу. NULL — задача закрыта.
    # Выключение доступа стирает токен, поэтому старая ссылка умирает навсегда.
    public_name = db.Column(db.String(128), nullable=True, unique=True, index=True)

    # Повтор задачи (см. services/task_recurrence.py): правило и id уже
    # созданной следующей копии. -1 — копия создаётся прямо сейчас.
    recurrence = db.Column(JSONB, nullable=True)
    recurrence_next_task_id = db.Column(db.Integer, nullable=True)
    # id первой задачи серии: по нему строится история повторов. Не обнуляется.
    recurrence_series_id = db.Column(db.Integer, nullable=True)
    # Когда задачу выполнили («Готово» или отметка); None — снова в работе.
    completed_at = db.Column(db.DateTime, nullable=True)

    # Мягкое удаление. Кто и когда удалил, хранится в deletion_log
    # (DeletionLogDbTable), физическая чистка — задача шедулера.
    deleted = db.Column(
        db.Boolean, nullable=False, default=False, server_default="false", index=True
    )

    __table_args__ = (
        CheckConstraint(
            "priority IN (1, 2, 3, 4)",
            name="ck_task_priority_valid",
        ),
        Index("ix_task_project_date_to", "project_id", "date_to"),
        Index(
            "ix_task_recurrence_series_id", "recurrence_series_id",
            postgresql_where=text("recurrence_series_id IS NOT NULL"),
        ),
        Index("ix_task_project_date_from", "project_id", "date_from"),
        # Частичный уникальный индекс: два одновременных повтора одной и той же
        # отправки не смогут создать две задачи даже если оба прошли проверку
        # на существование. NULL в уникальный индекс не попадает, поэтому веб,
        # который поле не шлёт, ограничения не замечает.
        Index(
            "uq_task_frontend_task_id",
            "frontend_task_id",
            unique=True,
            postgresql_where=text("frontend_task_id IS NOT NULL"),
        ),
    )

class DescriptionDbTable(db.Model):
    __tablename__ = "description_db_table"

    id = db.Column(db.Integer, primary_key=True)
    task_id = db.Column(db.Integer, db.ForeignKey("task_db_table.id"), index=True)
    version = db.Column(db.Integer, index=True)
    description = db.Column(db.Text)
    # Новый portable-формат (BlockEditor). JSON-строка RichDocument.
    # `description` (HTML) остаётся источником для поиска/legacy/отката на TipTap.
    content_json = db.Column(db.Text, nullable=True)
    editable = db.Column(db.Boolean, default=True)
    is_structured = db.Column(
        db.Boolean,
        nullable=False,
        server_default="false",
        default=False,
    )
    editing_method = db.Column(db.String(16), nullable=True)
    registration_datetime = db.Column(db.DateTime, default=datetime.now)
    user_id = db.Column(db.Integer)
    # Документы задачи (вкладки в блоке описания). Версионирования больше нет:
    # одна запись = один документ; version/editable/task.description_ver —
    # устаревшие колонки, ими никто не пользуется.
    title = db.Column(db.String(120), nullable=True)  # у главного — NULL («Описание»)
    position = db.Column(db.Integer, nullable=False, server_default="0", default=0)
    is_main = db.Column(db.Boolean, nullable=False, server_default="false", default=False)

    __table_args__ = (
        Index("ix_desc_task_version", task_id, version),
        Index("ix_desc_task_editable_id", task_id, editable, id),
        Index(
            "uq_desc_task_main",
            "task_id",
            unique=True,
            postgresql_where=text("is_main"),
        ),
    )


class ExternalUserDbTable(db.Model):
    __tablename__ = "external_user_db_table"

    id = db.Column(db.Integer, primary_key=True)
    source = db.Column(db.String(16), nullable=False)
    source_id = db.Column(db.String(128), nullable=False)
    name = db.Column(db.String(256), nullable=True)
    user_pic = db.Column(db.Text, nullable=True)
    created_at = db.Column(db.DateTime, nullable=False, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)

    __table_args__ = (
        Index("uq_external_user_source_source_id", "source", "source_id", unique=True),
    )


class ChatDbTable(db.Model):
    __tablename__ = "chat_db_table"

    id = db.Column(db.Integer, primary_key=True)
    chat_kind = db.Column(
        db.String(16),
        nullable=False,
        default="task",
        server_default="task",
        index=True,
    )  # client | task | direct | group | call
    channel_type = db.Column(
        db.String(16),
        nullable=False,
        default="internal",
        server_default="internal",
        index=True,
    )  # internal | telegram | whatsapp | external_api | gmail
    project_id = db.Column(
        db.Integer,
        db.ForeignKey("project_db_table.id"),
        nullable=True,
        index=True,
    )
    title = db.Column(db.String(255), nullable=True)
    # Собственная картинка только для group. Остальные виды чатов
    # используют доменные fallback-изображения.
    chat_pic = db.Column(db.Text, nullable=True)
    direct_user_low_id = db.Column(
        db.Integer,
        db.ForeignKey("user_db_table.id"),
        nullable=True,
        index=True,
    )
    direct_user_high_id = db.Column(
        db.Integer,
        db.ForeignKey("user_db_table.id"),
        nullable=True,
        index=True,
    )
    last_message_id = db.Column(
        db.Integer,
        db.ForeignKey("messages_db_table.id"),
        nullable=True,
        index=True,
    )
    last_message_datetime = db.Column(db.DateTime, nullable=True, index=True)
    is_archived = db.Column(db.Boolean, nullable=False, default=False, server_default="false")
    # Мягкое удаление: вместе с задачей/встречей либо самостоятельно для
    # direct/group. Причина и время — в deletion_log.
    deleted = db.Column(
        db.Boolean, nullable=False, default=False, server_default="false", index=True
    )
    created_at = db.Column(db.DateTime, nullable=False, default=datetime.utcnow)
    # внешний идентификатор канала: tg_chat_id, wa_id/phone и т.д.
    channel_peer_id = db.Column(db.String(128), nullable=True, index=True)
    # Расписание баннеров над лентой чата: [{id, type, from, until, payload}].
    # Пишется в момент события (создание встречи/комнаты, карточка в чате),
    # читается вместе со строкой чата без дополнительных запросов. См.
    scheduler = db.Column(JSONB, nullable=False, default=list, server_default="[]")
    user_links = db.relationship("UserChatLinkDbTable", backref="chat_info")
    external_user_links = db.relationship(
        "ExternalUserChatLinkDbTable",
        backref="chat_info",
        cascade="all, delete-orphan",
    )
    message_list = db.relationship(
        "MessagesDbTable",
        backref="chat_info",
        foreign_keys="MessagesDbTable.chat_id",
    )
    last_message = db.relationship(
        "MessagesDbTable",
        foreign_keys=[last_message_id],
        uselist=False,
    )
    __table_args__ = (
        CheckConstraint(
            "chat_kind IN ('client', 'task', 'direct', 'group', 'call')",
            name="ck_chat_kind_valid",
        ),
        CheckConstraint(
            "channel_type IN ('internal', 'telegram', 'whatsapp', 'facebook', 'instagram', 'external_api', 'gmail')",
            name="ck_channel_type_valid",
        ),
        Index(
            "uq_chat_direct_pair_live",
            "direct_user_low_id",
            "direct_user_high_id",
            unique=True,
            postgresql_where=text("chat_kind = 'direct' AND deleted = false"),
            sqlite_where=text("chat_kind = 'direct' AND deleted = false"),
        ),
        Index("ix_chat_project_last_message", "project_id", "last_message_datetime"),
    )


class ChatTaskLinkDbTable(db.Model):
    """
    Связь задачи с чатом. Заменяет ChatDbTable.task_id (см.
    support_scripts/2026_08_18_1_chat_task_link.sql — backfill из старой колонки,
    которая удаляется отдельным шагом support_scripts/2026_08_18_4_drop_chat_task_id.sql
    после проверки всех чтений/записей).

    link_type='task_internal' — внутренний рабочий чат задачи (команда). У
    задачи всегда ровно один — создаётся вместе с задачей, см. create_task_core.
    link_type='client'        — переписка с клиентом, в которой была создана
    задача (/task из client-чата). У задачи максимум один. У одного client-чата
    может быть много задач — отсюда отдельная таблица связей, а не FK на чате.

    UNIQUE(task_id, link_type) — гарантирует "не более одного чата каждого типа
    на задачу" на уровне БД, а не только в python-коде.
    """

    __tablename__ = "chat_task_link_db_table"

    id = db.Column(db.Integer, primary_key=True)
    task_id = db.Column(
        db.Integer,
        db.ForeignKey("task_db_table.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    chat_id = db.Column(
        db.Integer,
        db.ForeignKey("chat_db_table.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    link_type = db.Column(db.String(16), nullable=False)  # task_internal | client
    created_at = db.Column(db.DateTime, nullable=False, server_default=func.now())

    chat_info = db.relationship("ChatDbTable", foreign_keys=[chat_id], uselist=False)

    __table_args__ = (
        UniqueConstraint("task_id", "link_type", name="uq_chat_task_link_task_type"),
        CheckConstraint(
            "link_type IN ('task_internal', 'client')",
            name="ck_chat_task_link_type_valid",
        ),
        Index("ix_chat_task_link_chat", "chat_id"),
    )


class MessagesDbTable(db.Model):
    # у главентствующих сообщений id=answer_id, у подчиненных они различаются
    id = db.Column(db.Integer, primary_key=True)
    # выделяет главентсвующие и подчиненные сообщения
    answer_id = db.Column(db.Integer, index=True)
    frontend_message_id = db.Column("client_id", db.String(120), nullable=True, index=True)
    user_id = db.Column(db.Integer, db.ForeignKey("user_db_table.id"), index=True)
    chat_id = db.Column(db.Integer, db.ForeignKey("chat_db_table.id"), index=True)
    task_id = db.Column(db.Integer, db.ForeignKey("task_db_table.id"), index=True)
    message = db.Column(db.Text)
    # Переводы сообщения по языкам: {"en": {"status": "done|pending|same|failed", "message": "<html>"}}.
    # NULL у подавляющего большинства сообщений — переводы заводятся только при непустой корзине языков чата.
    translations = db.Column(JSONB, nullable=True)
    # Текст автора до исходящего перевода (message тогда уже на языке собеседника).
    # Нужен для правки; читателям не отдаётся.
    original_text = db.Column(db.Text, nullable=True)
    registration_datetime = db.Column(db.DateTime)

    # Дискриминатор ленты: 'message' — обычное сообщение, 'system_card' — системная карточка
    kind = db.Column(
        db.String(16),
        nullable=False,
        default="message",
        server_default="message",
        index=True,
    )
    is_forwarded = db.Column(db.Boolean, nullable=False, default=False, server_default="false")
    # Для system_card: тип карточки (task_status_changed, meeting_soon, file_added, function_result, ...)
    card_type = db.Column(db.String(40), nullable=True)
    # Структурный payload карточки (не HTML)
    card_payload = db.Column(JSONB, nullable=True)

    # Message attachments metadata (list of {id,name,filePath,thumbPath,size,mime,...})
    files_meta = db.Column(JSONB, nullable=True, default=list)

    update_flag = db.Column(db.Boolean, default=False)
    update_message = db.Column(db.Text)
    update_datetime = db.Column(db.DateTime)

    emojies = db.Column(db.Text, default="[]")

    chat_message_links = db.relationship("UserChatLinkDbTable", backref="message_info")
    client_id = db.Column(
        "sender_client_id",
        db.Integer,
        db.ForeignKey("external_user_db_table.id"),
        nullable=True,
        index=True,
    )
    author = db.relationship("UserDbTable", foreign_keys=[user_id], lazy="joined")
    client = db.relationship("ExternalUserDbTable", foreign_keys=[client_id], uselist=False, lazy="joined")
    deleted = db.Column(db.Boolean, default=False)  # флаг удаления сообщения
    # тред: ссылка на родительское сообщение; None — сообщение в основной ленте
    thread_id = db.Column(db.Integer, db.ForeignKey("messages_db_table.id"), nullable=True, index=True)
    # Сообщение отправлено агентом (MCP-клиентом OAuth) от имени user_id. agent_id —
    # client_id OAuth-регистрации, agent_name — его название на момент отправки.
    # У обычных сообщений обе колонки NULL; user_id остаётся владельцем токена.
    agent_id = db.Column(db.String(64), nullable=True)
    agent_name = db.Column(db.String(100), nullable=True)


class ChangesDbTable(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("user_db_table.id"))
    task_id = db.Column(db.Integer, db.ForeignKey("task_db_table.id"))
    change = db.Column(db.Text)
    change_key = db.Column(db.String(80), nullable=True)
    change_params = db.Column(JSONB, nullable=True)
    registration_datetime = db.Column(db.DateTime, default=func.now())


class FileDbTable(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(200))
    # Название файла в папке на сервере
    public_file_name = db.Column(db.String(100))
    registration_datetime = db.Column(db.DateTime, default=func.now())
    # thumbnail reference:
    # - for images: filename stored in TASK_THUMBS/ (usually public_file_name)
    # - for other files: icon filename stored in LOCAL_ACCESS_FILES/thumb/ (e.g. pdf.png)
    thumb_name = db.Column(db.String(200))
    user_id = db.Column(db.Integer, db.ForeignKey("user_db_table.id"))

    # source='task'|'chat'|'project', source_id=id записи-источника
    source = db.Column(db.String(20))
    source_id = db.Column(db.Integer, index=True)
    # Idempotency key for durable mobile attachment uploads.
    frontend_file_id = db.Column(db.String(64), nullable=True, index=True)

    file_content = db.Column(db.Text, nullable=True)
    # Универсальные свойства медиа (например, imageWidth/imageHeight).
    meta = db.Column(JSONB, nullable=False, default=dict, server_default="{}")

    __table_args__ = (
        Index(
            "uq_file_frontend_source",
            "user_id", "source", "source_id", "frontend_file_id",
            unique=True,
            postgresql_where=frontend_file_id.isnot(None),
        ),
    )


class ChatMessagePinDbTable(db.Model):
    message_id = db.Column(db.Integer, db.ForeignKey("messages_db_table.id", ondelete="CASCADE"), primary_key=True)
    pinned_at = db.Column(db.DateTime(timezone=True), nullable=False, server_default=db.func.now())


class MessageFileLinkDbTable(db.Model):
    """A message-level authorization link to a stored file.

    Forwarded messages reuse the original file row and bytes. This link lets
    members of the destination chat access that file without changing the
    file's original owner or storage source.
    """

    __tablename__ = "message_file_link_db_table"

    message_id = db.Column(
        db.Integer,
        db.ForeignKey("messages_db_table.id", ondelete="CASCADE"),
        primary_key=True,
    )
    file_id = db.Column(
        db.Integer,
        db.ForeignKey("file_db_table.id", ondelete="CASCADE"),
        primary_key=True,
        index=True,
    )


class LabelsDbTable(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    project_id = db.Column(db.Integer)
    name = db.Column(db.String(200))
    color = db.Column(db.String(50))
    # Скрытый ярлык не предлагается при выборе, но остаётся на старых задачах
    visible = db.Column(db.Boolean, nullable=False, default=True, server_default=db.true())


class TaskLabelLinkDbTable(db.Model):
    """Связь задача↔тег (many-to-many). PK (task_id, label_id) отдаёт быстрый
    «теги задачи», индекс по label_id — быстрый «задачи тега» для фильтров."""

    __tablename__ = "task_label_link_db_table"

    task_id = db.Column(
        db.Integer,
        db.ForeignKey("task_db_table.id", ondelete="CASCADE"),
        primary_key=True,
    )
    label_id = db.Column(
        db.Integer,
        db.ForeignKey("labels_db_table.id", ondelete="CASCADE"),
        primary_key=True,
        index=True,
    )


class CustomFieldDbTable(db.Model):
    """Кастомное поле задачи; определение живёт на уровне проекта.

    type: text | number | date | select | multiselect | person.
    config: для select/multiselect — {"options": [{"name", "color", "emoji", "deleted"}]},
    для number — {"decimals": int|None, "unit": str|None}. Варианты списка лежат здесь,
    а в значении задачи хранится сам текст варианта (см. services/custom_fields.py).
    """

    __tablename__ = "custom_field_db_table"

    id = db.Column(db.Integer, primary_key=True)
    project_id = db.Column(
        db.Integer,
        db.ForeignKey("project_db_table.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    name = db.Column(db.String(200), nullable=False)
    type = db.Column(db.String(20), nullable=False)
    position = db.Column(db.Integer, nullable=False, default=0, server_default="0")
    config = db.Column(JSONB, nullable=False, default=dict, server_default=text("'{}'::jsonb"))
    # Мягкое удаление: значения остаются, поле можно вернуть (restore_deleted.py).
    deleted_at = db.Column(db.DateTime, nullable=True)


class TaskCustomFieldValueDbTable(db.Model):
    """Значение кастомного поля у задачи. Заполняется одна value_* колонка по типу поля.
    Для multiselect и нескольких людей — по строке на каждый выбранный элемент."""

    __tablename__ = "task_custom_field_value_db_table"

    id = db.Column(db.Integer, primary_key=True)
    task_id = db.Column(
        db.Integer,
        db.ForeignKey("task_db_table.id", ondelete="CASCADE"),
        nullable=False,
    )
    field_id = db.Column(
        db.Integer,
        db.ForeignKey("custom_field_db_table.id", ondelete="CASCADE"),
        nullable=False,
    )
    value_text = db.Column(db.Text)
    value_number = db.Column(db.Float)
    value_date = db.Column(db.Date)
    value_user_id = db.Column(db.Integer, db.ForeignKey("user_db_table.id", ondelete="SET NULL"))

    __table_args__ = (
        Index("ix_task_custom_field_value_task_field", "task_id", "field_id"),
        Index("ix_task_custom_field_value_field", "field_id"),
    )


class ImportBatchDbTable(db.Model):
    """Один запуск импорта задач (см. services/import_batches.py и ImporterKafka)."""

    __tablename__ = "import_batch_db_table"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("user_db_table.id", ondelete="CASCADE"), nullable=False, index=True)
    project_id = db.Column(db.Integer, db.ForeignKey("project_db_table.id", ondelete="CASCADE"), nullable=False, index=True)
    source = db.Column(db.String(20), nullable=False)
    file_name = db.Column(db.String(255), nullable=False, default="", server_default="")
    status = db.Column(db.String(20), nullable=False)  # см. STATUS_* в services/import_batches.py
    created_project = db.Column(db.Boolean, nullable=False, default=False, server_default="false")
    total = db.Column(db.Integer, nullable=False, default=0, server_default="0")
    processed = db.Column(db.Integer, nullable=False, default=0, server_default="0")
    report = db.Column(JSONB, nullable=False, default=dict)
    created_at = db.Column(db.DateTime, nullable=False, default=datetime.now, server_default=func.now())
    updated_at = db.Column(db.DateTime, nullable=False, default=datetime.now, onupdate=datetime.now, server_default=func.now())


class ImportItemDbTable(db.Model):
    """Задача, созданная импортом: ключ строки файла для защиты от дублей и отката."""

    __tablename__ = "import_item_db_table"

    id = db.Column(db.Integer, primary_key=True)
    batch_id = db.Column(db.Integer, db.ForeignKey("import_batch_db_table.id", ondelete="CASCADE"), nullable=False, index=True)
    task_id = db.Column(db.Integer, db.ForeignKey("task_db_table.id", ondelete="CASCADE"), nullable=False, index=True)
    source_system = db.Column(db.String(20), nullable=False)
    source_id = db.Column(db.String(220), nullable=False)


class VoiceInputDbTable(db.Model):
    """Ввод пользователя для агента (голос или текст) и реакция на него.

    Реакцию готовит VoiceAgentKafka; см. services/voice_inputs.py.
    """

    __tablename__ = "voice_input_db_table"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("user_db_table.id", ondelete="CASCADE"), nullable=False, index=True)
    source = db.Column(db.String(10), nullable=False, default="voice", server_default="voice")  # voice | text
    text = db.Column(db.Text, nullable=False)
    kind = db.Column(db.String(20))  # news | analysis | command | unclear; пока агент не разобрал — NULL
    status = db.Column(db.String(10), nullable=False, default="queued", server_default="queued")  # queued | done | failed
    reply = db.Column(JSONB, nullable=False, default=dict)  # {"summary": str, "actions": [...]}
    dismissed = db.Column(db.Boolean, nullable=False, default=False, server_default="false")
    created_at = db.Column(db.DateTime, nullable=False, default=datetime.now, server_default=func.now())
    updated_at = db.Column(db.DateTime, nullable=False, default=datetime.now, onupdate=datetime.now, server_default=func.now())

    __table_args__ = (Index("ix_voice_input_user_created", "user_id", "created_at"),)


class ProjectInvitationDbTable(db.Model):
    __tablename__ = "project_invitation_db_table"

    id = db.Column(db.Integer, primary_key=True)
    project_id = db.Column(
        db.Integer,
        db.ForeignKey("project_db_table.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    invited_by_user_id = db.Column(
        db.Integer,
        db.ForeignKey("user_db_table.id"),
        nullable=False,
    )
    email = db.Column(db.Text, nullable=False, index=True)
    token = db.Column(db.Text, nullable=False, unique=True)
    created_at = db.Column(db.DateTime, nullable=False, server_default=func.now())
    expires_at = db.Column(db.DateTime, nullable=False)
    accepted_at = db.Column(db.DateTime, nullable=True)
    revoked = db.Column(db.Boolean, nullable=False, default=False, server_default="false")

    # Права участника, зафиксированные в момент приглашения (snake_case ключи
    # PERMISSION_FIELDS). Пустой словарь означает инвайт, выданный до появления
    # колонки: при принятии тогда остаются дефолты UserProjectLinkDbTable.
    permissions = db.Column(JSONB, nullable=False, default=dict, server_default="{}")

class UserProjectLinkDbTable(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("user_db_table.id"), index=True)
    project_id = db.Column(db.Integer, db.ForeignKey("project_db_table.id"), index=True)
    active_column_id = db.Column(db.Integer)
    active_column_ids = db.Column(JSONB, nullable=True, default=list)
    # Ручной порядок проектов в левой колонке (drag-n-drop); NULL — в конец
    sort_order = db.Column(db.Integer, nullable=True)
    last_activity = db.Column(db.DateTime, default=func.now())

    # ДОПОЛНиТЕЛЬНЫЕ НАСТРОЙКИ ПРОЕКТА
    # последний раз, когда пользователь посещал проект
    last_visit_date = db.Column(db.DateTime, default=func.now())

    # настройки информирования
    inform_about_expired_tasks = db.Column(db.Boolean, default=True)
    inform_about_upcoming_tasks = db.Column(db.Boolean, default=True)
    inform_about_todays_tasks = db.Column(db.Boolean, default=True)

    # прочие настройки
    favourite_editing_method = db.Column(db.String(16), default="auto")
    # Персональный фильтр «показывать только мои задачи» в витринах проекта
    # (доска/гантт). Не путать с ProjectDbTable.is_my_tasks — то системный
    # личный проект пользователя, а это настройка отображения чужого проекта.
    show_my_tasks = db.Column(
        db.Boolean,
        nullable=False,
        default=False,
        server_default="false",
    )
    # Персональный вид задач проекта: "board" — канбан-доска, "table" — таблица, "list" — список
    # статусов (по одному на экран).
    board_view = db.Column(
        db.String(16),
        nullable=False,
        default="board",
        server_default="board",
    )
    # Персональный фильтр задач проекта (query-string панели фильтров: statuses, user_ids,
    # labels, priorities и т.д.). Один на все виды и все устройства пользователя;
    # пустая строка — фильтра нет.
    task_filter = db.Column(
        db.Text,
        nullable=False,
        default="",
        server_default="",
    )
    # Разрешения
    p_create_task = db.Column(db.Boolean, default=True)
    p_create_channels = db.Column(
        db.Boolean, nullable=False, default=True, server_default="true"
    )
    p_update_dates = db.Column(db.Boolean, default=True)
    p_update_column = db.Column(db.Boolean, default=True)
    p_update_priority = db.Column(db.Boolean, default=True)
    p_update_label = db.Column(db.Boolean, default=True)    
    p_project_settings_entrance = db.Column(db.Boolean, default=True)

    # Когда пользователь в последний раз открывал панель изменений (колокольчик)
    last_changes_view_at = db.Column(db.DateTime, default=func.now())

    # UI-настройки панелей (JSONB, ключи: channelsSidebarOpen, knowledgeSidebarOpen, ...)
    panels_settings = db.Column(JSONB, nullable=False, default=dict)


class UserTaskLinkDbTable(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("user_db_table.id"), index=True)
    project_id = db.Column(db.Integer, db.ForeignKey("project_db_table.id"), index=True)
    task_id = db.Column(db.Integer, db.ForeignKey("task_db_table.id"), index=True)
    created_at = db.Column(
        db.DateTime,
        nullable=False,
        default=datetime.now,
        server_default=func.now(),
        index=True,
    )
    # Единственный ответственный пользователь задачи.
    is_responsible = db.Column(db.Boolean, nullable=False, default=False, server_default="false")

    show_emoji = db.Column(db.Boolean, default=False, nullable=False) # показывать ли пользоваелю сердечко на диалоге, чтобы он понял, что его лайкнули
    needs_answer = db.Column(db.Boolean, default=False, nullable=False) # чат ожидает ответа (per-user)

    change_ntfc = db.Column(db.Integer, default=0)
    last_change_datetime = db.Column(db.DateTime)
    change_action = db.Column(db.String(50), default="")

    # Когда пользователь последний раз открывал задачу. NULL — его добавили, а он ещё не заходил:
    # на досках такая задача помечается как новая. Значения по умолчанию нет намеренно:
    # создатель и тот, кто подписался сам, получают время сразу, добавленного кем-то — NULL.
    last_visit = db.Column(db.DateTime, nullable=True)
    last_message_id = db.Column(
        db.Integer,
        db.ForeignKey("messages_db_table.id"),
        nullable=True,
        index=True,
    )
    last_message_datetime = db.Column(db.DateTime, nullable=True)

    # Указывает на то, активна ли связка. Становится False, когда пользователь покидает проект
    # по неактивным связкам не отправляются уведомления
    active = db.Column(db.Boolean, default=True)

    __table_args__ = (
        Index("ix_user_task_link_user_created_at", "user_id", "created_at"),
        Index("ix_user_task_link_user_project_created_at", "user_id", "project_id", "created_at"),
    )


class UserChatLinkDbTable(db.Model):
    __tablename__ = "user_chat_link_db_table"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("user_db_table.id"), index=True)
    chat_id = db.Column(db.Integer, db.ForeignKey("chat_db_table.id"), index=True)

    message_ntfc = db.Column(db.Integer, default=0)
    # Phase 3a: read-cursor. Unread is derivable as COUNT(messages in chat with
    # id > last_read_message_id, not authored by this user, not deleted).
    # message_ntfc is kept as a denormalized cache recomputed from this cursor.
    last_read_message_id = db.Column(db.Integer, nullable=True)
    last_message_id = db.Column(
        db.Integer,
        db.ForeignKey("messages_db_table.id"),
        nullable=True,
        index=True,
    )
    last_message_datetime = db.Column(db.DateTime, nullable=True)
    show_emoji = db.Column(db.Boolean, default=False, nullable=False)
    needs_answer = db.Column(db.Boolean, default=False, nullable=False)
    last_visit = db.Column(db.DateTime, default=func.now())
    active = db.Column(db.Boolean, default=True)
    # Personal folder state.  Unlike ChatDbTable.is_archived (which closes an
    # external channel for everybody), this affects only this user's list.
    archived = db.Column(
        db.Boolean,
        default=False,
        nullable=False,
        server_default="false",
        index=True,
    )
    # Message ids hidden for this user after reporting. This is deliberately
    # kept on the per-user/per-chat link so message feeds can filter without a
    # join against the content-report history table.
    reported_message_ids = db.Column(
        JSONB,
        nullable=False,
        default=list,
        server_default="[]",
    )
    # Id баннеров ChatDbTable.scheduler, которые этот пользователь закрыл
    # крестиком или снял входом в комнату. scheduler общий на весь чат, поэтому
    dismissed_banners = db.Column(
        JSONB,
        nullable=False,
        default=list,
        server_default="[]",
    )
    channel_role = db.Column(db.String(20), default="member")

    # Только для chat_kind='client'. Текущий оператор клиентского чата — тот,
    # кто видит ChatComposer и может писать клиенту; остальные участники
    # (подписчики связанных задач, разрешённые участники канала) получают
    # доступ на чтение через этот же UserChatLink, но is_operator=False.
    # Ответственность за клиента заменяет отдельное поле can_write: для
    # client-чата is_operator уже и есть право писать, для остальных видов
    # чата composer решается их обычными правилами, это поле не участвует.
    is_operator = db.Column(db.Boolean, nullable=False, default=False, server_default="false")
    assigned_at = db.Column(db.DateTime, nullable=True)
    # Язык, на котором пользователь читает этот чат ('en', 'ru', 'ka' ...); NULL — переводчик выключен.
    translate_to = db.Column(db.String(8), nullable=True)
    # Язык собеседника: определяется при включении переводчика, меняется вручную.
    # Мои сообщения при translate_write переводятся на него.
    translate_from = db.Column(db.String(8), nullable=True)
    translate_write = db.Column(db.Boolean, nullable=False, default=True, server_default="true")

    __table_args__ = (
        UniqueConstraint("user_id", "chat_id", name="uq_user_chat_link_user_chat"),
        Index("ix_user_chat_link_user_active_archived", "user_id", "active", "archived"),
    )


class ExternalUserChatLinkDbTable(db.Model):
    """Связь внешнего пользователя Telegram/WhatsApp с чатом.

    Внутренние пользователи продолжают связываться через UserChatLinkDbTable.
    Эта таблица не участвует в правах доступа Branzy и нужна только для
    состава внешней переписки и маршрутизации сообщений.
    """

    __tablename__ = "external_user_chat_link_db_table"

    id = db.Column(db.Integer, primary_key=True)
    external_user_id = db.Column(
        db.Integer,
        db.ForeignKey("external_user_db_table.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    chat_id = db.Column(
        db.Integer,
        db.ForeignKey("chat_db_table.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    channel_role = db.Column(db.String(20), nullable=False, default="member", server_default="member")
    first_seen_at = db.Column(db.DateTime, nullable=False, server_default=func.now())
    last_seen_at = db.Column(db.DateTime, nullable=False, server_default=func.now())
    active = db.Column(db.Boolean, nullable=False, default=True, server_default="true")

    external_user = db.relationship(
        "ExternalUserDbTable",
        foreign_keys=[external_user_id],
        backref="chat_links",
        uselist=False,
    )

    __table_args__ = (
        UniqueConstraint(
            "chat_id",
            "external_user_id",
            name="uq_external_user_chat_link_chat_user",
        ),
        CheckConstraint(
            "channel_role IN ('member', 'from', 'to', 'cc')",
            name="ck_external_user_chat_link_role",
        ),
    )


class TaskToTaskLinkDbTable(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    master_task_id = db.Column(
        db.Integer, db.ForeignKey("task_db_table.id"), index=True
    )
    slave_task_id = db.Column(db.Integer, db.ForeignKey("task_db_table.id"), index=True)
    link_desc = db.Column(db.String(50), default="")


class TaskDependencyDbTable(db.Model):
    """«Задача blocker блокирует задачу blocked»: blocked ждёт, пока blocker не завершена.

    Отдельная таблица, а не тип в TaskToTaskLinkDbTable: ту читают иерархия, аналитика и
    копирование подзадач, и зависимость не должна появиться там как подзадача.
    """

    __table_args__ = (
        db.UniqueConstraint("blocker_task_id", "blocked_task_id", name="uq_task_dependency_pair"),
    )

    id = db.Column(db.Integer, primary_key=True)
    blocker_task_id = db.Column(db.Integer, db.ForeignKey("task_db_table.id"), nullable=False, index=True)
    blocked_task_id = db.Column(db.Integer, db.ForeignKey("task_db_table.id"), nullable=False, index=True)
    created_by = db.Column(db.Integer, nullable=True)
    created_at = db.Column(db.DateTime, default=datetime.now)


class TaskColumnHistoryDbTable(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    task_id = db.Column(db.Integer, db.ForeignKey("task_db_table.id"))
    column_id = db.Column(db.Integer, db.ForeignKey("column_db_table.id"))
    # date, when task for a first time get's into column
    start_timestamp = db.Column(db.DateTime, default=func.now())
    # date when task get into column for the last time
    # relevant for cases, when task leaves column, but returns there after some time
    last_timestamp = db.Column(db.DateTime)
    # date, when task leaves column, null if task is still in column
    finish_timestamp = db.Column(db.DateTime)
    # summarize, how many times task gets into column
    cnt_times_in_column = db.Column(db.Integer)
    # accumulated time in column. Apeares, when task leaves column
    acc_time_in_column = db.Column(db.Interval)

    prev_column_id = db.Column(db.Integer)
    next_column_id = db.Column(db.Integer)

############################################## ANALYTICS CACHE ##############################################
class AnalyticsCacheDbTable(db.Model):
    __tablename__ = "analytics_cache_db_table"
    id = db.Column(db.Integer, primary_key=True)
    project_id = db.Column(
        db.Integer,
        db.ForeignKey("project_db_table.id", ondelete="CASCADE"),
        index=True,
    )
    tab_key = db.Column(db.String(32), index=True)  # 'overview', 'by_users', 'by_labels'
    payload = db.Column(JSONB)  # закэшированный срез
    refreshed_at = db.Column(db.DateTime, default=func.now())
    # можно хранить ещё версию схемы, если будешь менять формат
    schema_version = db.Column(db.Integer, default=1)

Index(
    "ux_analytics_cache_project_tab",
    AnalyticsCacheDbTable.project_id,
    AnalyticsCacheDbTable.tab_key,
    unique=True,
)

############################################### LICENSES ##############################################
class LicenseCatalogDbTable(db.Model):
    """Commercial catalog. One row is one purchasable subscription SKU."""

    __tablename__ = "license_catalog_db_table"

    id = db.Column(db.Integer, primary_key=True)
    code = db.Column(db.String(64), nullable=False, unique=True, index=True)
    name = db.Column(db.String(128), nullable=False)
    description = db.Column(db.Text, nullable=True)
    license_type = db.Column(db.String(16), nullable=False, index=True)
    billing_period = db.Column(db.String(16), nullable=False, index=True)
    seats_count = db.Column(db.Integer, nullable=False)
    base_price_per_seat = db.Column(db.Numeric(12, 2), nullable=False)
    billing_months = db.Column(db.SmallInteger, nullable=False)
    discount_percent = db.Column(db.Numeric(5, 2), nullable=False, default=0)
    gross_amount = db.Column(db.Numeric(12, 2), nullable=False)
    discount_amount = db.Column(db.Numeric(12, 2), nullable=False, default=0)
    price_amount = db.Column(db.Numeric(12, 2), nullable=False)
    currency = db.Column(db.String(3), nullable=False, default="USD")
    paddle_price_id = db.Column(db.String(64), nullable=True, unique=True)
    # App Store product ID of the matching auto-renewable subscription (personal plans only).
    apple_product_id = db.Column(db.String(128), nullable=True, unique=True)
    # Google Play subscription ID and base plan ID of the matching plan (personal plans only).
    google_product_id = db.Column(db.String(128), nullable=True)
    google_base_plan_id = db.Column(db.String(64), nullable=True)
    is_active = db.Column(db.Boolean, nullable=False, default=True, index=True)
    sort_order = db.Column(db.Integer, nullable=False, default=0)
    created_at = db.Column(db.DateTime, nullable=False, server_default=func.now())
    updated_at = db.Column(
        db.DateTime,
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    __table_args__ = (
        CheckConstraint(
            "license_type IN ('personal', 'team')",
            name="ck_license_catalog_type",
        ),
        CheckConstraint(
            "billing_period IN ('month', 'year')",
            name="ck_license_catalog_period",
        ),
        CheckConstraint(
            "(license_type = 'personal' AND seats_count = 1) OR "
            "(license_type = 'team' AND seats_count IN (2, 3, 5, 7, 10, 20, 30, 50, 70, 100, 200, 300))",
            name="ck_license_catalog_seats",
        ),
        CheckConstraint("billing_months IN (1, 12)", name="ck_license_catalog_billing_months"),
        CheckConstraint(
            "discount_percent >= 0 AND discount_percent < 100",
            name="ck_license_catalog_discount_percent",
        ),
        CheckConstraint(
            "base_price_per_seat >= 0 AND gross_amount >= 0 "
            "AND discount_amount >= 0 AND price_amount >= 0 "
            "AND price_amount <= gross_amount",
            name="ck_license_catalog_amounts",
        ),
    )


class LicenseDbTable(db.Model):
    """Purchased license and its current entitlement / renewal state."""

    __tablename__ = "license_db_table"

    id = db.Column(db.Integer, primary_key=True)
    catalog_id = db.Column(
        db.Integer,
        db.ForeignKey("license_catalog_db_table.id"),
        nullable=False,
        index=True,
    )
    owner_user_id = db.Column(
        db.Integer,
        db.ForeignKey("user_db_table.id"),
        nullable=False,
        index=True,
    )
    # Set for team licenses (the company owns the subscription); NULL for personal.
    company_id = db.Column(
        db.Integer,
        db.ForeignKey("company_db_table.id"),
        nullable=True,
        index=True,
    )
    catalog_code = db.Column(db.String(64), nullable=False)
    license_type = db.Column(db.String(16), nullable=False)
    billing_period = db.Column(db.String(16), nullable=False)
    seats_count = db.Column(db.Integer, nullable=False)
    base_price_per_seat = db.Column(db.Numeric(12, 2), nullable=False)
    billing_months = db.Column(db.SmallInteger, nullable=False)
    discount_percent = db.Column(db.Numeric(5, 2), nullable=False)
    gross_amount = db.Column(db.Numeric(12, 2), nullable=False)
    discount_amount = db.Column(db.Numeric(12, 2), nullable=False)
    price_amount = db.Column(db.Numeric(12, 2), nullable=False)
    currency = db.Column(db.String(3), nullable=False)
    status = db.Column(db.String(32), nullable=False, default="pending", index=True)
    auto_renew = db.Column(db.Boolean, nullable=False, default=True)
    period_started_at = db.Column(db.DateTime, nullable=True)
    period_ends_at = db.Column(db.DateTime, nullable=True, index=True)
    next_payment_at = db.Column(db.DateTime, nullable=True, index=True)
    provider = db.Column(db.String(32), nullable=True)
    provider_subscription_id = db.Column(db.String(128), nullable=True, unique=True)
    cancelled_at = db.Column(db.DateTime, nullable=True)
    created_at = db.Column(db.DateTime, nullable=False, server_default=func.now())
    updated_at = db.Column(
        db.DateTime,
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    catalog = db.relationship("LicenseCatalogDbTable", lazy="joined")

    __table_args__ = (
        CheckConstraint(
            "license_type IN ('personal', 'team')",
            name="ck_license_type",
        ),
        CheckConstraint(
            "billing_period IN ('month', 'year')",
            name="ck_license_billing_period",
        ),
        CheckConstraint("seats_count > 0", name="ck_license_seats_count"),
        CheckConstraint("billing_months IN (1, 12)", name="ck_license_billing_months"),
        CheckConstraint(
            "discount_percent >= 0 AND discount_percent < 100",
            name="ck_license_discount_percent",
        ),
        CheckConstraint(
            "base_price_per_seat >= 0 AND gross_amount >= 0 "
            "AND discount_amount >= 0 AND price_amount >= 0 "
            "AND price_amount <= gross_amount",
            name="ck_license_amounts",
        ),
        CheckConstraint(
            "status IN ('pending', 'active', 'past_due', 'cancel_at_period_end', 'expired', 'canceled')",
            name="ck_license_status",
        ),
        Index("ix_license_owner_status", "owner_user_id", "status"),
    )


class UserLicenceDbTable(db.Model):
    """A concrete seat in a purchased license and its current assignee."""

    __tablename__ = "user_licence_db_table"

    id = db.Column(db.Integer, primary_key=True)
    license_id = db.Column(
        db.Integer,
        db.ForeignKey("license_db_table.id"),
        nullable=False,
        index=True,
    )
    seat_number = db.Column(db.Integer, nullable=False)
    is_owner_seat = db.Column(db.Boolean, nullable=False, default=False)
    user_id = db.Column(db.Integer, db.ForeignKey("user_db_table.id"), nullable=True, index=True)
    status = db.Column(db.String(16), nullable=False, default="available", index=True)
    assigned_by_user_id = db.Column(db.Integer, db.ForeignKey("user_db_table.id"), nullable=True)
    assigned_at = db.Column(db.DateTime, nullable=True)
    released_at = db.Column(db.DateTime, nullable=True)
    created_at = db.Column(db.DateTime, nullable=False, server_default=func.now())
    updated_at = db.Column(
        db.DateTime,
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    license = db.relationship("LicenseDbTable", foreign_keys=[license_id], lazy="joined")

    __table_args__ = (
        UniqueConstraint("license_id", "seat_number", name="uq_user_licence_seat"),
        UniqueConstraint("license_id", "user_id", name="uq_user_licence_user"),
        CheckConstraint("seat_number > 0", name="ck_user_licence_seat_number"),
        CheckConstraint(
            "(seat_number = 1 AND is_owner_seat = true) OR "
            "(seat_number > 1 AND is_owner_seat = false)",
            name="ck_user_licence_owner_seat",
        ),
        CheckConstraint(
            "(status = 'available' AND user_id IS NULL) OR "
            "(status = 'assigned' AND user_id IS NOT NULL)",
            name="ck_user_licence_assignment",
        ),
        Index("ix_user_licence_user_status", "user_id", "status"),
    )


class LicencePaymentsDbTable(db.Model):
    """Immutable payment attempts and their provider state for a license."""

    __tablename__ = "licence_payments_db_table"

    id = db.Column(db.Integer, primary_key=True)
    license_id = db.Column(
        db.Integer,
        db.ForeignKey("license_db_table.id"),
        nullable=False,
        index=True,
    )
    payment_kind = db.Column(db.String(16), nullable=False)
    status = db.Column(db.String(16), nullable=False, default="created", index=True)
    amount = db.Column(db.Numeric(12, 2), nullable=False)
    currency = db.Column(db.String(3), nullable=False)
    provider = db.Column(db.String(32), nullable=True)
    provider_payment_id = db.Column(db.String(128), nullable=True)
    provider_subscription_id = db.Column(db.String(128), nullable=True)
    idempotency_key = db.Column(db.String(128), nullable=False, unique=True)
    checkout_url = db.Column(db.Text, nullable=True)
    checkout_expires_at = db.Column(db.DateTime, nullable=True)
    provider_payload = db.Column(JSONB, nullable=True)
    error_code = db.Column(db.String(64), nullable=True)
    error_message = db.Column(db.Text, nullable=True)
    billing_period_started_at = db.Column(db.DateTime, nullable=True)
    billing_period_ends_at = db.Column(db.DateTime, nullable=True)
    created_at = db.Column(db.DateTime, nullable=False, server_default=func.now())
    paid_at = db.Column(db.DateTime, nullable=True)
    failed_at = db.Column(db.DateTime, nullable=True)

    license = db.relationship("LicenseDbTable", foreign_keys=[license_id], lazy="joined")

    __table_args__ = (
        CheckConstraint(
            "payment_kind IN ('initial', 'renewal', 'manual', 'refund')",
            name="ck_licence_payment_kind",
        ),
        CheckConstraint(
            "status IN ('created', 'pending', 'succeeded', 'failed', 'canceled', 'refunded')",
            name="ck_licence_payment_status",
        ),
        CheckConstraint("amount >= 0", name="ck_licence_payment_amount"),
        UniqueConstraint("provider", "provider_payment_id", name="uq_licence_payment_provider_id"),
        Index("ix_licence_payment_license_created", "license_id", "created_at"),
    )


class PaddleWebhookEventDbTable(db.Model):
    """Persist Paddle events once so retried notifications are idempotent."""

    __tablename__ = "paddle_webhook_event_db_table"

    event_id = db.Column(db.String(64), primary_key=True)
    event_type = db.Column(db.String(64), nullable=False, index=True)
    occurred_at = db.Column(db.DateTime, nullable=True, index=True)
    payload = db.Column(JSONB, nullable=False)
    processed_at = db.Column(db.DateTime, nullable=False, server_default=func.now())


class AppleNotificationEventDbTable(db.Model):
    """App Store Server Notification V2, stored once so Apple's retries are idempotent."""

    __tablename__ = "apple_notification_event_db_table"

    notification_uuid = db.Column(db.String(64), primary_key=True)
    notification_type = db.Column(db.String(64), nullable=False, index=True)
    subtype = db.Column(db.String(64), nullable=True)
    environment = db.Column(db.String(16), nullable=True)
    payload = db.Column(JSONB, nullable=False)
    processed_at = db.Column(db.DateTime, nullable=False, server_default=func.now())
























class DeletionLogDbTable(db.Model):
    """Журнал мягких удалений (см. services/soft_delete.py).

    На сущностях (задача, чат, сообщение, запись, проект) хранится
    только флаг deleted — он нужен фильтрам отображения. Кто, когда и какой
    цепочкой удалил, живёт здесь: по этой таблице шедулер решает, что пора
    чистить физически, а restore_deleted.py откатывает удалённое по
    пользователю и периоду. Когда шедулер физически стёр сущность, он удаляет и
    её строку из журнала: в журнале остаётся только то, что ещё можно откатить.
    """

    __tablename__ = "deletion_log"
    __table_args__ = (
        Index("ix_deletion_log_user_time", "deleted_by", "deleted_at"),
        Index("ix_deletion_log_entity", "entity_type", "entity_id"),
        Index("ix_deletion_log_status_time", "status", "deleted_at"),
    )

    id = db.Column(db.BigInteger, primary_key=True)
    # Одно действие пользователя = один batch_id (удаление проекта с содержимым,
    # массовое удаление задач, «удалить последующие» для серии встреч).
    batch_id = db.Column(UUID(as_uuid=True), nullable=False, index=True)
    # project | column | phase | task | chat | message | record
    entity_type = db.Column(db.String(16), nullable=False)
    entity_id = db.Column(db.Integer, nullable=False)
    project_id = db.Column(db.Integer, nullable=True, index=True)
    deleted_by = db.Column(db.Integer, db.ForeignKey("user_db_table.id"), nullable=True)
    deleted_at = db.Column(db.DateTime, nullable=False, default=datetime.utcnow)
    # direct — пользователь удалил сам; cascade — удалено вместе с родителем
    # (чат задачи или встречи), root_* указывает на этого родителя.
    cause = db.Column(db.String(8), nullable=False, default="direct", server_default="direct")
    root_type = db.Column(db.String(16), nullable=True)
    root_id = db.Column(db.Integer, nullable=True)
    # Что нужно для отката: колонка и позиция в sort_array и т.п.
    meta = db.Column(JSONB, nullable=True)
    # deleted | restored. Строки стёртых физически сущностей шедулер удаляет из
    # журнала совсем (SchedulerFlaskApp/purge.py).
    status = db.Column(db.String(12), nullable=False, default="deleted", server_default="deleted")
    restored_at = db.Column(db.DateTime, nullable=True)
    restored_by = db.Column(db.Integer, nullable=True)


class TaskAssignmentDbTable(db.Model):
    """Поручение человеку вне проекта задачи. Участия в задаче и доступа к ней не даёт.

    status в базе: draft | sent | accepted | returned. «На согласовании» и «согласовано»
    не хранятся, а читаются из согласования approval_id (services/assignments.py).
    Пока поручение не принято, оно у задачи одно (один получатель). Колонки с user_id
    без внешнего ключа, как у согласований.
    """

    __tablename__ = "task_assignment_db_table"
    __table_args__ = (
        db.Index(
            "uq_task_assignment_open", "task_id", unique=True,
            postgresql_where=db.text("status <> 'accepted'"),
        ),
    )

    id = db.Column(db.Integer, primary_key=True)
    task_id = db.Column(
        db.Integer, db.ForeignKey("task_db_table.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id = db.Column(db.Integer, nullable=False, index=True)
    author_id = db.Column(db.Integer, nullable=False)
    status = db.Column(db.String(16), nullable=False, default="draft", server_default="draft")
    approval_id = db.Column(
        db.Integer, db.ForeignKey("approval_db_table.id", ondelete="SET NULL"), nullable=True
    )
    return_comment = db.Column(db.Text, nullable=True)
    created_at = db.Column(db.DateTime, nullable=False, default=datetime.now)
    updated_at = db.Column(db.DateTime, nullable=False, default=datetime.now, onupdate=datetime.now)


class ApprovalDbTable(db.Model):
    """Согласование: отдельный процесс, который везёт задачу с собой.

    Участники задачи, приоритет и статус на него не влияют. Правила переходов —
    services/approval_flow.py. status: active | approved | rejected | withdrawn.
    Колонки с user_id без внешнего ключа: история переживает удаление аккаунта.
    """

    __tablename__ = "approval_db_table"
    __table_args__ = (
        db.Index(
            "uq_approval_active_task", "task_id", unique=True,
            postgresql_where=db.text("status = 'active'"),
        ),
        db.Index(
            "uq_approval_active_request", "request_id", unique=True,
            postgresql_where=db.text("status = 'active'"),
        ),
        db.CheckConstraint(
            "(task_id IS NULL) <> (request_id IS NULL)", name="ck_approval_one_subject"
        ),
    )

    id = db.Column(db.Integer, primary_key=True)
    # Согласуют задачу или заявку — заполнено ровно одно.
    task_id = db.Column(
        db.Integer, db.ForeignKey("task_db_table.id", ondelete="CASCADE"), nullable=True, index=True
    )
    request_id = db.Column(
        db.Integer, db.ForeignKey("request_db_table.id", ondelete="CASCADE"), nullable=True, index=True
    )
    author_id = db.Column(db.Integer, nullable=False, index=True)
    status = db.Column(db.String(16), nullable=False, default="active", server_default="active")
    note = db.Column(db.Text, nullable=True)
    round = db.Column(db.Integer, nullable=False, default=1, server_default="1")
    # Отпечаток задачи на момент отправки (approval_flow.content_fingerprint)
    fingerprint = db.Column(db.String(64), nullable=True)
    created_at = db.Column(db.DateTime, nullable=False, default=datetime.now)
    finished_at = db.Column(db.DateTime, nullable=True)


class ApprovalStageDbTable(db.Model):
    """Этап маршрута. status: waiting | active | approved | rejected."""

    __tablename__ = "approval_stage_db_table"

    id = db.Column(db.Integer, primary_key=True)
    approval_id = db.Column(
        db.Integer, db.ForeignKey("approval_db_table.id", ondelete="CASCADE"), nullable=False, index=True
    )
    position = db.Column(db.Integer, nullable=False, default=0, server_default="0")
    days = db.Column(db.Integer, nullable=False, default=1, server_default="1")
    status = db.Column(db.String(16), nullable=False, default="waiting", server_default="waiting")
    started_at = db.Column(db.DateTime, nullable=True)
    due_at = db.Column(db.DateTime, nullable=True)
    finished_at = db.Column(db.DateTime, nullable=True)


class ApprovalMemberDbTable(db.Model):
    """Согласующий. parent_id — кто расписал на него; пусто у поставленных автором.

    decision: NULL | approved | rejected | auto | auto_rejected.
    """

    __tablename__ = "approval_member_db_table"
    __table_args__ = (db.UniqueConstraint("stage_id", "user_id", name="uq_approval_member_stage_user"),)

    id = db.Column(db.Integer, primary_key=True)
    approval_id = db.Column(
        db.Integer, db.ForeignKey("approval_db_table.id", ondelete="CASCADE"), nullable=False, index=True
    )
    stage_id = db.Column(
        db.Integer, db.ForeignKey("approval_stage_db_table.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id = db.Column(db.Integer, nullable=False, index=True)
    parent_id = db.Column(
        db.Integer, db.ForeignKey("approval_member_db_table.id", ondelete="CASCADE"), nullable=True
    )
    due_at = db.Column(db.DateTime, nullable=True)
    decision = db.Column(db.String(16), nullable=True)
    decided_at = db.Column(db.DateTime, nullable=True)
    reminded_at = db.Column(db.DateTime, nullable=True)


class ApprovalEventDbTable(db.Model):
    """История согласования и комментарии. user_id NULL — действие по сроку.

    kind: started | comment | approved | rejected | auto | auto_rejected |
    delegated | resent | withdrawn.
    """

    __tablename__ = "approval_event_db_table"

    id = db.Column(db.Integer, primary_key=True)
    approval_id = db.Column(
        db.Integer, db.ForeignKey("approval_db_table.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id = db.Column(db.Integer, nullable=True)
    member_user_id = db.Column(db.Integer, nullable=True)
    kind = db.Column(db.String(16), nullable=False)
    text = db.Column(db.Text, nullable=True)
    round = db.Column(db.Integer, nullable=False, default=1, server_default="1")
    created_at = db.Column(db.DateTime, nullable=False, default=datetime.now)


class ApproverGroupDbTable(db.Model):
    """Группа согласующих — сохранённый маршрут целиком. Личная (company_id пуст) или общая для компании.

    route: [{"days": 2, "members": [{"userId": 1, "children": [...]}]}]
    """

    __tablename__ = "approver_group_db_table"

    id = db.Column(db.Integer, primary_key=True)
    owner_id = db.Column(db.Integer, nullable=False, index=True)
    company_id = db.Column(
        db.Integer, db.ForeignKey("company_db_table.id", ondelete="CASCADE"), nullable=True, index=True
    )
    name = db.Column(db.String(100), nullable=False)
    route = db.Column(JSONB, nullable=False, default=list, server_default="[]")
    color = db.Column(db.String(20), nullable=False, default="dark-grey", server_default="dark-grey")
    created_at = db.Column(db.DateTime, nullable=False, default=datetime.now)


class RequestFormDbTable(db.Model):
    """Форма заявок компании: вопросы, куда попадёт задача, трек и исполнители.

    route — как у ApproverGroupDbTable, но может быть пустым (без согласования).
    executors: {"userIds": [], "teamIds": [], "responsibleUserId": null}.
    Правила — services/request_forms.py.
    """

    __tablename__ = "request_form_db_table"

    id = db.Column(db.Integer, primary_key=True)
    company_id = db.Column(
        db.Integer, db.ForeignKey("company_db_table.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name = db.Column(db.String(100), nullable=False)
    description = db.Column(db.Text, nullable=True)
    project_id = db.Column(
        db.Integer, db.ForeignKey("project_db_table.id", ondelete="SET NULL"), nullable=True, index=True
    )
    column_id = db.Column(db.Integer, nullable=True)
    priority = db.Column(db.Integer, nullable=False, default=0, server_default="0")
    # Срок задачи в рабочих днях от согласования; NULL — без срока.
    term_days = db.Column(db.Integer, nullable=True)
    questions = db.Column(JSONB, nullable=False, default=list, server_default="[]")
    route = db.Column(JSONB, nullable=False, default=list, server_default="[]")
    executors = db.Column(JSONB, nullable=False, default=dict, server_default="{}")
    enabled = db.Column(db.Boolean, nullable=False, default=False, server_default="false")
    # Без внешнего ключа: форма переживает удаление аккаунта автора.
    created_by_user_id = db.Column(db.Integer, nullable=False)
    created_at = db.Column(db.DateTime, nullable=False, default=datetime.now)
    updated_at = db.Column(db.DateTime, nullable=False, default=datetime.now, onupdate=datetime.now)
    deleted_at = db.Column(db.DateTime, nullable=True)


class RequestDbTable(db.Model):
    """Заявка по форме. Статус не хранится: его задают submitted_at и согласование.

    answers — снимок вопросов вместе с ответами: [{id, type, label, target, options, value}].
    Настройки формы копируются в заявку при отправке. Правила — services/company_requests.py.
    """

    __tablename__ = "request_db_table"

    id = db.Column(db.Integer, primary_key=True)
    form_id = db.Column(
        db.Integer, db.ForeignKey("request_form_db_table.id", ondelete="SET NULL"), nullable=True
    )
    form_name = db.Column(db.String(100), nullable=False, default="", server_default="")
    company_id = db.Column(
        db.Integer, db.ForeignKey("company_db_table.id", ondelete="CASCADE"), nullable=False, index=True
    )
    # Без внешнего ключа: история переживает удаление аккаунта.
    author_id = db.Column(db.Integer, nullable=False, index=True)
    title = db.Column(db.String(200), nullable=False, default="", server_default="")
    answers = db.Column(JSONB, nullable=False, default=list, server_default="[]")
    project_id = db.Column(
        db.Integer, db.ForeignKey("project_db_table.id", ondelete="SET NULL"), nullable=True
    )
    column_id = db.Column(db.Integer, nullable=True)
    priority = db.Column(db.Integer, nullable=False, default=1, server_default="1")
    term_days = db.Column(db.Integer, nullable=True)
    executors = db.Column(JSONB, nullable=False, default=dict, server_default="{}")
    task_id = db.Column(
        db.Integer, db.ForeignKey("task_db_table.id", ondelete="SET NULL"), nullable=True, unique=True
    )
    # Задачу могли удалить насовсем (task_id обнулится) — второй раз она не создаётся.
    task_created = db.Column(db.Boolean, nullable=False, default=False, server_default="false")
    # Почему согласованная заявка ещё не стала задачей.
    error = db.Column(db.String(64), nullable=True)
    created_at = db.Column(db.DateTime, nullable=False, default=datetime.now)
    updated_at = db.Column(db.DateTime, nullable=False, default=datetime.now, onupdate=datetime.now)
    submitted_at = db.Column(db.DateTime, nullable=True)
