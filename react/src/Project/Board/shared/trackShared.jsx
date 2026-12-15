import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowDownIcon, ArrowUpIcon, FunnelIcon, MagnifyingGlassIcon, XMarkIcon } from "@heroicons/react/24/outline";

// Ширина колонки с изменением мышью; значение запоминается в localStorage.
export function useResizableWidth(storageKey, defaultWidth, min, max) {
  const [width, setWidth] = useState(function () {
    try {
      const saved = Number(window.localStorage.getItem(storageKey));
      if (saved >= min && saved <= max) return saved;
    } catch (e) {}
    return defaultWidth;
  });
  const ref = useRef(width);
  const onPointerDown = useCallback(function (event) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const startWidth = ref.current;
    function move(e) {
      const next = Math.min(max, Math.max(min, startWidth + e.clientX - startX));
      ref.current = next;
      setWidth(next);
    }
    function up() {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      document.body.style.userSelect = "";
      try { window.localStorage.setItem(storageKey, String(ref.current)); } catch (e) {}
    }
    document.body.style.userSelect = "none";
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }, [storageKey, min, max]);
  return [width, onPointerDown];
}

// Ручка изменения ширины у правого края ячейки шапки (ячейка должна быть relative).
export function ResizeHandle({ onPointerDown, label }) {
  return (
    <span
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      onPointerDown={onPointerDown}
      className="group/handle absolute inset-y-0 -right-1 z-10 flex w-2 cursor-col-resize justify-center outline-none"
      style={{ touchAction: "none" }}
    >
      <span className="h-full w-0.5 bg-transparent transition-colors group-hover/handle:bg-gray-400 dark:group-hover/handle:bg-gray-500" />
    </span>
  );
}

// Подпись колонки, по клику сортирует: возрастание → убывание → исходный порядок.
export function SortLabel({ label, sortKey, sort, onSort }) {
  const active = sort && sort.key === sortKey;
  const Icon = active && sort.dir === "desc" ? ArrowDownIcon : ArrowUpIcon;
  return (
    <button
      type="button"
      onClick={function (e) { e.stopPropagation(); onSort(sortKey); }}
      aria-sort={active ? (sort.dir === "desc" ? "descending" : "ascending") : "none"}
      className={"group/sort -mx-1 flex min-w-0 cursor-pointer items-center gap-1 rounded px-1 text-left uppercase tracking-[inherit] transition-colors hover:text-gray-900 dark:hover:text-gray-100 " + (active ? "text-gray-900 dark:text-gray-100" : "")}
    >
      <span className="truncate">{label}</span>
      <Icon className={"h-3 w-3 shrink-0 transition-opacity " + (active ? "opacity-100" : "opacity-0 group-hover/sort:opacity-40")} aria-hidden="true" />
    </button>
  );
}

