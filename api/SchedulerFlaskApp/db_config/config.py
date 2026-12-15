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
    second_name = db.Column(db.String(50))
    full_name = db.Column(db.String(100))
    about_me = db.Column(db.Text)
    email = db.Column(db.String(255), unique=True, index=True)
    registration_date = db.Column(db.Date)
    user_pic = db.Column(db.Text)
    tokens = db.Column(db.Text)  # web-токены устройств для отправки пушей
    is_active = db.Column(db.Boolean, nullable=False, default=True, server_default="true")
    password = db.Column(db.String(100))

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

    # Тема
    theme = db.Column(db.String(10), default="dark") # light, dark, system

    # Язык интерфейса и уведомлений
    language = db.Column(db.String(5), default="ru", server_default="ru") # en, ru
    # Профиль разбора записей: general, study, sales, management, client, product, hiring

    # Onboarding
    finished_onboarding = db.Column(db.Boolean, default=False)

    # Feature releases (what's new modal)
    last_seen_feature_release = db.Column(db.Integer, default=0)

class ActiveSessionDbTable(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    target_type = db.Column(db.Integer, index=True)  # 1: "project", 2: "task"
    target_id = db.Column(db.Integer, index=True)  # id проекта или задачи
    user_session_id = db.Column(db.String(25), index=True)
    user_id = db.Column(db.Integer, db.ForeignKey("user_db_table.id"))
    user_name = db.Column(db.String(50))
    user_pic = db.Column(db.Text)

    session_start = db.Column(db.DateTime)


class EmailVerificationDbTable(db.Model):
    """Mirrors BaseFlaskApp's model (see services/email_verification.py
    there) — only used here to clean up abandoned signup rows."""
    __tablename__ = "email_verification_db_table"
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("user_db_table.id", ondelete="CASCADE"))
    email = db.Column(db.String(255), nullable=False)
    challenge_id = db.Column(db.String(64), nullable=False)
    code_hash = db.Column(db.String(64), nullable=False)
    sent_at = db.Column(db.DateTime, nullable=False)
    expires_at = db.Column(db.DateTime, nullable=False)
    attempts = db.Column(db.Integer, nullable=False, default=0)
    verified_at = db.Column(db.DateTime)
    consumed_at = db.Column(db.DateTime)


class ProjectDbTable(db.Model):
    id = db.Column(db.Integer, primary_key=True)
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
    # last_update_timestamp = db.Column(db.DateTime, default=func.now()) # предполагается для сокращения кол-ва запросов по загрузке проекта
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

    task_list = db.relationship("TaskDbTable", backref="column_info")
    task_column_history_list = db.relationship(
        "TaskColumnHistoryDbTable", backref="column_info"
    )


