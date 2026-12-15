import React, { useMemo, useState, useEffect } from "react";
import Button from "./Button";
import {
  addDays,
  addMonths,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { useTranslation } from "react-i18next";
import TimeWheelPicker from "./TimeWheelPicker";

function ChevronLeftIcon(props) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <path
        fill="currentColor"
        d="M15.41 7.41 14 6l-6 6 6 6 1.41-1.41L10.83 12z"
      />
    </svg>
  );
}
function ChevronRightIcon(props) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <path
        fill="currentColor"
        d="M8.59 16.59 10 18l6-6-6-6-1.41 1.41L12.17 12z"
      />
    </svg>
  );
}

const DEFAULT_QUICK_PICK_DEFS = [
  { key: "today", days: 0 },
  { key: "tomorrow", days: 1 },
  { key: "afterTomorrow", days: 2 },
  { key: "inWeek", days: 7 },
  { key: "inTwoWeeks", days: 14 },
  { key: "inMonth", days: 30 },
];

const QUICK_PICK_LABELS = {
  today: "Today",
  tomorrow: "Tomorrow",
  afterTomorrow: "Day after tomorrow",
  inWeek: "In a week",
  inTwoWeeks: "In two weeks",
  inMonth: "In a month",
};

export default function DatePickerTW({
  value,
  onChange,
  onMonthChange,
  initialMonth,
  weekStartsOn = 1,
  locale,
  dayMetaByIso = {},
  className = "",
  showTime = false,
  timeLabel,
  showQuickPicks = false,
  quickPicks,
  onClear,
  clearLabel,
  rangeStart = null,
  rangeEnd = null,
  minDate = null,
}) {
  const { t } = useTranslation();

  const localizedQuickPicks = useMemo(
    function () {
      return (quickPicks ?? DEFAULT_QUICK_PICK_DEFS).map(function (pick) {
        return {
          ...pick,
          label:
            pick.label ||
            t(`components.datePickerTW.quickPicks.${pick.key}`, {
              defaultValue: QUICK_PICK_LABELS[pick.key] || "Quick date",
            }),
        };
      });
    },
    [quickPicks, t],
  );

  const initial = value
    ? startOfMonth(value)
    : initialMonth
      ? startOfMonth(initialMonth)
      : startOfMonth(new Date());
  const [month, setMonth] = useState(initial);

  useEffect(
    function () {
      if (!value) return;
      const valueMonth = startOfMonth(value);
      if (!isSameMonth(valueMonth, month)) {
        setMonth(valueMonth);
      }
    },
    [value],
  );

  useEffect(
    function () {
      if (typeof onMonthChange === "function") {
        onMonthChange(month);
      }
    },
    [month, onMonthChange],
  );

  const days = useMemo(
    function () {
      const start = startOfWeek(startOfMonth(month), { weekStartsOn });
      const end = endOfWeek(endOfMonth(month), { weekStartsOn });
      const arr = [];
      let cur = start;
      while (cur <= end) {
        arr.push(cur);
        cur = addDays(cur, 1);
      }
      return arr;
    },
    [month, weekStartsOn],
  );

  const monthLabel = useMemo(
    function () {
      try {
        return format(month, "LLLL yyyy", { locale });
      } catch (e) {
        return format(month, "MMMM yyyy");
      }
    },
    [month, locale],
  );

  const weekdayLabels = useMemo(
    function () {
      const start = startOfWeek(new Date(), { weekStartsOn });
      const out = [];
      for (let i = 0; i < 7; i++) {
        try {
          out.push(format(addDays(start, i), "EEEEE", { locale }));
        } catch (e) {
          out.push(format(addDays(start, i), "EEEEE"));
        }
      }
      return out;
    },
    [weekStartsOn, locale],
  );

  function handlePrevMonth() {
    setMonth(addMonths(month, -1));
  }
  function handleNextMonth() {
    setMonth(addMonths(month, 1));
  }
  function pickDate(d) {
    if (!onChange) return;
    if (showTime && value) {
      // сохраняем выбранное время при смене дня
      const combined = new Date(d);
      combined.setHours(value.getHours(), value.getMinutes(), 0, 0);
      onChange(combined);
    } else {
      onChange(d);
    }
  }

  function handleQuickPick(qp) {
    if (!onChange) return;
    const base =
      typeof qp.getDate === "function" ? qp.getDate() : addDays(new Date(), qp.days ?? 0);
    if (showTime && value) {
      base.setHours(value.getHours(), value.getMinutes(), 0, 0);
    } else {
      base.setHours(0, 0, 0, 0);
    }
    onChange(base);
  }

  return (
    <div
      className={
        "w-full rounded-lg bg-slate-50 shadow-sm transition-colors duration-300 dark:bg-slate-950/60 dark:ring-1 dark:ring-white/6 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] " +
        className
      }
    >
      <div className="w-full p-3 sm:p-4">
        <div className="flex flex-col sm:flex-row sm:items-start sm:gap-4">
          <div className="order-2 w-full sm:order-1 sm:flex-1">
            <div className="flex items-center w-full">
              <h2 className="flex-auto text-sm font-semibold text-gray-900 dark:text-slate-100 transition-colors duration-300">
                {monthLabel.charAt(0).toUpperCase() + monthLabel.slice(1)}
              </h2>
              <button
                type="button"
                className="-my-1.5 flex flex-none items-center justify-center rounded-full p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-600 dark:text-slate-500 dark:hover:bg-white/6 dark:hover:text-slate-200 transition-colors duration-200"
                onClick={handlePrevMonth}
                aria-label={t("components.datePickerTW.navigation.previousMonth", "Previous month")}
              >
                <span className="sr-only">
                  {t("components.datePickerTW.navigation.previousMonth", "Previous month")}
                </span>
                <ChevronLeftIcon className="size-5" />
              </button>
              <button
                type="button"
                className="-my-1.5 -mr-1.5 ml-2 flex flex-none items-center justify-center rounded-full p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-600 dark:text-slate-500 dark:hover:bg-white/6 dark:hover:text-slate-200 transition-colors duration-200"
                onClick={handleNextMonth}
                aria-label={t("components.datePickerTW.navigation.nextMonth", "Next month")}
              >
                <span className="sr-only">
                  {t("components.datePickerTW.navigation.nextMonth", "Next month")}
                </span>
                <ChevronRightIcon className="size-5" />
              </button>
            </div>

            <div className="mt-6 grid w-full grid-cols-7 text-center text-xs/6 text-slate-500 dark:text-slate-400 transition-colors duration-300">
              {weekdayLabels.map(function (w, i) {
                return <div key={i}>{w}</div>;
              })}
            </div>

            <div className="mt-2 grid w-full grid-cols-7 text-sm">
              {days.map(function (d, idx) {
                const iso = format(d, "yyyy-MM-dd");
                const inMonth = isSameMonth(d, month);
                const selected = value ? isSameDay(d, value) : false;
                const today = isToday(d);
                const meta =
                  dayMetaByIso && typeof dayMetaByIso === "object"
                    ? dayMetaByIso[iso]
                    : null;
                const count =
                  meta && Number.isFinite(Number(meta.count))
                    ? Number(meta.count)
                    : 0;
                const rs = rangeStart ? format(rangeStart, "yyyy-MM-dd") : null;
                const re = rangeEnd ? format(rangeEnd, "yyyy-MM-dd") : null;
                const disabled = minDate ? iso < format(minDate, "yyyy-MM-dd") : false;
                const hasRange = rs && re && rs <= re;
                const inside = hasRange && iso > rs && iso < re;
                const isRangeStart = hasRange && iso === rs && rs !== re;
                const isRangeEnd = hasRange && iso === re && rs !== re;
                return (
                  <div
                    key={iso}
                    data-first-line={idx <= 6 ? "" : undefined}
                    className="relative py-2 not-data-first-line:border-t not-data-first-line:border-gray-200 dark:not-data-first-line:border-white/8 transition-colors duration-300"
                  >
                    {(inside || isRangeStart || isRangeEnd) && (
                      <span
                        aria-hidden="true"
                        className={
                          "pointer-events-none absolute top-2 h-8 bg-indigo-100 dark:bg-indigo-500/20 " +
                          (inside ? "inset-x-0" : isRangeStart ? "left-1/2 right-0" : "left-0 right-1/2")
                        }
                      />
                    )}
                    <button
                      type="button"
                      data-is-today={today ? "" : undefined}
                      data-is-selected={selected ? "" : undefined}
                      data-is-current-month={inMonth ? "" : undefined}
                      disabled={disabled}
                      aria-disabled={disabled ? "true" : undefined}
                      onClick={function () {
                        if (disabled) return;
                        pickDate(d);
                      }}
                      className={`relative mx-auto flex size-8 items-center justify-center rounded-full
                                 transition-colors duration-200
                                 not-data-is-selected:not-data-is-today:not-data-is-current-month:text-slate-400 dark:not-data-is-selected:not-data-is-today:not-data-is-current-month:text-slate-600
                                 not-data-is-selected:hover:bg-slate-200 dark:not-data-is-selected:hover:bg-white/8
                                 not-data-is-selected:not-data-is-today:data-is-current-month:text-gray-900 dark:not-data-is-selected:not-data-is-today:data-is-current-month:text-slate-200
                                 data-is-selected:font-semibold data-is-selected:text-slate-50
                                 data-is-selected:not-data-is-today:bg-gray-900 dark:data-is-selected:not-data-is-today:bg-slate-100 dark:data-is-selected:not-data-is-today:text-gray-900
                                 data-is-today:font-semibold
                                 not-data-is-selected:data-is-today:text-indigo-700 dark:not-data-is-selected:data-is-today:text-indigo-300
                                 data-is-selected:data-is-today:bg-indigo-600 dark:data-is-selected:data-is-today:bg-indigo-500` +
                        ((isRangeStart || isRangeEnd) && !selected ? " bg-indigo-200 dark:bg-indigo-500/40" : "") +
                        (disabled ? " cursor-not-allowed !text-slate-300 line-through hover:!bg-transparent dark:!text-slate-700" : "")}
                    >
                      <time dateTime={iso}>{format(d, "d")}</time>
                    </button>
                    {count > 0 ? (
                      <div className="mt-1 flex justify-center">
                        <span
                          className={
                            "block h-1.5 rounded-full transition-colors duration-200 " +
                            (selected
                              ? "w-3 bg-indigo-500"
                              : today
                                ? "w-3 bg-indigo-400"
                                : "w-2 bg-orange-400")
                          }
                        />
                      </div>
                    ) : (
                      <div className="mt-1 h-1.5" />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {showTime && (
            <div className="order-3 mt-4 border-t border-gray-200 pt-3 dark:border-white/8 sm:order-2 sm:mt-0 sm:w-auto sm:border-t-0 sm:border-l sm:pl-4 sm:pt-0">
              <div className="mb-1 text-center text-xs font-medium text-slate-500 dark:text-slate-400">
                {timeLabel ?? t("components.datePickerTW.fields.time", "Time")}
              </div>
              <TimeWheelPicker value={value} onChange={onChange} />
            </div>
          )}

          {showQuickPicks && (
            <div className="order-1 mt-0 flex flex-col gap-1.5 border-b border-gray-200 pb-3 dark:border-white/8 sm:order-3 sm:w-40 sm:shrink-0 sm:border-b-0 sm:border-l sm:pb-0 sm:pl-4">
              {onClear && (
                <button
                  type="button"
                  onClick={onClear}
                  className="w-full cursor-pointer rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-left text-sm font-medium text-red-600 transition-colors hover:bg-red-100 dark:border-red-500/30 dark:bg-red-900/20 dark:text-red-300 dark:hover:bg-red-900/30"
                >
                  {clearLabel ?? t("components.datePickerTW.actions.noDate", "No date")}
                </button>
              )}
              {localizedQuickPicks.map(function (qp) {
                const base =
                  typeof qp.getDate === "function"
                    ? qp.getDate()
                    : addDays(new Date(), qp.days ?? 0);
                const isSelected = value ? isSameDay(value, base) : false;
                return (
                  <Button
                    key={qp.key}
                    variant={isSelected ? "active" : "secondary"}
                    size="sm"
                    rounded="lg"
                    withBackground
                    onClick={function () {
                      handleQuickPick(qp);
                    }}
                    className="w-full !justify-start py-2.5 text-left"
                  >
                    {qp.label}
                  </Button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
