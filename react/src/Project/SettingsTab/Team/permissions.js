// Права участника проекта: ключи API и подписи (переводы — teamMate.permissions.*).
const TEXTS = {
  pCreateTask: ["createTask", "Create tasks", "Allows the member to create new tasks in the project."],
  pCreateChannels: ["createChannels", "Create channels", "Allows the member to create project channels."],
  pUpdateDates: ["updateDates", "Edit dates", "Allows changing task start and end dates."],
  pUpdateColumn: ["updateColumn", "Change status", "Allows changing task status and moving tasks between columns on the board."],
  pUpdatePriority: ["updatePriority", "Change priority", "Allows editing task priority."],
  pUpdateLabel: ["updateLabel", "Edit labels", "Allows assigning and changing task labels."],
  pProjectSettingsEntrance: ["projectSettingsEntrance", "Access project settings", "Allows access to project settings and changing the configuration."],
};

export const PERMISSION_KEYS = Object.keys(TEXTS);

export function permissionText(t, key, description = false) {
  const [name, label, details] = TEXTS[key];
  return t("project.settings.team.teamMate.permissions." + name + (description ? "Desc" : ""), {
    defaultValue: description ? details : label,
  });
}
