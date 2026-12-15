import React, { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { MdAdd, MdClose, MdEdit, MdCheck } from "react-icons/md";
import rest from "../../../http/axios";
import { ProjectContext } from "../../ProjectContext";
import useSocket from "../../../socket/useSocket";
import { pillPalette } from "./pillPalette";

const COLORS = [
  "dark-grey", "red", "blue", "green", "orange", "violet", "grey",
  "dark-red", "dark-blue", "dark-green", "dark-orange", "dark-violet",
  "electric-grey", "electric-red", "electric-blue", "electric-green", "electric-orange", "electric-violet",
];

function Pill({ label, onRemove, removeTitle }) {
  return (
    <span className={["inline-flex max-w-full items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium", pillPalette(label.color)].join(" ")}>
      <span className="truncate">{label.name}</span>
      {onRemove ? (
        <button type="button" title={removeTitle} aria-label={removeTitle}
          onMouseDown={(event) => event.preventDefault()} onClick={onRemove}
          className="inline-flex h-4 w-4 shrink-0 cursor-pointer items-center justify-center rounded-full opacity-70 hover:opacity-100">
          <MdClose className="h-3.5 w-3.5" />
        </button>
      ) : null}
    </span>
  );
}

/**
 * Теги задачи как поле ввода: клик — ввод, найденные теги списком,
 * «создать» для нового, карандаш у тега — смена цвета. Без модальных окон.
 */
export default function LabelField({ taskId, columnId, activeLabels: rawActive, updateTaskLabels }) {
  const { t } = useTranslation();
  const { projectId } = useContext(ProjectContext);
  const { socket } = useSocket();
  const activeLabels = Array.isArray(rawActive) ? rawActive : [];

  const [editing, setEditing] = useState(false);
  const [query, setQuery] = useState("");
  const [labels, setLabels] = useState([]);
  const [colorForId, setColorForId] = useState(null);
  const [colorMode, setColorMode] = useState("edit"); // "create" — только цвета, "edit" — имя и цвета
  const [draftName, setDraftName] = useState("");
  const [rect, setRect] = useState(null);
  const boxRef = useRef(null);
  const menuRef = useRef(null);
  const inputRef = useRef(null);

  const activeIds = useMemo(() => new Set(activeLabels.map((item) => item.id)), [activeLabels]);
  const trimmed = query.trim();
  const lower = trimmed.toLowerCase();
  const available = labels.filter((item) => item.visible !== false && !activeIds.has(item.id)
    && (!lower || item.name.toLowerCase().includes(lower)));
  const exact = labels.some((item) => item.name.toLowerCase() === lower);
  const canCreate = Boolean(trimmed) && !exact;

  function start() {
    if (editing) return;
    setEditing(true);
    rest.get(`/get_labels_list/${projectId}`).then((response) => {
      setLabels(Array.isArray(response.data?.labels) ? response.data.labels : []);
    }).catch(() => {});
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  function stop() {
    setEditing(false);
    setQuery("");
    setColorForId(null);
  }

  function openColors(item, mode) {
    setColorForId(item.id);
    setColorMode(mode);
    setDraftName(item.name);
  }

  function closeColors() {
    if (colorMode === "edit") commitName();
    setColorForId(null);
  }

  function commitName() {
    const item = labels.find((l) => l.id === colorForId);
    const name = draftName.trim();
    if (!item || !name || name === item.name) return;
    setLabels((prev) => prev.map((l) => (l.id === item.id ? { ...l, name } : l)));
    rest.post("/update_label", { projectId, labelId: item.id, labelName: name, labelColor: item.color, visible: item.visible !== false })
      .catch(() => {});
    if (activeIds.has(item.id)) apply(activeLabels.map((l) => (l.id === item.id ? { ...l, name } : l)), false);
  }

  useLayoutEffect(() => {
    if (!editing) return undefined;
    const update = () => { if (boxRef.current) setRect(boxRef.current.getBoundingClientRect()); };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [editing, activeLabels.length, query]);

  useEffect(() => {
    if (!editing) return undefined;
    const onDown = (event) => {
      if (boxRef.current?.contains(event.target) || menuRef.current?.contains(event.target)) return;
      stop();
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [editing]);

  function apply(next, persist = true) {
    const request = persist
      ? rest.post("/update_task_labels", {
        projectId, taskId, labelIds: next.map((item) => item.id), clientSocketId: socket?.id || null,
      }).catch(() => {})
      : Promise.resolve();
    updateTaskLabels({ projectId, columnId, taskId, labels: next });
    return request;
  }

  function reloadLabels() {
    rest.get(`/get_labels_list/${projectId}`).then((response) => {
      setLabels(Array.isArray(response.data?.labels) ? response.data.labels : []);
    }).catch(() => {});
  }

  const brief = (item) => ({ id: item.id, name: item.name, color: item.color });

  function select(item) {
    apply([...activeLabels, brief(item)]);
    setQuery("");
    inputRef.current?.focus();
  }

  function remove(id) {
    // Сервер удаляет тег, которого больше нет ни в одной задаче, — обновляем список.
    apply(activeLabels.filter((item) => item.id !== id)).then(reloadLabels);
  }

  async function create() {
    if (!canCreate) return;
    const color = "dark-grey";
    try {
      const response = await rest.post("/add_label", { projectId, labelName: trimmed, labelColor: color });
      const created = { id: response.data.id, name: trimmed, color, visible: true };
      setLabels((prev) => [...prev, created]);
      apply([...activeLabels, brief(created)]);
      setQuery("");
      openColors(created, "create");
    } catch (error) { /* ошибка показывается общим перехватчиком */ }
  }

  function recolor(item, color) {
    setLabels((prev) => prev.map((l) => (l.id === item.id ? { ...l, color } : l)));
    rest.post("/update_label", { projectId, labelId: item.id, labelName: item.name, labelColor: color, visible: item.visible !== false })
      .catch(() => {});
    if (activeIds.has(item.id)) {
      apply(activeLabels.map((l) => (l.id === item.id ? { ...l, color } : l)), false);
    }
  }

  function onKeyDown(event) {
    if (event.key === "Escape") { stop(); return; }
    if (event.key === "Enter") {
      event.preventDefault();
      if (available.length > 0 && !exact) select(available[0]);
      else if (canCreate) create();
      else if (available.length > 0) select(available[0]);
    } else if (event.key === "Backspace" && !query && activeLabels.length > 0) {
      remove(activeLabels[activeLabels.length - 1].id);
    }
  }

  // Тег, чьи цвета сейчас редактируются (назначенный или из списка).
  const colorLabel = colorForId == null ? null
    : labels.find((item) => item.id === colorForId) || activeLabels.find((item) => item.id === colorForId) || null;
  const rows = available;

  const removeTitle = t("project.task.labels.remove", "Remove");

  const menu = editing && rect ? createPortal(
    <div ref={menuRef} style={{ position: "fixed", top: rect.bottom + 4, left: rect.left, width: Math.max(rect.width, 280), zIndex: 1000 }}
      className="max-h-80 overflow-y-auto rounded-xl border border-gray-200 bg-white p-1.5 shadow-xl dark:border-gray-700 dark:bg-gray-900">
      {colorLabel ? (
        <div className="px-1.5 py-1">
          {colorMode === "edit" ? (
            <input value={draftName} onChange={(event) => setDraftName(event.target.value)}
              onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); closeColors(); } if (event.key === "Escape") { event.stopPropagation(); setColorForId(null); } }}
              autoFocus aria-label={t("project.task.labels.nameLabel", "Label name")}
              className="mb-2 w-full rounded-lg border border-gray-300 bg-transparent px-2 py-1.5 text-sm text-gray-900 outline-none focus:border-indigo-500 dark:border-gray-600 dark:text-slate-200" />
          ) : null}
          <div className="grid grid-cols-9 gap-1.5">
            {COLORS.map((color) => (
              <button key={color} type="button" onMouseDown={(event) => event.preventDefault()}
                onClick={() => recolor(colorLabel, color)} title={color} aria-label={color}
                className={["relative inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md", pillPalette(color)].join(" ")}>
                {colorLabel.color === color ? <MdCheck className="h-4 w-4" /> : null}
              </button>
            ))}
          </div>
          <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={closeColors}
            className="mt-2 w-full cursor-pointer rounded-lg px-2 py-1.5 text-left text-sm text-indigo-600 hover:bg-gray-100 dark:text-indigo-300 dark:hover:bg-slate-800">
            {t("project.task.labels.done", "Done")}
          </button>
        </div>
      ) : (
        <>
          {rows.map((item) => (
            <div key={item.id} className="group flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 hover:bg-gray-100 dark:hover:bg-slate-800">
              <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => select(item)}
                className="min-w-0 flex-1 cursor-pointer text-left">
                <Pill label={item} />
              </button>
              <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => openColors(item, "edit")}
                title={t("project.task.labels.edit", "Edit label")} aria-label={t("project.task.labels.edit", "Edit label")}
                className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-slate-500 opacity-0 transition-opacity hover:bg-gray-200 group-hover:opacity-100 dark:text-slate-300 dark:hover:bg-slate-700">
                <MdEdit className="h-4 w-4" />
              </button>
            </div>
          ))}
          {canCreate ? (
            <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={create}
              className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-left text-sm text-indigo-600 hover:bg-gray-100 dark:text-indigo-300 dark:hover:bg-slate-800">
              <MdAdd className="h-4 w-4 shrink-0" />
              <span className="truncate">{t("project.task.labels.createFor", "Create label for “{{name}}”", { name: trimmed })}</span>
            </button>
          ) : null}
          {rows.length === 0 && !canCreate ? (
            <p className="px-2 py-2 text-sm text-slate-500 dark:text-slate-400">{t("project.task.labels.noMatches", "No labels. Type a name to create one.")}</p>
          ) : null}
        </>
      )}
    </div>,
    document.body,
  ) : null;

  const showAddButton = !editing && activeLabels.length === 0;

  return (
    <div className="task-field-row">
      <span className="task-field-caption">{t("project.task.labels.fieldCaption", "Labels")}</span>
      <div className="task-field-value">
      {showAddButton ? (
        <button type="button" onClick={start} className="task-add-date task-labels-add">
          <span className="task-add-date-icon"><MdAdd /></span>
          <span>{t("project.task.labels.addLabel", "Add label")}</span>
        </button>
      ) : (
        <div ref={boxRef} onClick={start} className={`task-labels-box${editing ? " is-editing" : ""}`}>
          {activeLabels.map((item) => <Pill key={item.id} label={item} onRemove={editing ? () => remove(item.id) : null} removeTitle={removeTitle} />)}
          {editing ? (
            <input ref={inputRef} value={query} onChange={(event) => { setQuery(event.target.value); setColorForId(null); }} onKeyDown={onKeyDown}
              placeholder={activeLabels.length === 0 ? t("project.task.labels.addLabel", "Add label") : ""}
              className="task-labels-input" />
          ) : null}
        </div>
      )}
      </div>
      {menu}
    </div>
  );
}
