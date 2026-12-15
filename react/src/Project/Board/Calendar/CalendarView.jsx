import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronLeftIcon, ChevronRightIcon } from "@heroicons/react/24/outline";
import { MdRepeat } from "react-icons/md";
import { projectDueDates } from "../../Task/Recurrence/recurrencePresets";
import { isClosedColumnType } from "../shared/filterParams.js";
import Checkbox from "../../../Components/Checkbox";
import { barColor } from "../shared/barColor";
import StageDoneIndicator from "../shared/StageDoneIndicator";
import NewTaskMark from "../shared/NewTaskMark";
import { useBulkPendingClass } from "../shared/bulkPending";

function parse(value) { if (!value) return null; const d = new Date(String(value).slice(0, 10) + "T00:00:00"); return Number.isNaN(d.getTime()) ? null : d; }
function iso(d) { return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-"); }

const WEEKS_AROUND = 104; // два года в каждую сторону от текущей недели
// Месяц недели — по четвергу: к нему относится большинство дней недели.
function weekMonth(week) { const d = week[3]; return { y: d.getFullYear(), m: d.getMonth() }; }

// Календарь с непрерывной вертикальной прокруткой: фокусный месяц определяется по прокрутке.
// Задача стоит в ячейке дня срока (dateTo).
export default function CalendarView({ selection, tasks, openTask, onAddOnDay }) {
  const pendingClass = useBulkPendingClass();
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage || i18n.language || "en";
  const ru = String(locale).startsWith("ru");
  const todayIso = iso(new Date());
  const scrollRef = useRef(null);
  const targetRef = useRef(null); // месяц, к которому едем кнопкой (пока идёт плавная прокрутка)

  const weeks = useMemo(() => {
    const now = new Date();
    const offset = (now.getDay() + 6) % 7; // неделя с понедельника
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset - WEEKS_AROUND * 7);
    return Array.from({ length: WEEKS_AROUND * 2 + 1 }, (_, w) => Array.from({ length: 7 }, (_, d) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + w * 7 + d)));
  }, []);
  const weekdays = weeks[0].map(day => day.toLocaleDateString(locale, { weekday: "short" }));
  const [focus, setFocus] = useState(function () { const n = new Date(); return { y: n.getFullYear(), m: n.getMonth() }; });

  const byDay = useMemo(() => {
    const map = new Map();
    tasks.forEach(task => {
      const d = parse(task.dateTo);
      if (!d) return;
      const key = iso(d);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(task);
    });
    return map;
  }, [tasks]);
  // Будущие повторы: только проекция на сетку календаря, задач в базе за ними нет.
  const projectedByDay = useMemo(() => {
    const map = new Map();
    const until = weeks[weeks.length - 1][6];
    tasks.forEach(task => {
      if (!task.isSeriesHead || task.columnSuccessStatus || isClosedColumnType(task.columnType)) return;
      projectDueDates(task.recurrence, parse(task.dateTo), until).forEach(date => {
        const key = iso(date);
        if (!map.has(key)) map.set(key, []);
        map.get(key).push(task);
      });
    });
    return map;
  }, [tasks, weeks]);
  const noDue = useMemo(() => tasks.filter(task => !parse(task.dateTo)).length, [tasks]);

  const weekIndexOfMonth = useCallback((y, m) => weeks.findIndex(week => { const f = weekMonth(week); return f.y === y && f.m === m; }), [weeks]);
  const scrollToMonth = useCallback((y, m, smooth) => {
    const box = scrollRef.current;
    const row = box && box.children[weekIndexOfMonth(y, m)];
    if (!row) return false;
    box.scrollTo({ top: row.offsetTop, behavior: smooth ? "smooth" : "auto" });
    return true;
  }, [weekIndexOfMonth]);

  useLayoutEffect(() => { scrollToMonth(focus.y, focus.m, false); }, []);

  // Фокусный месяц — по строке, лежащей у верхнего края окна.
  const onScroll = useCallback(() => {
    const box = scrollRef.current;
    if (!box) return;
    const rows = box.children;
    const probe = box.scrollTop + 40;
    let lo = 0, hi = rows.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (rows[mid].offsetTop <= probe) lo = mid; else hi = mid - 1; }
    const next = weekMonth(weeks[lo]);
    setFocus(prev => (prev.y === next.y && prev.m === next.m ? prev : next));
    // Прокрутка остановилась — «цель» кнопки больше не нужна.
    clearTimeout(idleTimer.current);
    idleTimer.current = setTimeout(() => { targetRef.current = null; }, 200);
  }, [weeks]);

  const shift = n => {
    const base = targetRef.current || focus;
    const target = new Date(base.y, base.m + n, 1);
    const y = target.getFullYear(), m = target.getMonth();
    if (scrollToMonth(y, m, true)) targetRef.current = { y, m };
  };
  const goToday = () => { const n = new Date(); targetRef.current = { y: n.getFullYear(), m: n.getMonth() }; scrollToMonth(n.getFullYear(), n.getMonth(), true); };
  // Ручная прокрутка отменяет «цель» кнопки.
  const dropTarget = () => { targetRef.current = null; };
  const idleTimer = useRef(null);
  useEffect(() => () => clearTimeout(idleTimer.current), []);

  const navBtn = "cursor-pointer rounded-md p-1.5 text-gray-500 transition hover:bg-gray-100 hover:text-gray-900 dark:hover:bg-white/10 dark:hover:text-white";
  const title = new Date(focus.y, focus.m, 1).toLocaleDateString(locale, { month: "long", year: "numeric" });

  return <div className="flex h-full min-h-[560px] flex-col text-sm">
    <div className="flex shrink-0 items-center gap-2 border-b border-gray-200 px-4 py-2 dark:border-gray-800">
      <button type="button" onClick={() => shift(-1)} aria-label={ru ? "Предыдущий месяц" : "Previous month"} className={navBtn}><ChevronLeftIcon className="h-5 w-5" /></button>
      <button type="button" onClick={() => shift(1)} aria-label={ru ? "Следующий месяц" : "Next month"} className={navBtn}><ChevronRightIcon className="h-5 w-5" /></button>
      <h2 className="min-w-0 truncate text-base font-semibold capitalize">{title}</h2>
      <button type="button" onClick={goToday} className="ml-1 cursor-pointer rounded-md border border-gray-200 px-2.5 py-1 text-xs font-medium text-gray-600 transition hover:bg-gray-100 dark:border-gray-700 dark:text-slate-300 dark:hover:bg-white/10">{ru ? "Сегодня" : "Today"}</button>
      {noDue > 0 && <span className="ml-auto shrink-0 text-xs text-gray-400">{ru ? "Без срока: " : "No due date: "}{noDue}</span>}
    </div>
    <div className="grid shrink-0 grid-cols-7 border-b border-gray-200 bg-gray-50 text-[11px] font-medium uppercase tracking-[0.025em] text-gray-500 dark:border-gray-800 dark:bg-gray-900">
      {weekdays.map((name, i) => <div key={i} className="px-2 py-1.5">{name}</div>)}
    </div>
    <div ref={scrollRef} onScroll={onScroll} onWheel={dropTarget} onTouchStart={dropTarget} onPointerDown={dropTarget} className="relative min-h-0 flex-1 overflow-y-auto">
      {weeks.map((week, w) => <div key={w} className="grid min-h-[132px] grid-cols-7">
        {week.map(day => {
          const key = iso(day);
          const shaded = day.getMonth() % 2 === 1;
          const list = byDay.get(key) || [];
          const isToday = key === todayIso;
          return <div key={key} onClick={onAddOnDay ? () => onAddOnDay(day) : undefined} className={"flex flex-col border-b border-r border-gray-200 p-1 transition-colors dark:border-gray-800 " + (shaded ? "bg-gray-50/70 dark:bg-white/[0.03] " : "") + "hover:bg-indigo-50/70 dark:hover:bg-white/[0.07] " + (onAddOnDay ? "cursor-pointer" : "")}>
            <div className="mb-1 flex items-center gap-1 px-1">
              <span className={"inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs " + (isToday ? "bg-red-500 font-semibold text-white" : "text-gray-700 dark:text-slate-200")}>{day.getDate()}</span>
              {day.getDate() === 1 && <span className="text-[11px] font-medium uppercase text-gray-400">{day.toLocaleDateString(locale, { month: "short" })}</span>}
            </div>
            <div className="flex flex-col gap-1">
              {list.map(task => { return <button key={task.id} data-owl-task={task.id} type="button" onClick={e => { e.stopPropagation(); openTask(task.id); }} title={task.name} className={"flex w-full shrink-0 cursor-pointer items-center gap-1.5 rounded px-2 py-1 text-left text-white transition hover:brightness-125 " + barColor(task).bg + pendingClass(task.id)}>{selection && <Checkbox variant="round" size="sm" ariaLabel={task.name} checked={selection.selectedIds.has(String(task.id))} onChange={() => selection.onToggleSelect(task.id, task.columnId)} />}<span className="min-w-0 flex-1 truncate sm:text-sm text-base font-medium">{task.name}</span><NewTaskMark isNew={task.isNew} onColor /><StageDoneIndicator done={task.columnSuccessStatus} onColor /></button>; })}
              {(projectedByDay.get(key) || []).map(task => <button key={"repeat-" + task.id} type="button" onClick={e => { e.stopPropagation(); openTask(task.id); }} title={t("repeats.projected", "Future repeat") + ": " + task.name} className="flex w-full shrink-0 cursor-pointer items-center gap-1.5 rounded border border-dashed border-gray-300 px-2 py-1 text-left text-gray-500 opacity-80 transition hover:opacity-100 dark:border-gray-600 dark:text-slate-400"><span aria-hidden="true" className={"h-2 w-2 shrink-0 rounded-full " + barColor(task).bg} /><span className="min-w-0 flex-1 truncate sm:text-sm text-base">{task.name}</span><MdRepeat aria-hidden="true" className="h-3.5 w-3.5 shrink-0" /></button>)}
            </div>
          </div>;
        })}
      </div>)}
    </div>
  </div>;
}
