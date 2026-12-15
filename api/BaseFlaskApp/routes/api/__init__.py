from flask import Blueprint

api = Blueprint("api", __name__)

# Важно: импортируем модули с роутами, чтобы зарегистрировались декораторы
from . import (
    add_project,
    user_routes,
    account_routes,
    project_routes,
    task_query_routes,
    task_mutation_routes,
    task_document_routes,
    custom_field_routes,
    phase_routes,
    owl_routes,
    approval_routes,
    assignment_routes,
    request_form_routes,
    request_routes,
    import_routes,
    voice_routes,
    file_routes,
    file_link_routes,
    message_routes,
    chat_routes,
    group_routes,
    chat_pic_routes,
    content_report_routes,
    user_block_routes,
    license_routes,
    paddle_webhook_routes,
    company_routes,
    scim_routes,
    team_routes,
    call_routes,
    performance_routes,
)

from . import link_preview_routes
from . import search_routes