class TaskDbTable(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    project_id = db.Column(db.Integer, db.ForeignKey("project_db_table.id"), index=True)
    column_id = db.Column(db.Integer, db.ForeignKey("column_db_table.id"), index=True)
    column_success_status = db.Column(
        db.Boolean, default=False
    )  # указыват на то, что задаче для этой колонки/статуса была поставлена метка "выполнено"
    name = db.Column(db.String(200))
    description = db.Column(db.Text)  # устарело
    description_ver = db.Column(db.Integer)  # выбранная версия описания
    # Мягкое удаление (см. deletion_log в BaseFlaskApp/services/soft_delete.py)
    deleted = db.Column(db.Boolean, nullable=False, default=False, server_default="false")

    # Immutable creation timestamp (set once on task creation)
    registration_datetime = db.Column(db.DateTime, default=datetime.now, index=True)

    date_to = db.Column(db.Date)  # целевая дата окончания проекта
    date_from = db.Column(db.Date)  # дата начала проекта
    due_time = db.Column(db.Time, nullable=True)
    # Напоминание: за сколько минут до срока прислать пуш (None — не напоминать)
    notify_before_minutes = db.Column(db.Integer, nullable=True)
    # Когда напоминание уже отправлено; сбрасывается при смене срока/времени/настройки
    notify_sent_at = db.Column(db.DateTime, nullable=True)
    # color = db.Column(db.String(20))
    # Дата последнего переноса карточки в новую колонку
    date_of_last_shift = db.Column(db.Date)
    # теги задачи живут в task_label_link_db_table (many-to-many), колонки label_id больше нет

    priority = db.Column(db.Integer, nullable=False, default=1, server_default="1")  # Стандартный

    # Связи
    user_links = db.relationship("UserTaskLinkDbTable", backref="task_info")
    message_list = db.relationship("MessagesDbTable", backref="task_info")
    changes_list = db.relationship("ChangesDbTable", backref="task_info")

    # Files Widget
    count_files = db.Column(db.Integer)  # кол-во файлов

    # List Widget - список, описанный в json
    list_data = db.Column(db.Text, default='{"data": [], "nextId": 1}')

    # id задачи, с которой было делегированиеа
    init_task_id = db.Column(db.Integer)

    __table_args__ = (
        CheckConstraint(
            "priority IN (0, 1, 2, 3, 4)",
            name="ck_task_priority_valid",
        ),
    )

class DescriptionDbTable(db.Model):
    __tablename__ = "description_db_table"

    id = db.Column(db.Integer, primary_key=True)
    task_id = db.Column(db.Integer, db.ForeignKey("task_db_table.id"), index=True)
    version = db.Column(db.Integer, index=True)
    description = db.Column(db.Text)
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

    __table_args__ = (
        Index("ix_desc_task_version", task_id, version),
        Index("ix_desc_task_editable_id", task_id, editable, id),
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
    )
    channel_type = db.Column(
        db.String(16),
        nullable=False,
        default="internal",
        server_default="internal",
        index=True,
    )
    project_id = db.Column(
        db.Integer,
        db.ForeignKey("project_db_table.id"),
        nullable=True,
        index=True,
    )
    title = db.Column(db.String(255), nullable=True)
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
    deleted = db.Column(db.Boolean, nullable=False, default=False, server_default="false", index=True)
    created_at = db.Column(db.DateTime, nullable=False, default=datetime.utcnow)
    channel_peer_id = db.Column(db.String(128), nullable=True, index=True)

    user_links = db.relationship("UserChatLinkDbTable", backref="chat_info")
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
            "chat_kind IN ('client', 'task', 'direct', 'group')",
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
        UniqueConstraint(
            "channel_type",
            "channel_peer_id",
            name="uq_chat_channel_peer",
        ),
        Index("ix_chat_project_last_message", "project_id", "last_message_datetime"),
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
    registration_datetime = db.Column(db.DateTime)

    # Message attachments metadata (list of {id,name,filePath,thumbPath,size,mime,...})
    files_meta = db.Column(JSONB, nullable=True, default=list)

    update_flag = db.Column(db.Boolean, default=False)
    update_message = db.Column(db.Text)
    update_datetime = db.Column(db.DateTime)

    emojies = db.Column(db.Text, default="[]")

    chat_message_links = db.relationship("UserChatLinkDbTable", backref="message_info")
    client_id = db.Column("sender_client_id", db.Integer, nullable=True, index=True)
    deleted = db.Column(db.Boolean, default=False)  # флаг удаления сообщения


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
    # file_path: DEPRECATED (do not store/return server filesystem paths)
    # file_path = db.Column(db.String(200))
    # thumbnail reference:
    # - for images: filename stored in TASK_THUMBS/ (usually public_file_name)
    # - for other files: icon filename stored in LOCAL_ACCESS_FILES/thumb/ (e.g. pdf.png)
    thumb_name = db.Column(db.String(200))
    user_id = db.Column(db.Integer, db.ForeignKey("user_db_table.id"))
    source = db.Column(db.String(20))
    source_id = db.Column(db.Integer, index=True)

    file_content = db.Column(db.Text, nullable=True)


class LabelsDbTable(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    project_id = db.Column(db.Integer)
    name = db.Column(db.String(200))
    color = db.Column(db.String(50))


######################## LINKS ########################
class ProjectInvitationDbTable(db.Model):
    __tablename__ = "project_invitation_db_table"

    id = db.Column(db.Integer, primary_key=True)
    project_id = db.Column(db.Integer, db.ForeignKey("project_db_table.id", ondelete="CASCADE"), nullable=False, index=True)
    invited_by_user_id = db.Column(db.Integer, db.ForeignKey("user_db_table.id"), nullable=False)
    email = db.Column(db.Text, nullable=False, index=True)
    token = db.Column(db.Text, nullable=False, unique=True)
    created_at = db.Column(db.DateTime, nullable=False, server_default=func.now())
    expires_at = db.Column(db.DateTime, nullable=False)
    accepted_at = db.Column(db.DateTime, nullable=True)
    revoked = db.Column(db.Boolean, nullable=False, default=False, server_default="false")
    # права участника, зафиксированные в момент приглашения (snake_case)
    permissions = db.Column(JSONB, nullable=False, default=dict, server_default="{}")

class UserProjectLinkDbTable(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("user_db_table.id"), index=True)
    project_id = db.Column(db.Integer, db.ForeignKey("project_db_table.id"), index=True)
    active_column_id = db.Column(db.Integer) # последняя активная колонка пользователя в проекте
    # список выбранных колонок (для Table view и т.п.)
    active_column_ids = db.Column(JSONB, nullable=True, default=list)
    visits_cnt = db.Column(db.Float, default=100) # показатель, который увеличивается при посещение проекта и доунгрейдится раз в день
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
    
    # Разрешения
    p_create_task = db.Column(db.Boolean, default=True)
    p_update_dates = db.Column(db.Boolean, default=True)
    p_update_column = db.Column(db.Boolean, default=True)
    p_update_priority = db.Column(db.Boolean, default=True)
    p_update_label = db.Column(db.Boolean, default=True)    
    p_project_settings_entrance = db.Column(db.Boolean, default=True)

    # Когда пользователь в последний раз открывал панель изменений (колокольчик)
    last_changes_view_at = db.Column(db.DateTime, default=func.now())


class UserTaskLinkDbTable(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("user_db_table.id"), index=True)
    project_id = db.Column(db.Integer, db.ForeignKey("project_db_table.id"), index=True)
    task_id = db.Column(db.Integer, db.ForeignKey("task_db_table.id"), index=True)
    is_responsible = db.Column(db.Boolean, nullable=False, default=False, server_default="false")

    show_emoji = db.Column(db.Boolean, default=False, nullable=False) # показывать ли пользоваелю сердечко на диалоге, чтобы он понял, что его лайкнули
    needs_answer = db.Column(db.Boolean, default=False, nullable=False) # чат ожидает ответа (per-user)

    change_ntfc = db.Column(db.Integer, default=0)
    last_change_datetime = db.Column(db.DateTime)
    change_action = db.Column(db.String(50), default="")

    last_visit = db.Column(db.DateTime, default=func.now())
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


class UserChatLinkDbTable(db.Model):
    __tablename__ = "user_chat_link_db_table"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("user_db_table.id"), index=True)
    chat_id = db.Column(db.Integer, db.ForeignKey("chat_db_table.id"), index=True)

    message_ntfc = db.Column(db.Integer, default=0)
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
    channel_role = db.Column(db.String(20), default="member")
    # Язык, на котором пользователь читает этот чат ('en', 'ru', 'ka' ...); NULL — переводчик выключен.
    translate_to = db.Column(db.String(8), nullable=True)

    __table_args__ = (
        UniqueConstraint("user_id", "chat_id", name="uq_user_chat_link_user_chat"),
    )



class TaskToTaskLinkDbTable(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    master_task_id = db.Column(
        db.Integer, db.ForeignKey("task_db_table.id"), index=True
    )
    slave_task_id = db.Column(db.Integer, db.ForeignKey("task_db_table.id"), index=True)
    link_desc = db.Column(db.String(50), default="")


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


# Согласования: копия моделей BaseFlaskApp для задания по срокам (approval_deadlines.py).
class RequestDbTable(db.Model):
    """Заявка: планировщику нужны только её название и проект."""

    __tablename__ = "request_db_table"

    id = db.Column(db.Integer, primary_key=True)
    title = db.Column(db.String(200))
    project_id = db.Column(db.Integer)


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
