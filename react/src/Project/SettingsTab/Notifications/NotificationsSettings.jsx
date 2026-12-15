import { useTranslation } from "react-i18next";
import Checkbox from "../../../Components/Checkbox";
import { useSettings } from "../SettingsTabView";

export default function NotificationsSettings() {
  const { t } = useTranslation();
  const {
    projectId,
    informAboutExpiredTasks,
    informAboutUpcomingTasks,
    informAboutTodaysTasks,
    updateProjectOptions,
  } = useSettings();

  return (
    <section className="rounded-2xl border border-gray-200 p-4 shadow-sm transition-colors duration-300 dark:border-gray-700 ">
      <h1 className="mb-4 text-2xl font-bold text-gray-900 transition-colors duration-300 dark:text-gray-300">
        {t("project.settings.notifications.title", "Email event notification settings")}
      </h1>

      {/* Срок задачи — завтра */}
      <Checkbox
        checked={informAboutUpcomingTasks}
        onChange={(e) =>
          updateProjectOptions("informAboutUpcomingTasks", e.target.checked)
        }
        ariaLabel={t("project.settings.notifications.upcomingTasks.label", "Notify when a task is due tomorrow")}
        className="py-3"
        inputClassName="h-5 w-5"
        label={t("project.settings.notifications.upcomingTasks.label", "Notify when a task is due tomorrow")}
        description={t("project.settings.notifications.upcomingTasks.description", "Sent to every task participant, by push and/or email depending on their own notification settings.")}
      />

      {/* Срок задачи — сегодня */}
      <Checkbox
        checked={informAboutTodaysTasks}
        onChange={(e) =>
          updateProjectOptions("informAboutTodaysTasks", e.target.checked)
        }
        ariaLabel={t("project.settings.notifications.todaysTasks.label", "Notify when a task is due today")}
        className="py-3"
        inputClassName="h-5 w-5"
        label={t("project.settings.notifications.todaysTasks.label", "Notify when a task is due today")}
        description={t("project.settings.notifications.todaysTasks.description", "Sent to every task participant, by push and/or email depending on their own notification settings.")}
      />

      {/* Просроченные задачи */}
      <Checkbox
        checked={informAboutExpiredTasks}
        onChange={(e) =>
          updateProjectOptions("informAboutExpiredTasks", e.target.checked)
        }
        ariaLabel={t("project.settings.notifications.expiredTasks.label", "Notify about overdue tasks")}
        className="py-3"
        inputClassName="h-5 w-5"
        label={t("project.settings.notifications.expiredTasks.label", "Notify about overdue tasks")}
        description={t("project.settings.notifications.expiredTasks.description", "Sent to every task participant, by push and/or email depending on their own notification settings.")}
      />

    </section>
  );
}
