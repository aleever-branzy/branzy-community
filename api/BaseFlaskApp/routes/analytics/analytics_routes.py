from flask import Blueprint, request, jsonify
from db_config.config import (db, AnalyticsCacheDbTable,  TaskDbTable, ColumnDbTable,TaskColumnHistoryDbTable,
    UserDbTable,UserTaskLinkDbTable,TaskToTaskLinkDbTable,LabelsDbTable, UserProjectLinkDbTable, TaskLabelLinkDbTable)
from datetime import datetime, timedelta
from sqlalchemy import func, distinct
from flask_jwt_extended import current_user as api_current_user, jwt_required
from services.blockers_report import build_report
from support_functions import check_user_access_to_project, user_projects


analytics = Blueprint("analytics", __name__)

# интервал обновления в часах (по умолчанию)
OVERVIEW_REPORT_REFRESH_INTERVAL = 24  # час
TEAM_REPORT_REFRESH_INTERVAL = 3    # часа

def get_or_build_cache(project_id, tab_key, builder_fn, interval_hours=1):
    # 1) ищем запись в кэше
    row = (
        AnalyticsCacheDbTable.query.filter(
            AnalyticsCacheDbTable.project_id == project_id,
            AnalyticsCacheDbTable.tab_key == tab_key,
        )
        .one_or_none()
    )

    now = datetime.utcnow()

    # if row is not None:
    #     if now < row.refreshed_at + timedelta(hours=interval_hours):
    #         # кэш ещё актуален
    #         return row.payload

    # 2) кэш устарел или его нет — строим новый срез
    payload = builder_fn(project_id)

    if row is None:
        row = AnalyticsCacheDbTable(
            project_id=project_id,
            tab_key=tab_key,
            payload=payload,
            refreshed_at=now
        )
        db.session.add(row)
    else:
        row.payload = payload
        row.refreshed_at = now

    db.session.commit()
    return payload