// Кнопка-иконка в шапке колонки и всплывающая панель под ней.
function FilterPopover({ title, Icon, active, width = 240, children }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const buttonRef = useRef(null);
  const popRef = useRef(null);

  useLayoutEffect(function () {
    if (!open || !buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    setPos({ top: rect.bottom + 4, left: Math.max(8, Math.min(window.innerWidth - width - 8, rect.right - width)) });
  }, [open, width]);

  useEffect(function () {
    if (!open) return;
    function onDown(e) {
      if (popRef.current && popRef.current.contains(e.target)) return;
      if (buttonRef.current && buttonRef.current.contains(e.target)) return;
      setOpen(false);
    }
    function onKey(e) { if (e.key === "Escape") setOpen(false); }
    function onScroll(e) { if (!popRef.current || !popRef.current.contains(e.target)) setOpen(false); }
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    return function () {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open]);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={function (e) { e.stopPropagation(); setOpen(function (v) { return !v; }); }}
        title={title}
        aria-label={title}
        aria-haspopup="dialog"
        aria-expanded={open ? "true" : "false"}
        className={"relative ml-1 shrink-0 cursor-pointer rounded-md p-1 transition hover:bg-slate-900/5 dark:hover:bg-white/10 " + (active ? "text-indigo-500 dark:text-indigo-400" : "text-slate-400 hover:text-slate-700 dark:hover:text-white")}
      >
        <Icon className="h-4 w-4" aria-hidden="true" />
        {active && <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-indigo-500 dark:bg-indigo-400" />}
      </button>
      {open && createPortal(
        <div
          ref={popRef}
          role="dialog"
          aria-label={title}
          className="fixed z-[10000] rounded-xl border border-gray-200 bg-white p-2 text-sm normal-case tracking-normal shadow-lg dark:border-gray-700 dark:bg-gray-900"
          style={{ top: pos.top, left: pos.left, width: width }}
        >
          {children(function () { setOpen(false); })}
        </div>,
        document.body,
      )}
    </>
  );
}

const INPUT_CLASS = "w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-sm font-normal text-gray-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/30 dark:border-gray-600 dark:bg-gray-950 dark:text-gray-200";

// Фильтр по тексту (например, по названию задачи): поле ввода в панели под иконкой.
export function TextFilter({ value, onChange, ru }) {
  const title = ru ? "Поиск по названию" : "Search by name";
  return (
    <FilterPopover title={title} Icon={MagnifyingGlassIcon} active={Boolean(value && value.trim())}>
      {function (close) {
        return (
          <div className="flex items-center gap-2">
            <input
              autoFocus
              type="text"
              value={value}
              placeholder={ru ? "Название задачи" : "Task name"}
              onChange={function (e) { onChange(e.target.value); }}
              onKeyDown={function (e) { if (e.key === "Enter") close(); }}
              className={INPUT_CLASS}
            />
            {value ? (
              <button type="button" onClick={function () { onChange(""); }} title={ru ? "Очистить" : "Clear"} aria-label={ru ? "Очистить" : "Clear"} className="shrink-0 cursor-pointer rounded-md p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-white/10 dark:hover:text-white">
                <XMarkIcon className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        );
      }}
    </FilterPopover>
  );
}

function CheckRow({ checked, onChange, children }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 font-normal text-gray-800 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-white/5">
      <input type="checkbox" checked={checked} onChange={onChange} className="h-4 w-4 shrink-0 cursor-pointer rounded border-gray-300 accent-indigo-600" />
      {children}
    </label>
  );
}

// Список-мультивыбор: selected — массив id или null (без фильтра).
function useMultiToggle(options, selected, onChange, defaultIds) {
  const active = Array.isArray(selected) && selected.length > 0;
  // Без фильтра отмечены defaultIds (по умолчанию — все пункты).
  const base = defaultIds || options.map(function (o) { return o.id; });
  function toggle(id) {
    const current = active ? selected : base;
    const next = current.indexOf(id) >= 0 ? current.filter(function (x) { return x !== id; }) : current.concat([id]);
    // Пустой выбор или набор, совпадающий с умолчанием = без фильтра.
    const same = next.length === base.length && base.every(function (x) { return next.indexOf(x) >= 0; });
    onChange(next.length === 0 || same ? null : next);
  }
  return { active: active, toggle: toggle, base: base };
}

// Фильтр по статусам в шапке колонки. selected — массив id или null (все статусы).
export function StatusFilter({ options, selected, onChange, ru, defaultHidesClosed }) {
  // Закрытые статусы («Готово», «Отменено») без фильтра скрыты: включаются только вручную.
  const defaultIds = defaultHidesClosed ? options.filter(function (o) { return !o.closed; }).map(function (o) { return o.id; }) : null;
  const { active, toggle, base } = useMultiToggle(options, selected, onChange, defaultIds);
  return (
    <FilterPopover title={ru ? "Фильтр по статусу" : "Filter by status"} Icon={FunnelIcon} active={active}>
      {function (close) {
        return (
          <>
            <div className="max-h-72 overflow-y-auto">
              {options.map(function (option) {
                return (
                  <CheckRow key={option.id} checked={active ? selected.indexOf(option.id) >= 0 : base.indexOf(option.id) >= 0} onChange={function () { toggle(option.id); }}>
                    <span className="min-w-0 flex-1 truncate">{option.name}</span>
                  </CheckRow>
                );
              })}
            </div>
            {active && (
              <button type="button" onClick={function () { onChange(null); close(); }} className="mt-1 w-full cursor-pointer rounded-lg px-2 py-1.5 text-left text-xs font-medium text-gray-500 hover:bg-gray-100 dark:text-slate-400 dark:hover:bg-white/5">
                {defaultHidesClosed ? (ru ? "Только открытые статусы" : "Open statuses only") : (ru ? "Показать все статусы" : "Show all statuses")}
              </button>
            )}
          </>
        );
      }}
    </FilterPopover>
  );
}

function initialsOf(name) {
  return String(name || "").trim().split(/\s+/).filter(Boolean).slice(0, 2).map(function (part) { return part[0].toUpperCase(); }).join("");
}

// Фильтр по участникам: options — [{id, name, pic}], id 0 — «без участников».
export function PeopleFilter({ options, selected, onChange, ru }) {
  const [query, setQuery] = useState("");
  const { active, toggle } = useMultiToggle(options, selected, onChange);
  return (
    <FilterPopover title={ru ? "Фильтр по участникам" : "Filter by people"} Icon={FunnelIcon} active={active} width={260}>
      {function (close) {
        const q = query.trim().toLowerCase();
        const visible = q ? options.filter(function (o) { return String(o.name || "").toLowerCase().indexOf(q) >= 0; }) : options;
        return (
          <>
            <input type="text" value={query} onChange={function (e) { setQuery(e.target.value); }} placeholder={ru ? "Поиск по имени" : "Search by name"} className={INPUT_CLASS + " mb-1"} />
            <div className="max-h-72 overflow-y-auto">
              {visible.map(function (option) {
                return (
                  <CheckRow key={option.id} checked={active ? selected.indexOf(option.id) >= 0 : true} onChange={function () { toggle(option.id); }}>
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gray-200 text-[10px] font-semibold text-gray-600 dark:bg-gray-700 dark:text-gray-200">
                      {option.pic ? <img src={option.pic} alt="" className="h-full w-full object-cover" /> : (option.id === 0 ? "—" : initialsOf(option.name))}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{option.name}</span>
                  </CheckRow>
                );
              })}
              {visible.length === 0 && <div className="px-2 py-2 text-xs text-gray-500">{ru ? "Никого не найдено" : "No one found"}</div>}
            </div>
            {active && (
              <button type="button" onClick={function () { onChange(null); close(); }} className="mt-1 w-full cursor-pointer rounded-lg px-2 py-1.5 text-left text-xs font-medium text-gray-500 hover:bg-gray-100 dark:text-slate-400 dark:hover:bg-white/5">
                {ru ? "Показать всех" : "Show everyone"}
              </button>
            )}
          </>
        );
      }}
    </FilterPopover>
  );
}

// Иерархия задач: parentId — главная задача. Порядок списка сохраняется; если родитель не попал
// в выдачу (отфильтрован), задача показывается как корневая.
export function buildTaskTree(tasks) {
  const ids = new Set(tasks.map(task => task.id));
  const children = new Map();
  const roots = [];
  tasks.forEach(task => {
    if (task.parentId != null && task.parentId !== task.id && ids.has(task.parentId)) {
      if (!children.has(task.parentId)) children.set(task.parentId, []);
      children.get(task.parentId).push(task);
    } else roots.push(task);
  });
  return { roots, children };
}

// Корень и все его потомки плоским списком: [{ task, depth }].
export function expandTaskTree(root, children) {
  const out = [];
  const seen = new Set();
  (function walk(task, depth) {
    if (seen.has(task.id)) return;
    seen.add(task.id);
    out.push({ task, depth });
    (children.get(task.id) || []).forEach(child => walk(child, depth + 1));
  })(root, 0);
  return out;
}
