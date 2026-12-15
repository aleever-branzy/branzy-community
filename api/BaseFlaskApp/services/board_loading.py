"""Fetch board cards with their relationships in bounded SQL batches."""
from sqlalchemy.orm import selectinload


def load_board_tasks(task_model, user_link_model, project_id, task_ids):
    return (
        task_model.query.options(
            selectinload(task_model.user_links).selectinload(user_link_model.user_info),
            selectinload(task_model.labels),
            selectinload(task_model.phase),
        )
        .filter_by(project_id=project_id)
        .filter(task_model.id.in_(task_ids), task_model.deleted.is_(False))
        .all()
    )