def build_overview_report_payload(project_id):
    """
    Строит данные для вкладки #1 «Общая информация»:

    1) Соотношение просроченных и непросроченных задач
       (ТОЛЬКО задачи, ушедшие в finish в текущем месяце,
        просрочка определяется на момент переноса в finish)
    2) Сплит по приоритетам
       (ТОЛЬКО задачи, ушедшие в finish в текущем месяце)
    3) Кол-во выполненных задач помесячно за текущий + 12 предыдущих месяцев
    4) Общая сумма бюджетов по месяцам (на выполненных задачах)
    5) Среднее кол-во потраченных дней по задачам (finish - first_enter) помесячно
    """

    now = datetime.utcnow()

    # ============================================================
    # Пул задач, которые в текущем месяце были перенесены в finish
    # (и их фактический finish_ts)
    # ============================================================

    current_month_start = datetime(now.year, now.month, 1)
    if now.month == 12:
        next_month_start = datetime(now.year + 1, 1, 1)
    else:
        next_month_start = datetime(now.year, now.month + 1, 1)

    finish_this_month_subq = (
        db.session.query(
            TaskColumnHistoryDbTable.task_id.label("task_id"),
            func.min(TaskColumnHistoryDbTable.start_timestamp).label("finish_ts"),
        )
        .join(ColumnDbTable, ColumnDbTable.id == TaskColumnHistoryDbTable.column_id)
        .join(TaskDbTable, TaskDbTable.id == TaskColumnHistoryDbTable.task_id)
        .filter(
            TaskDbTable.project_id == project_id,
            ColumnDbTable.column_type == "finish",
            TaskColumnHistoryDbTable.start_timestamp >= current_month_start,
            TaskColumnHistoryDbTable.start_timestamp < next_month_start,
        )
        .group_by(TaskColumnHistoryDbTable.task_id)
        .subquery()
    )

    # === 2. Просроченные vs непросроченные ===
    # считаем только среди задач, которые в этом месяце ушли в finish,
    #
    # ПРОСРОЧКА = date_to < дата фактического завершения (finish_ts)

    total_with_deadline = (
        db.session.query(func.count(TaskDbTable.id))
        .join(finish_this_month_subq, finish_this_month_subq.c.task_id == TaskDbTable.id)
        .filter(
            TaskDbTable.project_id == project_id,
        )
        .scalar()
        or 0
    )
  
    overdue_count = (
        db.session.query(func.count(TaskDbTable.id))
        .join(finish_this_month_subq, finish_this_month_subq.c.task_id == TaskDbTable.id)
        .filter(
            TaskDbTable.project_id == project_id,
            TaskDbTable.date_to.isnot(None),
            TaskDbTable.date_to < func.date(finish_this_month_subq.c.finish_ts),
        )
        .scalar()
        or 0
    )


    not_overdue_count = max(0, total_with_deadline - overdue_count)

    overdue_vs_non = {
        "overdue": int(overdue_count),
        "notOverdue": int(not_overdue_count),
        "totalWithDeadline": int(total_with_deadline),
    }

    # === 3. Сплит по приоритетам ===
    # считаем только среди задач, которые в этом месяце ушли в finish

    priority_rows = (
        db.session.query(
            func.coalesce(TaskDbTable.priority, 0).label("priority"),
            func.count(TaskDbTable.id).label("count"),
        )
        .join(finish_this_month_subq, finish_this_month_subq.c.task_id == TaskDbTable.id)
        .filter(TaskDbTable.project_id == project_id)
        .group_by(func.coalesce(TaskDbTable.priority, 0))
        .all()
    )

    total_priority_tasks = sum(row.count for row in priority_rows) if priority_rows else 0

    priority_distribution = {
        "total": int(total_priority_tasks),
        "items": [],
    }

    for row in priority_rows:
        if total_priority_tasks > 0:
            percent = float(row.count) * 100.0 / float(total_priority_tasks)
        else:
            percent = 0.0

        priority_distribution["items"].append(
            {
                "priority": row.priority,
                "count": int(row.count),
                "percent": round(percent, 2),
            }
        )

    # === 3. Распределение выполненных задач по меткам (labels) ===
    # считаем только среди задач, которые в этом месяце ушли в finish
    label_meta_rows = (
        db.session.query(
            LabelsDbTable.id.label("label_id"),
            LabelsDbTable.name.label("label_name"),
            LabelsDbTable.color.label("label_color"),
        )
        .filter(LabelsDbTable.project_id == project_id)
        .all()
    )

    label_meta = {}
    for r in label_meta_rows:
        label_meta[int(r.label_id)] = {
            "labelId": int(r.label_id),
            "labelName": r.label_name,
            "color": r.label_color,
        }

    label_rows = (
        db.session.query(
            TaskLabelLinkDbTable.label_id.label("label_id"),
            func.count(TaskDbTable.id).label("count"),
        )
        .select_from(TaskDbTable)
        .outerjoin(TaskLabelLinkDbTable, TaskLabelLinkDbTable.task_id == TaskDbTable.id)
        .join(finish_this_month_subq, finish_this_month_subq.c.task_id == TaskDbTable.id)
        .filter(TaskDbTable.project_id == project_id)
        .group_by(TaskLabelLinkDbTable.label_id)
        .all()
    )

    total_labeled_tasks = sum(row.count for row in label_rows) if label_rows else 0

    label_items = []
    for row in label_rows:
        lid = int(row.label_id) if row.label_id is not None else 0
        meta = label_meta.get(lid)

        name = meta["labelName"] if meta else ("Без метки" if lid == 0 else "Unknown")
        color = meta["color"] if meta else ("#e4e4e7" if lid == 0 else "#9ca3af")

        if total_labeled_tasks > 0:
            percent = float(row.count) * 100.0 / float(total_labeled_tasks)
        else:
            percent = 0.0

        label_items.append(
            {
                "labelId": lid if lid != 0 else None,
                "labelName": name,
                "color": color,
                "count": int(row.count),
                "percent": round(percent, 2),
            }
        )

    label_distribution = {
        "total": int(total_labeled_tasks),
        "items": label_items,
    }

    # === 4–6. Месячные метрики по выполненным задачам ===
    # Определяем границы 13 месяцев (текущий + 12 предыдущих)

    current_month_start_13 = datetime(now.year, now.month, 1)

    start_year = current_month_start_13.year
    start_month = current_month_start_13.month - 12
    while start_month <= 0:
        start_month += 12
        start_year -= 1

    months = []
    for i in range(13):
        m_index = (start_month - 1 + i)
        y = start_year + (m_index // 12)
        m = (m_index % 12) + 1
        months.append((y, m))

    period_start = datetime(months[0][0], months[0][1], 1)
    last_year, last_month = months[-1]
    if last_month == 12:
        period_end = datetime(last_year + 1, 1, 1)
    else:
        period_end = datetime(last_year, last_month + 1, 1)

    def month_key(y, m):
        return f"{y:04d}-{m:02d}"

    completed_by_month = {month_key(y, m): 0 for (y, m) in months}
    days_spent_by_month = {month_key(y, m): 0 for (y, m) in months}

    # подзапрос: первая дата входа задачи в любую колонку (start_ts)
    start_subq = (
        db.session.query(
            TaskColumnHistoryDbTable.task_id.label("task_id"),
            func.min(TaskColumnHistoryDbTable.start_timestamp).label("start_ts"),
        )
        .join(TaskDbTable, TaskDbTable.id == TaskColumnHistoryDbTable.task_id)
        .filter(TaskDbTable.project_id == project_id)
        .group_by(TaskColumnHistoryDbTable.task_id)
        .subquery()
    )

    # подзапрос: первая дата входа в finish-колонку (finish_ts)
    finish_subq = (
        db.session.query(
            TaskColumnHistoryDbTable.task_id.label("task_id"),
            func.min(TaskColumnHistoryDbTable.start_timestamp).label("finish_ts"),
        )
        .join(ColumnDbTable, ColumnDbTable.id == TaskColumnHistoryDbTable.column_id)
        .join(TaskDbTable, TaskDbTable.id == TaskColumnHistoryDbTable.task_id)
        .filter(
            TaskDbTable.project_id == project_id,
            ColumnDbTable.column_type == "finish",
            TaskColumnHistoryDbTable.start_timestamp >= period_start,
            TaskColumnHistoryDbTable.start_timestamp < period_end,
        )
        .group_by(TaskColumnHistoryDbTable.task_id)
        .subquery()
    )

    finish_rows = (
        db.session.query(
            finish_subq.c.task_id,
            finish_subq.c.finish_ts,
            start_subq.c.start_ts,
        )
        .join(start_subq, start_subq.c.task_id == finish_subq.c.task_id)
        .join(TaskDbTable, TaskDbTable.id == finish_subq.c.task_id)
        .all()
    )

    for row in finish_rows:
        finish_ts = row.finish_ts
        start_ts = row.start_ts

        if finish_ts is None or start_ts is None:
            continue

        y = finish_ts.year
        m = finish_ts.month
        key = month_key(y, m)

        if key not in completed_by_month:
            continue

        completed_by_month[key] += 1

        delta = finish_ts - start_ts
        days = max(0, delta.days)
        days_spent_by_month[key] += days

    completed_list = [
        {"month": month_key(y, m), "count": completed_by_month[month_key(y, m)]}
        for (y, m) in months
    ]
    avg_days_by_month = {}
    for (y, m) in months:
        key = month_key(y, m)
        total_days = days_spent_by_month[key]
        completed_cnt = completed_by_month[key]
        if completed_cnt > 0:
            avg = float(total_days) / float(completed_cnt)
        else:
            avg = 0.0
        avg_days_by_month[key] = avg

    avg_days_list = [
        {"month": month_key(y, m), "avgDays": round(avg_days_by_month[month_key(y, m)], 2)}
        for (y, m) in months
    ]

    return {
        "overdueVsNonOverdue": overdue_vs_non,
        "priorityDistribution": priority_distribution,
        "labelDistribution": label_distribution,
        "completedByMonth": completed_list,
        "daysSpentByMonth": avg_days_list,
        "meta": {
            "generatedAt": now.isoformat(),
            "projectId": project_id,
            "monthsCount": len(months),
        },
    }



def build_team_payload(project_id: int) -> dict:
  """
  Вкладка #2 — «Команда».

  Для каждого пользователя в проекте считаем:
  - activeTasks: количество активных задач (сейчас), где пользователь в UserTaskLink
  - doneThisMonth: количество задач, выполненных в текущем месяце
  - currentOverdues: количество текущих просрочек (открытые и date_to < today)
  - masterDeps: количество master-зависимостей (где задачи пользователя стоят master)
  - slaveDeps: количество slave-зависимостей
  """

  now = datetime.utcnow()
  today_date = now.date()

  # Границы текущего месяца
  month_start = datetime(now.year, now.month, 1)
  if now.month == 12:
      month_end = datetime(now.year + 1, 1, 1)
  else:
      month_end = datetime(now.year, now.month + 1, 1)

  # --- 0. Список пользователей, у которых есть связи с задачами проекта ---
  user_rows = (
    db.session.query(
        UserDbTable.id.label("user_id"),
        UserDbTable.first_name.label("user_name"),
        UserDbTable.user_pic.label("user_pic"),
    )
    .join(UserProjectLinkDbTable, UserProjectLinkDbTable.user_id == UserDbTable.id)
    .join(UserTaskLinkDbTable, UserTaskLinkDbTable.user_id == UserDbTable.id)
    .filter(
        UserProjectLinkDbTable.project_id == project_id,
        UserTaskLinkDbTable.project_id == project_id,
    )
    .distinct()
    .all()
)

  # если никого нет — возвращаем пустой результат
  if not user_rows:
      return {"rows": [], "maxValues": {"activeTasks": 0, "doneThisMonth": 0}}

  # базовая структура по пользователям
  users_map = {}
  for u in user_rows:
      users_map[u.user_id] = {
          "userId": u.user_id,
          "userName": u.user_name,
          "userPic": u.user_pic,
          "activeTasks": 0,
          "doneThisMonth": 0,
          "currentOverdues": 0,
          "masterDeps": 0,
          "slaveDeps": 0,
      }

  # --- 1. Активные задачи на человеке ---
  active_q = (
      db.session.query(
          UserTaskLinkDbTable.user_id.label("user_id"),
          func.count(distinct(UserTaskLinkDbTable.task_id)).label("cnt"),
      )
      .join(TaskDbTable, TaskDbTable.id == UserTaskLinkDbTable.task_id)
      .join(ColumnDbTable, ColumnDbTable.id == TaskDbTable.column_id)
      .filter(
          UserTaskLinkDbTable.project_id == project_id,
          UserTaskLinkDbTable.active.is_(True),
          ColumnDbTable.column_type.is_(None),     # не завершённые
      )
      .group_by(UserTaskLinkDbTable.user_id)
      .all()
  )

  for row in active_q:
      if row.user_id in users_map:
          users_map[row.user_id]["activeTasks"] = int(row.cnt)

  # --- 2. Завершённые задачи пользователя в текущем месяце ---
  # подзапрос: первая дата входа задачи в finish-колонку (в пределах месяца)
  finish_subq = (
      db.session.query(
          TaskColumnHistoryDbTable.task_id.label("task_id"),
          func.min(TaskColumnHistoryDbTable.start_timestamp).label("finish_ts"),
      )
      .join(ColumnDbTable, ColumnDbTable.id == TaskColumnHistoryDbTable.column_id)
      .join(TaskDbTable, TaskDbTable.id == TaskColumnHistoryDbTable.task_id)
      .filter(
          TaskDbTable.project_id == project_id,
          ColumnDbTable.column_type == "finish",
          TaskColumnHistoryDbTable.start_timestamp >= month_start,
          TaskColumnHistoryDbTable.start_timestamp < month_end,
      )
      .group_by(TaskColumnHistoryDbTable.task_id)
      .subquery()
  )

  done_q = (
      db.session.query(
          UserTaskLinkDbTable.user_id.label("user_id"),
          func.count(distinct(finish_subq.c.task_id)).label("cnt"),
      )
      .join(finish_subq, finish_subq.c.task_id == UserTaskLinkDbTable.task_id)
      .filter(UserTaskLinkDbTable.project_id == project_id)
      .group_by(UserTaskLinkDbTable.user_id)
      .all()
  )

  for row in done_q:
      if row.user_id in users_map:
          users_map[row.user_id]["doneThisMonth"] = int(row.cnt)

  # --- 3. Текущие просрочки по пользователю ---
  overdue_q = (
      db.session.query(
          UserTaskLinkDbTable.user_id.label("user_id"),
          func.count(distinct(UserTaskLinkDbTable.task_id)).label("cnt"),
      )
      .join(TaskDbTable, TaskDbTable.id == UserTaskLinkDbTable.task_id)
      .join(ColumnDbTable, ColumnDbTable.id == TaskDbTable.column_id)
      .filter(
          UserTaskLinkDbTable.project_id == project_id,
          UserTaskLinkDbTable.active.is_(True),
          TaskDbTable.date_to.isnot(None),
          TaskDbTable.date_to < today_date,
          ColumnDbTable.column_type.is_(None),     # ещё не выполнены
      )
      .group_by(UserTaskLinkDbTable.user_id)
      .all()
  )

  for row in overdue_q:
      if row.user_id in users_map:
          users_map[row.user_id]["currentOverdues"] = int(row.cnt)

  # --- 4. Master-зависимости на человеке ---
  master_q = (
      db.session.query(
          UserTaskLinkDbTable.user_id.label("user_id"),
          func.count(distinct(TaskToTaskLinkDbTable.id)).label("cnt"),
      )
      .join(TaskToTaskLinkDbTable, TaskToTaskLinkDbTable.master_task_id == UserTaskLinkDbTable.task_id)
      .join(TaskDbTable, TaskDbTable.id == UserTaskLinkDbTable.task_id)
      .filter(
          UserTaskLinkDbTable.project_id == project_id,
          UserTaskLinkDbTable.active.is_(True),
          TaskDbTable.project_id == project_id,
      )
      .group_by(UserTaskLinkDbTable.user_id)
      .all()
  )

  for row in master_q:
      if row.user_id in users_map:
          users_map[row.user_id]["masterDeps"] = int(row.cnt)

  # --- 5. Slave-зависимости на человеке ---
  slave_q = (
      db.session.query(
          UserTaskLinkDbTable.user_id.label("user_id"),
          func.count(distinct(TaskToTaskLinkDbTable.id)).label("cnt"),
      )
      .join(TaskToTaskLinkDbTable, TaskToTaskLinkDbTable.slave_task_id == UserTaskLinkDbTable.task_id)
      .join(TaskDbTable, TaskDbTable.id == UserTaskLinkDbTable.task_id)
      .filter(
          UserTaskLinkDbTable.project_id == project_id,
          UserTaskLinkDbTable.active.is_(True),
          TaskDbTable.project_id == project_id,
      )
      .group_by(UserTaskLinkDbTable.user_id)
      .all()
  )

  for row in slave_q:
      if row.user_id in users_map:
          users_map[row.user_id]["slaveDeps"] = int(row.cnt)

  # --- 6. Подготовка списка и расчёт ratio ---
  rows = list(users_map.values())

  max_active = max((r["activeTasks"] for r in rows), default=0)
  max_done = max((r["doneThisMonth"] for r in rows), default=0)

  for r in rows:
      if max_active > 0:
          r["activeTasksRatio"] = round(float(r["activeTasks"]) * 100.0 / float(max_active), 2)
      else:
          r["activeTasksRatio"] = 0.0

      if max_done > 0:
          r["doneThisMonthRatio"] = round(float(r["doneThisMonth"]) * 100.0 / float(max_done), 2)
      else:
          r["doneThisMonthRatio"] = 0.0

  return {
      "rows": rows,
      "maxValues": {
          "activeTasks": int(max_active),
          "doneThisMonth": int(max_done),
      },
      "meta": {
          "generatedAt": now.isoformat(),
          "projectId": project_id,
      },
  }


def build_labels_payload(project_id: int) -> dict:
  """
  Вкладка #3 — «Метки и приоритеты».

  Для каждой метки проекта считаем:
  - activeTasks: открытые задачи с этой меткой
  - doneThisMonth: задачи с этой меткой, выполненные в текущем месяце
  - currentOverdues: открытые просроченные задачи с этой меткой
  - masterDeps: master-зависимости, где master-задача имеет эту метку
  - slaveDeps: slave-зависимости, где slave-задача имеет эту метку
  """

  now = datetime.utcnow()
  today_date = now.date()

  # Границы текущего месяца
  month_start = datetime(now.year, now.month, 1)
  if now.month == 12:
      month_end = datetime(now.year + 1, 1, 1)
  else:
      month_end = datetime(now.year, now.month + 1, 1)

  # --- 0. Список меток проекта ---
  label_rows = (
      db.session.query(
          LabelsDbTable.id.label("label_id"),
          LabelsDbTable.name.label("label_name"),
      )
      .filter(LabelsDbTable.project_id == project_id)
      .all()
  )

  if not label_rows:
      return {"rows": [], "maxValues": {"activeTasks": 0, "doneThisMonth": 0}}

  labels_map = {}
  for lab in label_rows:
      labels_map[lab.label_id] = {
          "labelId": lab.label_id,
          "labelName": lab.label_name,
          "activeTasks": 0,
          "doneThisMonth": 0,
          "currentOverdues": 0,
          "masterDeps": 0,
          "slaveDeps": 0,
      }

  # --- 1. Активные задачи по меткам ---
  active_q = (
      db.session.query(
          TaskLabelLinkDbTable.label_id.label("label_id"),
          func.count(TaskDbTable.id).label("cnt"),
      )
      .select_from(TaskDbTable)
      .join(TaskLabelLinkDbTable, TaskLabelLinkDbTable.task_id == TaskDbTable.id)
      .join(ColumnDbTable, ColumnDbTable.id == TaskDbTable.column_id)
      .filter(
          TaskDbTable.project_id == project_id,
          TaskLabelLinkDbTable.label_id.isnot(None),
          ColumnDbTable.column_type.is_(None),   
      )
      .group_by(TaskLabelLinkDbTable.label_id)
      .all()
  )

  for row in active_q:
      if row.label_id in labels_map:
          labels_map[row.label_id]["activeTasks"] = int(row.cnt)

  # --- 2. Завершённые в текущем месяце по меткам ---
  finish_subq = (
      db.session.query(
          TaskColumnHistoryDbTable.task_id.label("task_id"),
          func.min(TaskColumnHistoryDbTable.start_timestamp).label("finish_ts"),
      )
      .join(ColumnDbTable, ColumnDbTable.id == TaskColumnHistoryDbTable.column_id)
      .join(TaskDbTable, TaskDbTable.id == TaskColumnHistoryDbTable.task_id)
      .filter(
          TaskDbTable.project_id == project_id,
          ColumnDbTable.column_type == "finish",
          TaskColumnHistoryDbTable.start_timestamp >= month_start,
          TaskColumnHistoryDbTable.start_timestamp < month_end,
      )
      .group_by(TaskColumnHistoryDbTable.task_id)
      .subquery()
  )

  done_q = (
      db.session.query(
          TaskLabelLinkDbTable.label_id.label("label_id"),
          func.count(distinct(finish_subq.c.task_id)).label("cnt"),
      )
      .select_from(TaskDbTable)
      .join(TaskLabelLinkDbTable, TaskLabelLinkDbTable.task_id == TaskDbTable.id)
      .join(finish_subq, finish_subq.c.task_id == TaskDbTable.id)
      .filter(
          TaskDbTable.project_id == project_id,
          TaskLabelLinkDbTable.label_id.isnot(None),
      )
      .group_by(TaskLabelLinkDbTable.label_id)
      .all()
  )

  for row in done_q:
      if row.label_id in labels_map:
          labels_map[row.label_id]["doneThisMonth"] = int(row.cnt)

  # --- 3. Просрочки по меткам ---
  overdue_q = (
      db.session.query(
          TaskLabelLinkDbTable.label_id.label("label_id"),
          func.count(TaskDbTable.id).label("cnt"),
      )
      .select_from(TaskDbTable)
      .join(TaskLabelLinkDbTable, TaskLabelLinkDbTable.task_id == TaskDbTable.id)
      .join(ColumnDbTable, ColumnDbTable.id == TaskDbTable.column_id)
      .filter(
          TaskDbTable.project_id == project_id,
          TaskLabelLinkDbTable.label_id.isnot(None),
          TaskDbTable.date_to.isnot(None),
          TaskDbTable.date_to < today_date,
          ColumnDbTable.column_type.is_(None),   
      )
      .group_by(TaskLabelLinkDbTable.label_id)
      .all()
  )

  for row in overdue_q:
      if row.label_id in labels_map:
          labels_map[row.label_id]["currentOverdues"] = int(row.cnt)

  # --- 4. Master-зависимости по меткам ---
  master_q = (
      db.session.query(
          TaskLabelLinkDbTable.label_id.label("label_id"),
          func.count(distinct(TaskToTaskLinkDbTable.id)).label("cnt"),
      )
      .select_from(TaskDbTable)
      .join(TaskLabelLinkDbTable, TaskLabelLinkDbTable.task_id == TaskDbTable.id)
      .join(TaskToTaskLinkDbTable, TaskToTaskLinkDbTable.master_task_id == TaskDbTable.id)
      .filter(
          TaskDbTable.project_id == project_id,
          TaskLabelLinkDbTable.label_id.isnot(None),
      )
      .group_by(TaskLabelLinkDbTable.label_id)
      .all()
  )

  for row in master_q:
      if row.label_id in labels_map:
          labels_map[row.label_id]["masterDeps"] = int(row.cnt)

  # --- 5. Slave-зависимости по меткам ---
  slave_q = (
      db.session.query(
          TaskLabelLinkDbTable.label_id.label("label_id"),
          func.count(distinct(TaskToTaskLinkDbTable.id)).label("cnt"),
      )
      .select_from(TaskDbTable)
      .join(TaskLabelLinkDbTable, TaskLabelLinkDbTable.task_id == TaskDbTable.id)
      .join(TaskToTaskLinkDbTable, TaskToTaskLinkDbTable.slave_task_id == TaskDbTable.id)
      .filter(
          TaskDbTable.project_id == project_id,
          TaskLabelLinkDbTable.label_id.isnot(None),
      )
      .group_by(TaskLabelLinkDbTable.label_id)
      .all()
  )

  for row in slave_q:
      if row.label_id in labels_map:
          labels_map[row.label_id]["slaveDeps"] = int(row.cnt)

  # --- 6. Список и ratio ---
  rows = list(labels_map.values())

  max_active = max((r["activeTasks"] for r in rows), default=0)
  max_done = max((r["doneThisMonth"] for r in rows), default=0)

  for r in rows:
      if max_active > 0:
          r["activeTasksRatio"] = round(float(r["activeTasks"]) * 100.0 / float(max_active), 2)
      else:
          r["activeTasksRatio"] = 0.0

      if max_done > 0:
          r["doneThisMonthRatio"] = round(float(r["doneThisMonth"]) * 100.0 / float(max_done), 2)
      else:
          r["doneThisMonthRatio"] = 0.0

  return {
      "rows": rows,
      "maxValues": {
          "activeTasks": int(max_active),
          "doneThisMonth": int(max_done),
      },
      "meta": {
          "generatedAt": now.isoformat(),
          "projectId": project_id,
      },
  }


@analytics.route("/api/overview_report/<int:project_id>", methods=["GET"])
@jwt_required()
def overview_report(project_id):

    if project_id is None:
        return jsonify({"error": "projectId is required"}), 400

    payload = get_or_build_cache(
        project_id=project_id,
        tab_key="overview",          # ключ вкладки
        builder_fn=build_overview_report_payload,  # функция построения среза
        interval_hours=OVERVIEW_REPORT_REFRESH_INTERVAL,  # интервал обновления
    )

    return jsonify(
        {
            "projectId": project_id,
            "tab": "overview",
            "data": payload,
        }
    )

@analytics.route("/api/blockers_report/<int:project_id>", methods=["GET"])
@jwt_required()
def blockers_report(project_id):
    """«Что держит»: считается на каждый запрос, без кэша."""
    if not check_user_access_to_project(api_current_user.id, project_id):
        return jsonify({"error": "access_denied"}), 403
    report = build_report(
        project_id,
        set(user_projects(api_current_user)),
        phase_id=request.args.get("phase", type=int),
        root_task_id=request.args.get("task", type=int),
    )
    if report is None:
        return jsonify({"error": "task_not_found"}), 404
    return jsonify({"projectId": project_id, "tab": "blockers", "data": report})


@analytics.route("/api/team_report/<int:project_id>", methods=["GET"])
# @jwt_required()
def team_report(project_id):
    print("Received request for team_report with project_id:", project_id)
    payload = get_or_build_cache(
        project_id=project_id,
        tab_key="team",
        builder_fn=build_team_payload,
        interval_hours=TEAM_REPORT_REFRESH_INTERVAL,
    )

    return jsonify({
        "projectId": project_id,
        "tab": "team",
        "data": payload,
    })


@analytics.route("/api/labels_report/<int:project_id>", methods=["GET"])
# @jwt_required()
def labels_report(project_id):
    print("Received request for labels_report with project_id:", project_id)    
    payload = get_or_build_cache(
        project_id=project_id,
        tab_key="labels",
        builder_fn=build_labels_payload,
        interval_hours=TEAM_REPORT_REFRESH_INTERVAL,
    )

    return jsonify({
        "projectId": project_id,
        "tab": "labels",
        "data": payload,
    })
