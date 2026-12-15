import React, { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { MdDragIndicator } from "react-icons/md";

import { createId } from "./blockModel/types";
import ContextMenu from "../ContextMenu";
import MeetingColorPicker, { normalizeMeetingColor } from "../MeetingColorPicker";

function startOfDay(value) {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
}

function addDays(value, count) {
  const date = new Date(value);
  date.setDate(date.getDate() + count);
  return date;
}

function diffDays(first, second) {
  return Math.round((startOfDay(first).getTime() - startOfDay(second).getTime()) / 86400000);
}

function formatDate(value) {
  const date = startOfDay(value);
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function parseDate(value) {
  if (!value) return null;
  const date = new Date(String(value).indexOf("T") >= 0 ? value : String(value) + "T00:00:00");
  if (Number.isNaN(date.getTime())) return null;
  return startOfDay(date);
}

function defaultStage() {
  const today = startOfDay(new Date());
  return {
    id: createId(),
    name: "",
    dateFrom: formatDate(today),
    dateTo: formatDate(addDays(today, 6)),
  };
}

function normalizeStage(stage) {
  const fallback = defaultStage();
  const dateFrom = parseDate(stage && stage.dateFrom) || parseDate(stage && stage.date_from) || parseDate(fallback.dateFrom);
  const dateTo = parseDate(stage && stage.dateTo) || parseDate(stage && stage.date_to) || parseDate(fallback.dateTo);
  const safeFrom = dateFrom || startOfDay(new Date());
  const safeTo = dateTo && dateTo >= safeFrom ? dateTo : safeFrom;

  return {
    id: stage && stage.id ? String(stage.id) : fallback.id,
    name: stage && typeof stage.name === "string" ? stage.name : "",
    color: normalizeMeetingColor(stage && stage.color),
    dateFrom: formatDate(safeFrom),
    dateTo: formatDate(safeTo),
  };
}

function buildRange(zoom, rangeStart, stages) {
  const days = zoom === "month" ? 450 : zoom === "day" ? 120 : 240;
  const start = startOfDay(rangeStart);
  const stageDates = stages.map(function (stage) { return parseDate(stage.dateTo); }).filter(Boolean);
  const minimumEnd = addDays(start, days - 1);
  const maxStageDate = stageDates.reduce(function (maxDate, date) {
    return !maxDate || date > maxDate ? date : maxDate;
  }, null);
  const stageEnd = maxStageDate ? addDays(maxStageDate, 7) : minimumEnd;
  const end = stageEnd > minimumEnd ? stageEnd : minimumEnd;
  return {
    start,
    end: startOfDay(end),
    days: diffDays(end, start) + 1,
  };
}

function buildDaysArray(start, end) {
  const days = [];
  const total = diffDays(end, start) + 1;
  for (let index = 0; index < total; index += 1) days.push(addDays(start, index));
  return days;
}

function buildMonthSegments(start, end) {
  const segments = [];
  let current = startOfDay(start);
  while (current <= end) {
    const monthEnd = startOfDay(new Date(current.getFullYear(), current.getMonth() + 1, 0));
    const segmentEnd = monthEnd < end ? monthEnd : end;
    segments.push({ from: current, to: segmentEnd });
    current = addDays(segmentEnd, 1);
  }
  return segments;
}

function displayDate(value) {
  return startOfDay(value).toLocaleDateString();
}

const GanttRow = React.memo(function GanttRow(props) {
  const {
    stage,
    editable,
    rangeStart,
    dayWidth,
    contentWidth,
    effectiveStart,
    effectiveEnd,
    todayIndex,
    todayInRange,
    isDragging,
    isSelected,
    isDragOver,
    onFocus,
    onNameCommit,
    startDrag,
    onBarClick,
    onStageDragStart,
    onStageDragOver,
    onStageDrop,
    onStageDragEnd,
    inputRef,
    t,
  } = props;
  const [draftName, setDraftName] = useState(stage.name || "");

  useEffect(function () {
    setDraftName(stage.name || "");
  }, [stage.id, stage.name]);

  const left = diffDays(effectiveStart, rangeStart) * dayWidth;
  const width = Math.max(8, (diffDays(effectiveEnd, effectiveStart) + 1) * dayWidth);
  const commitName = function () {
    if (draftName === (stage.name || "")) return;
    onNameCommit(stage.id, draftName);
  };

  return (
    <div
      className={[
        "flex border-b border-gray-200 dark:border-gray-700",
        isSelected ? "bg-indigo-50/70 dark:bg-indigo-500/15" : "",
        isDragOver ? "border-t-2 border-t-indigo-400 dark:border-t-indigo-300" : "",
        isDragging ? "opacity-60" : "",
      ].join(" ")}
      onPointerDown={onFocus}
      onDragOver={onStageDragOver}
      onDrop={onStageDrop}
    >
      <div className={[
        "sticky left-0 z-[30] flex w-[150px] shrink-0 self-stretch items-start border-r border-gray-200 px-2 py-1.5 dark:border-gray-700 sm:w-[200px] lg:w-[240px]",
        isSelected ? "bg-indigo-50 dark:bg-indigo-900" : "bg-gray-100 dark:bg-gray-900",
      ].join(" ")}>
        {editable ? (
          <span
            draggable
            onDragStart={onStageDragStart}
            onDragEnd={onStageDragEnd}
            title={t("components.blockEditor.ganttBlock.dragStage", "Перетащить этап")}
            className="mt-0.5 shrink-0 cursor-grab text-gray-400 hover:text-indigo-500 active:cursor-grabbing dark:text-slate-500 dark:hover:text-indigo-300"
          >
            <MdDragIndicator className="h-4 w-4" aria-hidden="true" />
          </span>
        ) : null}
        <div className="min-w-0 flex-1">
        {editable ? (
          <input
            ref={inputRef}
            type="text"
            value={draftName}
            onFocus={onFocus}
            onChange={function (event) { setDraftName(event.target.value); }}
            onBlur={commitName}
            onKeyDown={function (event) {
              if (event.key === "Enter") {
                event.preventDefault();
                event.currentTarget.blur();
              }
            }}
            placeholder={t("components.blockEditor.ganttBlock.stageNamePlaceholder", "Название этапа")}
            className="w-full min-w-0 border-0 bg-transparent p-0 text-sm font-medium text-gray-900 outline-none placeholder:text-gray-400 dark:text-slate-100 dark:placeholder:text-slate-500"
          />
        ) : (
          <div className="break-words text-sm font-medium text-gray-900 dark:text-slate-100">
            {stage.name || t("components.blockEditor.ganttBlock.unnamedStage", "Этап без названия")}
          </div>
        )}
        <div className="pt-1 text-[11px] text-gray-500 dark:text-slate-400">
          {displayDate(effectiveStart)} — {displayDate(effectiveEnd)}
        </div>
        </div>
      </div>

      <div
        className="relative min-h-[58px]"
        style={{
          width: contentWidth,
          backgroundImage: "linear-gradient(to right, rgba(148,163,184,0.25) 1px, transparent 1px)",
          backgroundSize: dayWidth + "px 1px",
        }}
      >
        {todayInRange ? <div className="pointer-events-none absolute bottom-0 top-0 z-10 w-0.5 bg-red-500" style={{ left: todayIndex * dayWidth }} /> : null}
        <div
          className={[
            "absolute top-3 h-7 rounded-md shadow-sm ring-1 ring-indigo-600/20 dark:ring-indigo-300/30",
            stage.color ? "" : "bg-gradient-to-br from-indigo-500 to-violet-600",
            editable ? (isDragging ? "cursor-grabbing" : "cursor-grab") : "cursor-default",
          ].join(" ")}
          style={{ left, width, backgroundColor: stage.color || undefined }}
          title={stage.name || t("components.blockEditor.ganttBlock.unnamedStage", "Этап без названия")}
          onClick={onBarClick}
          onMouseDown={function (event) {
            startDrag(event, stage, "move");
          }}
        >
          {editable ? (
            <>
              <div
                className="absolute inset-y-0 left-0 z-10 w-4 cursor-ew-resize rounded-l-md bg-white/20"
                onMouseDown={function (event) {
                  event.preventDefault();
                  event.stopPropagation();
                  startDrag(event, stage, "resize_left");
                }}
              />
              <div
                className="absolute inset-y-0 right-0 z-10 w-4 cursor-ew-resize rounded-r-md bg-white/20"
                onMouseDown={function (event) {
                  event.preventDefault();
                  event.stopPropagation();
                  startDrag(event, stage, "resize_right");
                }}
              />
            </>
          ) : null}
          <span className="pointer-events-none relative z-20 block truncate px-2 text-center text-[11px] leading-7 text-white">
            {stage.name || t("components.blockEditor.ganttBlock.stagePlaceholder", "Новый этап")}
          </span>
        </div>
      </div>
    </div>
  );
});

export default function GanttBlock(props) {
  const { block, editable = true, onChange, onFocus } = props;
  const { t } = useTranslation();
  const stages = useMemo(function () {
    return (Array.isArray(block && block.stages) ? block.stages : []).map(normalizeStage);
  }, [block && block.stages]);
  const today = useMemo(function () { return startOfDay(new Date()); }, []);
  const rangeStart = useMemo(function () {
    const dates = stages.map(function (stage) { return parseDate(stage.dateFrom); }).filter(Boolean);
    const minStageDate = dates.reduce(function (minDate, date) {
      return !minDate || date < minDate ? date : minDate;
    }, null);
    return addDays(minStageDate || today, -7);
  }, [stages, today]);

  const [zoom, setZoom] = useState("week");
  const [range, setRange] = useState(function () { return buildRange("week", rangeStart, stages); });
  const [draggingStageId, setDraggingStageId] = useState(null);
  const [reorderingStageId, setReorderingStageId] = useState(null);
  const [dragOverStageId, setDragOverStageId] = useState(null);
  const [selectedStageId, setSelectedStageId] = useState(null);
  const [colorMenu, setColorMenu] = useState(null);
  const dragRef = useRef(null);
  const previewRef = useRef(null);
  const repaintRef = useRef(null);
  const scrollRef = useRef(null);
  const scrollLeftRef = useRef(0);
  const didInitialScrollRef = useRef(false);
  const [dragTick, setDragTick] = useState(0);
  const inputRefs = useRef(new Map());
  const [focusStageId, setFocusStageId] = useState(null);

  useEffect(function () {
    setRange(buildRange(zoom, rangeStart, stages));
  }, [zoom, rangeStart, stages]);

  useEffect(function () {
    if (selectedStageId && stages.some(function (stage) { return String(stage.id) === String(selectedStageId); })) return;
    setSelectedStageId(stages.length ? stages[0].id : null);
  }, [stages, selectedStageId]);

  useEffect(function () {
    const input = focusStageId ? inputRefs.current.get(focusStageId) : null;
    if (input) {
      input.focus();
      input.select();
      setFocusStageId(null);
    }
  }, [focusStageId, stages.length]);

  const dayWidth = zoom === "month" ? 8 : zoom === "day" ? 28 : 16;
  const days = useMemo(function () { return buildDaysArray(range.start, range.end); }, [range.start, range.end]);
  const monthSegments = useMemo(function () { return buildMonthSegments(range.start, range.end); }, [range.start, range.end]);
  const contentWidth = days.length * dayWidth;

  useEffect(function () {
    const element = scrollRef.current;
    if (!element) return;
    const frame = requestAnimationFrame(function () {
      if (!didInitialScrollRef.current) {
        const todayIndex = diffDays(today, range.start);
        if (todayIndex >= 0 && todayIndex < days.length) {
          scrollLeftRef.current = Math.max(0, todayIndex * dayWidth - element.clientWidth / 2);
        }
        didInitialScrollRef.current = true;
      }
      const maxScrollLeft = Math.max(0, element.scrollWidth - element.clientWidth);
      element.scrollLeft = Math.min(scrollLeftRef.current, maxScrollLeft);
    });
    return function () { cancelAnimationFrame(frame); };
  }, [today, range.start, days.length, dayWidth]);

  useEffect(function () {
    return function () {
      if (repaintRef.current) cancelAnimationFrame(repaintRef.current);
    };
  }, []);

  function requestRepaint() {
    if (repaintRef.current) return;
    repaintRef.current = requestAnimationFrame(function () {
      repaintRef.current = null;
      setDragTick(function (value) { return value + 1; });
    });
  }

  function emitStages(nextStages) {
    if (typeof onChange === "function") onChange(nextStages);
  }

  function updateStage(stageId, patch) {
    emitStages(stages.map(function (stage) {
      return String(stage.id) === String(stageId) ? Object.assign({}, stage, patch) : stage;
    }));
  }

  function selectStage(stageId) {
    setSelectedStageId(stageId);
    if (typeof onFocus === "function") onFocus();
  }

  function addStage() {
    const selectedIndex = stages.findIndex(function (stage) {
      return String(stage.id) === String(selectedStageId);
    });
    const insertIndex = selectedIndex >= 0 ? selectedIndex + 1 : stages.length;
    const baseStage = selectedIndex >= 0 ? stages[selectedIndex] : stages[stages.length - 1];
    const baseEnd = baseStage && parseDate(baseStage.dateTo);
    const stage = defaultStage();
    if (baseEnd) {
      stage.dateFrom = formatDate(baseEnd);
      stage.dateTo = formatDate(addDays(baseEnd, 6));
    }
    const nextStages = stages.slice();
    nextStages.splice(insertIndex, 0, stage);
    emitStages(nextStages);
    setSelectedStageId(stage.id);
    setFocusStageId(stage.id);
  }

  function handleStageDragStart(event, stageId) {
    if (!editable) return;
    event.stopPropagation();
    setReorderingStageId(stageId);
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", String(stageId));
    }
  }

  function handleStageDragOver(event, stageId) {
    if (!reorderingStageId || String(reorderingStageId) === String(stageId)) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
    setDragOverStageId(stageId);
  }

  function handleStageDrop(event, targetStageId) {
    event.preventDefault();
    event.stopPropagation();
    const sourceStageId = reorderingStageId;
    setReorderingStageId(null);
    setDragOverStageId(null);
    if (!sourceStageId || String(sourceStageId) === String(targetStageId)) return;

    const nextStages = stages.slice();
    const sourceIndex = nextStages.findIndex(function (stage) {
      return String(stage.id) === String(sourceStageId);
    });
    if (sourceIndex < 0) return;
    const moving = nextStages.splice(sourceIndex, 1)[0];
    const targetIndex = nextStages.findIndex(function (stage) {
      return String(stage.id) === String(targetStageId);
    });
    if (targetIndex < 0) return;
    nextStages.splice(targetIndex, 0, moving);
    emitStages(nextStages);
    setSelectedStageId(sourceStageId);
  }

  function handleStageDragEnd() {
    setReorderingStageId(null);
    setDragOverStageId(null);
  }

  function openColorMenu(event, stageId) {
    if (!editable) return;
    event.stopPropagation();
    selectStage(stageId);
    const rect = event.currentTarget.getBoundingClientRect();
    setColorMenu({ stageId, x: rect.left, y: rect.bottom });
  }

  function changeStageColor(color) {
    if (!colorMenu) return;
    updateStage(colorMenu.stageId, { color: normalizeMeetingColor(color) });
    setColorMenu(null);
  }

  function startDrag(event, stage, mode) {
    if (!editable || !event || event.button !== 0) return;
    const from = parseDate(stage.dateFrom);
    const to = parseDate(stage.dateTo);
    if (!from || !to) return;
    event.preventDefault();
    event.stopPropagation();
    selectStage(stage.id);

    dragRef.current = {
      stageId: stage.id,
      mode,
      startX: event.clientX,
      originalFrom: from,
      originalTo: to,
      lastFrom: from,
      lastTo: to,
    };
    previewRef.current = { stageId: stage.id, from, to };
    setDraggingStageId(stage.id);
    requestRepaint();

    function clamp(nextFrom, nextTo) {
      const safeFrom = startOfDay(nextFrom);
      const safeTo = startOfDay(nextTo < safeFrom ? safeFrom : nextTo);
      return { from: safeFrom, to: safeTo };
    }

    function onMove(moveEvent) {
      const drag = dragRef.current;
      if (!drag) return;
      const delta = Math.round((moveEvent.clientX - drag.startX) / Math.max(1, dayWidth));
      let nextFrom = drag.originalFrom;
      let nextTo = drag.originalTo;
      if (drag.mode === "move") {
        nextFrom = addDays(drag.originalFrom, delta);
        nextTo = addDays(drag.originalTo, delta);
      } else if (drag.mode === "resize_left") {
        nextFrom = addDays(drag.originalFrom, delta);
      } else {
        nextTo = addDays(drag.originalTo, delta);
      }
      const clamped = clamp(nextFrom, nextTo);
      if (drag.mode === "resize_left" && clamped.from > drag.originalTo) clamped.from = drag.originalTo;
      if (drag.mode === "resize_right" && clamped.to < drag.originalFrom) clamped.to = drag.originalFrom;
      drag.lastFrom = clamped.from;
      drag.lastTo = clamped.to;
      previewRef.current = { stageId: drag.stageId, from: clamped.from, to: clamped.to };
      requestRepaint();
    }

    function onUp() {
      const drag = dragRef.current;
      dragRef.current = null;
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      setDraggingStageId(null);
      previewRef.current = null;
      requestRepaint();
      if (!drag) return;
      if (drag.lastFrom.getTime() === drag.originalFrom.getTime() && drag.lastTo.getTime() === drag.originalTo.getTime()) return;
      updateStage(drag.stageId, {
        dateFrom: formatDate(drag.lastFrom),
        dateTo: formatDate(drag.lastTo),
      });
    }

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }

  const rowVMs = useMemo(function () {
    const preview = previewRef.current;
    return stages.map(function (stage) {
      let from = parseDate(stage.dateFrom);
      let to = parseDate(stage.dateTo) || from;
      if (preview && String(preview.stageId) === String(stage.id)) {
        from = preview.from;
        to = preview.to;
      }
      if (!from || !to || to < range.start || from > range.end) return null;
      return {
        stage,
        effectiveStart: from < range.start ? range.start : from,
        effectiveEnd: to > range.end ? range.end : to,
      };
    }).filter(Boolean);
  }, [stages, range.start, range.end, draggingStageId, dragTick]);

  const todayIndex = diffDays(today, range.start);
  const todayInRange = todayIndex >= 0 && todayIndex < days.length;

  return (
    <div className="relative w-full min-w-0 rounded-xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900" onPointerDown={onFocus}>
      <div className="flex items-center justify-between gap-3 border-b border-gray-200 px-3 py-2 dark:border-gray-700">
        <div className="text-sm font-semibold text-gray-800 dark:text-slate-200">
          {t("components.blockEditor.ganttBlock.title", "Диаграмма Ганта")}
        </div>
        <div className="flex items-center rounded-full border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900">
          {[
            ["day", t("components.blockEditor.ganttBlock.zoom.day", "День")],
            ["week", t("components.blockEditor.ganttBlock.zoom.week", "Неделя")],
            ["month", t("components.blockEditor.ganttBlock.zoom.month", "Месяц")],
          ].map(function (item) {
            return (
              <button
                key={item[0]}
                type="button"
                onClick={function () { setZoom(item[0]); }}
                className={[
                  "px-2.5 py-1 text-xs font-semibold transition-colors",
                  zoom === item[0]
                    ? "rounded-full bg-indigo-600 text-white"
                    : "text-gray-600 hover:text-gray-900 dark:text-slate-400 dark:hover:text-slate-100",
                ].join(" ")}
              >
                {item[1]}
              </button>
            );
          })}
        </div>
      </div>

      <div
        ref={scrollRef}
        className="max-w-full overflow-auto"
        onScroll={function (event) {
          scrollLeftRef.current = event.currentTarget.scrollLeft;
        }}
      >
        <div className="min-w-max">
          <div className="sticky top-0 z-20 flex border-b border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900">
            <div className="sticky left-0 z-[24] w-[150px] shrink-0 border-r border-gray-200 bg-gray-100 px-2 py-1.5 text-xs font-semibold text-gray-600 dark:border-gray-700 dark:bg-gray-900 dark:text-slate-400 sm:w-[200px] lg:w-[240px]">
              {t("components.blockEditor.ganttBlock.stages", "Этапы")}
            </div>
            <div className="relative" style={{ width: contentWidth }}>
              <div className="flex h-7 border-b border-gray-200 dark:border-gray-700">
                {monthSegments.map(function (segment) {
                  const label = segment.from.toLocaleString(undefined, { month: "short", year: "numeric" });
                  return <div key={segment.from.toISOString()} className="flex items-center justify-center border-r border-gray-200/60 text-[10px] text-gray-500 dark:border-gray-700/60 dark:text-slate-500" style={{ width: (diffDays(segment.to, segment.from) + 1) * dayWidth }}>{label}</div>;
                })}
              </div>
              <div className="flex h-6">
                {days.map(function (day) {
                  const show = zoom === "month" ? day.getDate() === 1 : true;
                  return <div key={day.toISOString()} className="flex items-center justify-center border-r border-gray-200/40 text-[10px] text-gray-500 dark:border-gray-700/40 dark:text-slate-500" style={{ width: dayWidth }}>{show ? day.getDate() : ""}</div>;
                })}
              </div>
            </div>
          </div>

          <div className="relative">
            {rowVMs.map(function (vm) {
              return (
                <GanttRow
                  key={String(vm.stage.id)}
                  stage={vm.stage}
                  editable={editable}
                  rangeStart={range.start}
                  dayWidth={dayWidth}
                  contentWidth={contentWidth}
                  effectiveStart={vm.effectiveStart}
                  effectiveEnd={vm.effectiveEnd}
                  todayIndex={todayIndex}
                  todayInRange={todayInRange}
                  isDragging={String(draggingStageId) === String(vm.stage.id)}
                  isSelected={String(selectedStageId) === String(vm.stage.id)}
                  isDragOver={String(dragOverStageId) === String(vm.stage.id)}
                  onFocus={function () { selectStage(vm.stage.id); }}
                  onNameCommit={function (stageId, name) { updateStage(stageId, { name }); }}
                  startDrag={startDrag}
                  onBarClick={function (event) { openColorMenu(event, vm.stage.id); }}
                  onStageDragStart={function (event) { handleStageDragStart(event, vm.stage.id); }}
                  onStageDragOver={function (event) { handleStageDragOver(event, vm.stage.id); }}
                  onStageDrop={function (event) { handleStageDrop(event, vm.stage.id); }}
                  onStageDragEnd={handleStageDragEnd}
                  inputRef={function (element) {
                    if (element) inputRefs.current.set(vm.stage.id, element);
                    else inputRefs.current.delete(vm.stage.id);
                  }}
                  t={t}
                />
              );
            })}
          </div>
        </div>
      </div>

      {editable ? (
        <div className="flex justify-center border-t border-gray-200 px-3 py-3 dark:border-gray-700">
          <button type="button" onClick={addStage} className="inline-flex cursor-pointer items-center rounded-lg px-3 py-2 text-sm font-medium text-indigo-600 transition-colors hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-indigo-500/15">
            + {t("components.blockEditor.ganttBlock.addStage", "Новый этап")}
          </button>
        </div>
      ) : null}

      <ContextMenu
        isOpen={!!colorMenu}
        anchorPoint={colorMenu}
        onClose={function () { setColorMenu(null); }}
        className="!w-[272px] border-gray-200 bg-white text-gray-900 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
        style={{ width: 272 }}
        renderTopSlot={(
          <div className="border-b border-gray-100 px-2 py-1.5 dark:border-gray-700">
            <div className="mb-1.5 text-xs font-semibold text-gray-500 dark:text-gray-300">
              {t("components.blockEditor.ganttBlock.color", "Цвет этапа")}
            </div>
            <MeetingColorPicker
              value={colorMenu ? (stages.find(function (stage) { return String(stage.id) === String(colorMenu.stageId); }) || {}).color : null}
              onChange={changeStageColor}
              compact
            />
          </div>
        )}
      />
    </div>
  );
}
