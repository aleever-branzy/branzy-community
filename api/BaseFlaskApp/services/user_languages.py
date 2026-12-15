# Языки интерфейса, которые пользователь может выбрать (UserDbTable.language).
# Письма, пуши и журнал изменений задач переведены на все эти языки
# (MessageNotificationKafka/locales/*.yml, services/task_change_i18n.py).
SUPPORTED_USER_LANGUAGES = frozenset(
    {"en", "ru", "hi", "bn", "fr", "de", "es", "pt", "it", "nl", "sv"}
)
