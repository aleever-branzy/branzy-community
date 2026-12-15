"""Создаёт (если их нет) все индексы OpenSearch: задачи, переписки,
встречи. Для переезда или восстановления достаточно запустить этот файл;
каждый create_*_indices.py при этом работает и сам по себе. Существующие
индексы не пересоздаются и не очищаются — данные возвращает backfill_*."""

from create_chat_indices import ensure_message_index
from create_task_indices import ensure_task_index


if __name__ == "__main__":
    ensure_task_index()
    ensure_message_index()
