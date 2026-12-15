"""Функции агента. Диспетчер только выбирает вид ввода, всё остальное делает сама функция.

Функция принимает (user_id, text) (revise ещё и строку с черновиком) и возвращает {"summary": str, "actions": [...]}.
"""

import analysis
import command
import news
import revise

FUNCTIONS = {
    "news": news.run,
    "analysis": analysis.run,
    "command": command.run,
    "revise": revise.run,
}
