import React, { useEffect, useRef, useState } from "react";
import {
  MdChecklist,
  MdEvent,
  MdCloudUpload,
  MdSearch,
  MdSettings,
  MdVideocam,
} from "react-icons/md";
import { useTranslation } from "react-i18next";

// Команды одинаковы во всех чатах (канал, задача, личный, группа). Единственное
// исключение — taskOnly: команда имеет смысл только внутри чата задачи.
const COMMANDS = [
  {
    name: "task",
    labelKey: "task",
    descriptionKey: "task",
    icon: MdChecklist,
  },
  {
    name: "meeting",
    labelKey: "meeting",
    descriptionKey: "meeting",
    icon: MdEvent,
  },
  {
    name: "call",
    labelKey: "call",
    descriptionKey: "call",
    icon: MdVideocam,
    instant: true,
  },
  {
    name: "gdrive",
    labelKey: "gdrive",
    descriptionKey: "gdrive",
    icon: MdCloudUpload,
    instant: true,
    integration: "google_drive",
  },
  {
    name: "yadisk",
    labelKey: "yadisk",
    descriptionKey: "yadisk",
    icon: MdCloudUpload,
    instant: true,
    integration: "yandex_disk",
  },
  {
    name: "dropbox",
    labelKey: "dropbox",
    descriptionKey: "dropbox",
    icon: MdCloudUpload,
    instant: true,
    integration: "dropbox",
  },
  {
    name: "find",
    labelKey: "find",
    descriptionKey: "find",
    icon: MdSearch,
  },
];

const COMMAND_COPY = {
  task: { label: "Task", description: "Create and assign a task" },
  meeting: { label: "Meeting", description: "Schedule a meeting" },
  call: { label: "Call", description: "Start a video or audio call in this chat" },
  gdrive: { label: "Google Drive", description: "Upload a file to Google Drive and share it" },
  yadisk: { label: "Yandex Disk", description: "Upload a file to Yandex Disk and share it" },
  dropbox: { label: "Dropbox", description: "Upload a file to Dropbox and share it" },
  find: { label: "Find", description: "Find a task or message" },
};

export default function SlashCommandPopover({ query, onSelect, onConfig, onClose, isTaskChat = false, activeIntegrations }) {
  const { t } = useTranslation();
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef(null);

  const filtered = COMMANDS.filter((c) =>
    (!c.taskOnly || isTaskChat) &&
    (!c.integration || (activeIntegrations && activeIntegrations.has(c.integration))) &&
    (query ? c.name.startsWith(query.toLowerCase()) : true),
  );

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === "Escape") { onClose(); return; }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((i) => Math.min(i + 1, filtered.length - 1));
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((i) => Math.max(i - 1, 0));
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        if (filtered[activeIndex]) onSelect(filtered[activeIndex]);
        return;
      }
    }
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [filtered, activeIndex, onSelect, onClose]);

  if (filtered.length === 0) return null;

  return (
    <div
      ref={containerRef}
      className="w-fit min-w-[260px] max-w-full self-start rounded-xl border border-gray-200 bg-white px-2 py-2 dark:border-gray-700 dark:bg-gray-900 shadow-lg transition-colors duration-200"
    >
      <div className="text-[11px] font-medium text-gray-400 dark:text-slate-500 px-2 pb-1 uppercase tracking-wide">
        {t("messenger.slashCommandPopover.header.title", "Commands")}
      </div>
      <div className="overflow-y-auto" style={{ maxHeight: "calc(4 * 52px)" }}>
      {filtered.map((cmd, idx) => {
        const Icon = cmd.icon;
        return (
          <div
            key={cmd.name}
            className={
              "flex w-full items-center gap-3 rounded-lg px-2 py-2 transition-colors duration-100 " +
              (idx === activeIndex
                ? "bg-indigo-50 dark:bg-indigo-900/30"
                : "hover:bg-gray-50 dark:hover:bg-slate-800")
            }
            onMouseEnter={() => setActiveIndex(idx)}
          >
            <button
              type="button"
              className="flex min-w-0 flex-1 items-center gap-3 text-left"
              onClick={() => onSelect(cmd)}
            >
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-indigo-100 text-indigo-600 dark:bg-indigo-900/50 dark:text-indigo-400">
                <Icon className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-medium text-gray-900 dark:text-gray-200">
                  /{cmd.name}
                  <span className="ml-2 font-normal text-gray-500 dark:text-slate-400">
                    {t(`messenger.slashCommandPopover.commands.${cmd.labelKey}.label`, {
                      defaultValue: COMMAND_COPY[cmd.labelKey]?.label || cmd.name,
                    })}
                  </span>
                </div>
                <div className="text-xs text-gray-400 dark:text-slate-500">
                  {t(`messenger.slashCommandPopover.commands.${cmd.descriptionKey}.description`, {
                    defaultValue: COMMAND_COPY[cmd.descriptionKey]?.description || "Run command",
                  })}
                </div>
              </div>
            </button>
            {cmd.configurable && typeof onConfig === "function" ? (
              <button
                type="button"
                title={t("messenger.slashCommandPopover.actions.settings", "Settings")}
                className="ml-1 shrink-0 rounded-md p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-slate-700 dark:hover:text-slate-300 transition-colors"
                onClick={(e) => { e.stopPropagation(); onConfig(cmd); }}
              >
                <MdSettings className="h-4 w-4" />
              </button>
            ) : null}
          </div>
        );
      })}
      </div>
    </div>
  );
}
