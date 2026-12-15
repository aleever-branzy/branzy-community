import useSocketEvent from "../../../socket/useSocketEvent";
import { isChatEngaged } from "../../../Messenger/notifications/soundManager";
import { publishProjectTaskEvent } from "../../taskEvents";

/**
 * Сокет-транспорт доски: серверные события задач превращаются в доменные
 * события (applyTaskEvent в useBoardAdapters), а счётчик непрочитанных на
 * карточке обновляется напрямую. Вынесен из KanbanView в отдельный хук.
 */
export default function useBoardRealtime(setColumns) {
  useSocketEvent("update_task_name", function (d) {
    publishProjectTaskEvent("update_task_name", d, { origin: "remote" });
  });
  useSocketEvent("update_task_labels", function (d) {
    publishProjectTaskEvent("update_task_labels", d, { origin: "remote" });
  });
  useSocketEvent("update_task_date_to", function (d) {
    publishProjectTaskEvent("update_task_date_to", d, { origin: "remote" });
  });
  useSocketEvent("add_subscriber_to_task", function (d) {
    publishProjectTaskEvent("add_subscriber_to_task", d, { origin: "remote" });
  });
  useSocketEvent("remove_subscriber_from_task", function (d) {
    publishProjectTaskEvent("remove_subscriber_from_task", d, { origin: "remote" });
  });
  useSocketEvent("remove_subscriber_from_project", function (d) {
    publishProjectTaskEvent("remove_subscriber_from_project", d, { origin: "remote" });
  });
  useSocketEvent("assign_responsible_to_task", function (d) {
    publishProjectTaskEvent("assign_responsible_to_task", d, { origin: "remote" });
  });
  useSocketEvent("update_task_column", function (d) {
    publishProjectTaskEvent("update_task_column", d, { origin: "remote" });
  });
  useSocketEvent("update_task_column_success_status", function (d) {
    publishProjectTaskEvent("update_task_column_success_status", d, { origin: "remote" });
  });
  useSocketEvent("add_task_in_project", function (d) {
    publishProjectTaskEvent("add_task_in_project", d, { origin: "remote" });
  });
  useSocketEvent("delete_task_from_project", function (d) {
    publishProjectTaskEvent("delete_task_from_project", d, { origin: "remote" });
  });
  useSocketEvent("update_task_recurrence", function (d) {
    publishProjectTaskEvent("update_task_recurrence", d, { origin: "remote" });
  });
  useSocketEvent("update_task_priority", function (d) {
    publishProjectTaskEvent("update_task_priority", d, { origin: "remote" });
  });
  useSocketEvent("update_task_phase", function (d) {
    publishProjectTaskEvent("update_task_phase", d, { origin: "remote" });
  });
  useSocketEvent("phases_changed", function (d) {
    publishProjectTaskEvent("phases_changed", d, { origin: "remote" });
  });
  useSocketEvent("update_task_color", function (d) {
    publishProjectTaskEvent("update_task_color", d, { origin: "remote" });
  });
  // Связи задач: таблица/Гант/календарь перечитывают иерархию.
  useSocketEvent("update_task_links", function (d) {
    publishProjectTaskEvent("update_task_links", d, { origin: "remote" });
  });
  useSocketEvent("clear_notification", function (d) {
    publishProjectTaskEvent("clear_notification", d, { origin: "remote" });
  });

  // Счётчик непрочитанных на карточке: событие приходит только получателю.
  useSocketEvent("unread_messages", function (d) {
    var taskId = d && d.taskId != null ? Number(d.taskId) : 0;
    if (!taskId) return;
    var action = d.action || "update";
    // Web: открытая задача сразу показывает чат — сообщение в нём считается
    // прочитанным (ChatView отправит /chat/read), карточку не трогаем.
    if (
      (action === "increment" || action === "update") &&
      isChatEngaged(d.chatId)
    ) {
      return;
    }
    var authoritative =
      typeof d.messageNtfc === "number" && Number.isFinite(d.messageNtfc)
        ? Math.max(0, Math.trunc(d.messageNtfc))
        : null;
    setColumns(function (prev) {
      var changed = false;
      var next = prev.map(function (col) {
        if (!Array.isArray(col.tasks)) return col;
        var hit = false;
        var tasks = col.tasks.map(function (task) {
          if (Number(task.id) !== taskId) return task;
          var current = Number(task.messsageNtfc) || 0;
          var value =
            authoritative !== null
              ? authoritative
              : action === "reset"
                ? 0
                : action === "increment"
                  ? current + 1
                  : action === "mark_unread"
                    ? Math.max(current, 1)
                    : current;
          var lastMessage = task.lastMessage || null;
          if (value === 0 || action === "reset") {
            lastMessage = null;
          } else if (action === "increment" && typeof d.message === "string") {
            lastMessage = {
              userId: Number(d.authorId) || 0,
              userName: d.author || "",
              userPic: d.authorPic || "",
              text: d.message.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 200),
              createdAt: d.createdAt || new Date().toISOString(),
            };
          }
          if (value === current && lastMessage === (task.lastMessage || null)) return task;
          hit = true;
          return Object.assign({}, task, { messsageNtfc: value, lastMessage: lastMessage });
        });
        if (!hit) return col;
        changed = true;
        return Object.assign({}, col, { tasks: tasks });
      });
      return changed ? next : prev;
    });
  });
}
