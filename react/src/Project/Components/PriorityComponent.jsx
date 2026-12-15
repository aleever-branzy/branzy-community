import { normalizeTaskPriority, TASK_PRIORITY_KEYS } from "../../utils/taskPriority";
import React from "react";
import { useTranslation } from "react-i18next";

// Иконки важности задачи <<<
import { MdReportProblem } from "react-icons/md";
import { TiChevronRight } from "react-icons/ti";

// Конфиг для отображения важности на карточке <<<
const PRIORITY_ICON_CONFIG = (t) => ({
  none: {
    label: t("project.card.priority.none", "Not specified"),
    colorClass: "",
    type: "none",
  },
  low: {
    label: t("project.card.priority.low", "Standard"),
    colorClass:
      "text-emerald-500 dark:text-emerald-400 transition-colors duration-200",
    type: "arrows",
    count: 1,
  },
  medium: {
    label: t("project.card.priority.medium", "Medium importance"),
    colorClass:
      "text-amber-500 dark:text-amber-400 transition-colors duration-200",
    type: "arrows",
    count: 2,
  },
  high: {
    label: t("project.card.priority.high", "High importance"),
    colorClass:
      "text-orange-500 dark:text-orange-400 transition-colors duration-200",
    type: "arrows",
    count: 3,
  },
  critical: {
    label: t("project.card.priority.critical", "Critical importance"),
    colorClass:
      "text-red-600 dark:text-red-400 transition-colors duration-200",
    type: "critical",
    count: 3,
  },
});

function normalizePriorityKey(priority) { return TASK_PRIORITY_KEYS[normalizeTaskPriority(priority)]; }

function getPriorityConfig(priority, t) {
  const value = normalizePriorityKey(priority);
  const config = PRIORITY_ICON_CONFIG(t);
  let cfg = config[value];
  if (!cfg) {
    cfg = config.none;
  }
  return cfg;
}

export default function PriorityIconInline(props) {
  const { t } = useTranslation();
  const priority = props.priority;
  const key = normalizePriorityKey(priority);
  const cfg = getPriorityConfig(key, t);

  if (key === "none" || cfg.type === "none") {
    return null;
  }

  const className =
    "h-4 w-4 " +
    cfg.colorClass +
    " drop-shadow-sm dark:drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]";

  const items = [];

  if (cfg.type === "critical") {
    for (let i = 0; i < (cfg.count || 1); i++) {
      items.push(<MdReportProblem key={i} className={className} />);
    }
  } else {
    for (let i = 0; i < (cfg.count || 1); i++) {
      items.push(<TiChevronRight key={i} className={className} />);
    }
  }

  return (
    <span className="inline-flex items-center text-slate-700 dark:text-slate-200 transition-colors duration-200" title={cfg.label}>
      {items}
    </span>
  );
}
