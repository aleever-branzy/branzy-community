import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import rest from "../../../http/axios";
import Checkbox from "../../../Components/Checkbox";
import RadioItem from "../../../Components/RadioItem";
import { useSettings } from "../SettingsTabView";

const FREQUENCIES = [
  ["hour", "Every hour"],
  ["4h", "Every 4 hours"],
  ["day", "Once a day"],
  ["3days", "Every 3 days"],
  ["week", "Once a week"],
  ["off", "Never"],
];

export default function OwlSettings() {
  const { t } = useTranslation();
  const { projectId, showSnackbar } = useSettings();
  const [data, setData] = useState(null);
  const [days, setDays] = useState("");

  function apply(payload) {
    setData(payload);
    setDays(String(payload.settings.staleDays));
  }
  function fail() {
    showSnackbar(t("owls.settings.error", "Could not save owl settings"), "error");
  }

  useEffect(function () {
    let active = true;
    setData(null);
    rest.get("/owl_settings/" + projectId).then(function (response) { if (active) apply(response.data); }).catch(fail);
    return function () { active = false; };
  }, [projectId]);

  if (!data) return null;
  const settings = data.settings;

  function save(changes) {
    setData(function (prev) { return { ...prev, settings: { ...prev.settings, ...changes } }; });
    rest.post("/owl_settings/" + projectId, changes).then(function (response) { apply(response.data); }).catch(fail);
  }
  function saveDays() {
    const value = Math.min(365, Math.max(1, parseInt(days, 10) || settings.staleDays));
    setDays(String(value));
    if (value !== settings.staleDays) save({ staleDays: value });
  }
  function toggleColumn(id, watched) {
    const others = settings.mutedColumnIds.filter(function (item) { return item !== id; });
    save({ mutedColumnIds: watched ? others : others.concat(id) });
  }

  const heading = "mb-3 mt-6 text-sm font-semibold text-gray-900 dark:text-gray-200";
  return (
    <section className="p-4">
      <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-300">{t("owls.settings.title", "Owls")}</h1>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t("owls.settings.intro", "Three owlets run across your tasks and bring reminders. These settings apply to everyone in the project.")}</p>

      <h2 className={heading}>{t("owls.settings.frequency", "How often they run")}</h2>
      <div className="grid gap-2 sm:grid-cols-2">
        {FREQUENCIES.map(function (entry) {
          return <RadioItem key={entry[0]} name="owl-frequency" value={entry[0]} checked={settings.frequency === entry[0]} onChange={function () { save({ frequency: entry[0] }); }} title={t("owls.settings.every." + entry[0], entry[1])} />;
        })}
      </div>

      <h2 className={heading}>{t("owls.settings.what", "What they remind about")}</h2>
      <Checkbox className="py-2" inputClassName="h-5 w-5" checked={settings.overdue} onChange={function (e) { save({ overdue: e.target.checked }); }} label={t("owls.settings.overdue", "Overdue tasks")} description={t("owls.settings.overdueHint", "Tasks with a due date in the past.")} />
      <Checkbox className="py-2" inputClassName="h-5 w-5" checked={settings.stale} onChange={function (e) { save({ stale: e.target.checked }); }} label={t("owls.settings.stale", "Tasks that have not moved for a long time")} description={t("owls.settings.staleHint", "Only tasks without a due date.")} />
      <label className="ml-8 flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
        {t("owls.settings.days", "Days without moving")}
        <input type="number" min="1" max="365" disabled={!settings.stale} value={days} onChange={function (e) { setDays(e.target.value); }} onBlur={saveDays} onKeyDown={function (e) { if (e.key === "Enter") e.currentTarget.blur(); }} className="w-20 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-slate-900 outline-none focus:ring-2 focus:ring-indigo-400 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100" />
      </label>

      <h2 className={heading}>{t("owls.settings.columns", "Statuses they watch")}</h2>
      {data.columns.map(function (column) {
        return <Checkbox key={column.id} className="py-1.5" inputClassName="h-5 w-5" checked={!settings.mutedColumnIds.includes(column.id)} onChange={function (e) { toggleColumn(column.id, e.target.checked); }} label={<span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: column.color }} />{column.name}</span>} />;
      })}
    </section>
  );
}
