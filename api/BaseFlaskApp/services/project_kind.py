"""Project-wide mode; reads remain compatible before the additive migration."""
from sqlalchemy import text
from db_config.config import db


def project_kind_storage_ready():
    return bool(db.session.execute(text("SELECT to_regclass('project_kind_db_table')")).scalar())


def get_project_kind(project_id):
    if not project_kind_storage_ready():
        return "manual"
    value = db.session.execute(text("SELECT kind FROM project_kind_db_table WHERE project_id = :project_id"), {"project_id": project_id}).scalar()
    return value if value in ("manual", "track") else "manual"


def set_project_kind(project_id, kind):
    if kind not in ("manual", "track"):
        raise ValueError("Invalid project kind")
    if not project_kind_storage_ready():
        raise RuntimeError("Project kind migration has not been applied")
    db.session.execute(text("""
        INSERT INTO project_kind_db_table (project_id, kind) VALUES (:project_id, :kind)
        ON CONFLICT (project_id) DO UPDATE SET kind = EXCLUDED.kind
    """), {"project_id": project_id, "kind": kind})
