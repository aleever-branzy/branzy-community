import React, { useCallback, useContext, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import rest from "../../http/axios";
import useSocket from "../../socket/useSocket";
import useSocketEvent from "../../socket/useSocketEvent";
import { ProjectContext } from "../ProjectContext";
import { PickerCell } from "../../Components/AnchoredPopover";
import { pillPalette } from "../Task/Label/pillPalette";
import { initials, useProjectMembers } from "../Board/shared/inlineEdit";
import { formatNumber } from "./customFieldTypes";

const EMPTY = <span className="task-cf-empty">—</span>;
const BOX = "task-cf-box";
const READONLY = "task-cf-box is-readonly";

function OptionPill({ option, name }) {
  const color = option ? option.color : "grey";
  const deleted = option ? option.deleted : true;
  return (
    <span
      className={"inline-flex max-w-full items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium " + pillPalette(color) + (deleted ? " opacity-60" : "")}
    >
      {option && option.emoji ? <span aria-hidden="true">{option.emoji}</span> : null}
      <span className="truncate">{name}</span>
    </span>
  );
}

function optionByName(field, name) {
  return (field.options || []).find((option) => option.name === name);
}

// Текст, число: сохраняем по blur/Enter, Escape — откат.
function TextLikeEditor({ field, value, disabled, onSave }) {
  const isNumber = field.type === "number";
  const [draft, setDraft] = useState(value == null ? "" : String(value));
  const [focused, setFocused] = useState(false);
  useEffect(() => { if (!focused) setDraft(value == null ? "" : String(value)); }, [value, focused]);

  const commit = () => {
    setFocused(false);
    const current = value == null ? "" : String(value);
    if (draft.trim() !== current) onSave(draft.trim() === "" ? null : draft.trim());
  };

  if (disabled) return <span className={READONLY}>{value == null || value === "" ? EMPTY : isNumber ? formatNumber(value, field) : value}</span>;
  return (
    <div className={BOX + " is-text"}>
      <input
        type={isNumber ? "number" : "text"}
        step="any"
        value={draft}
        placeholder="—"
        onFocus={() => setFocused(true)}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
          if (event.key === "Escape") { setDraft(value == null ? "" : String(value)); event.currentTarget.blur(); }
        }}
        className="task-cf-input"
      />
      {isNumber && field.unit ? <span className="shrink-0 task-cf-empty">{field.unit}</span> : null}
    </div>
  );
}

function DateEditor({ value, disabled, onSave }) {
  if (disabled) return <span className={READONLY}>{value || EMPTY}</span>;
  return (
    <input
      type="date"
      value={value || ""}
      onChange={(event) => onSave(event.target.value || null)}
      className={BOX}
    />
  );
}

function SelectEditor({ field, value, disabled, onSave }) {
  const { t } = useTranslation();
  const multi = field.type === "multiselect";
  const selected = multi ? (Array.isArray(value) ? value : []) : (value ? [value] : []);
  const active = (field.options || []).filter((option) => !option.deleted);

  const shown = selected.length
    ? selected.map((name) => <OptionPill key={name} option={optionByName(field, name)} name={name} />)
    : EMPTY;
  if (disabled) return <span className={READONLY}>{shown}</span>;

  return (
    <PickerCell width={240} className={BOX} button={shown}>
      {(close) => active.length === 0
        ? <div className="px-2 py-1.5 text-xs text-gray-500">{t("project.customFields.noOptions", "No options yet. Add them in project settings.")}</div>
        : <>
          {active.map((option) => {
            const on = selected.includes(option.name);
            return (
              <button
                key={option.name}
                type="button"
                onClick={() => {
                  if (multi) onSave(on ? selected.filter((n) => n !== option.name) : [...selected, option.name]);
                  else { close(); if (!on) onSave(option.name); }
                }}
                className="flex w-full cursor-pointer items-center justify-between gap-2 rounded px-2 py-1.5 text-left hover:bg-gray-100 dark:hover:bg-gray-800"
              >
                <OptionPill option={option} name={option.name} />
                {on ? <span className="text-indigo-600">✓</span> : null}
              </button>
            );
          })}
          {selected.length > 0 ? (
            <button
              type="button"
              onClick={() => { close(); onSave(multi ? [] : null); }}
              className="mt-1 w-full cursor-pointer rounded px-2 py-1.5 text-left text-xs text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
            >
              {t("project.customFields.clear", "Clear")}
            </button>
          ) : null}
        </>}
    </PickerCell>
  );
}

function PersonEditor({ value, disabled, projectId, onSave }) {
  const { t } = useTranslation();
  const { members, ensureMembers } = useProjectMembers(projectId);
  // Имя нужно и без открытия меню: грузим участников, когда в поле уже есть человек.
  useEffect(() => { if (value) ensureMembers(); }, [value, ensureMembers]);
  const person = (members || []).find((item) => Number(item.id) === Number(value));

  const shown = value
    ? <span className="flex items-center gap-2">
      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gray-200 text-[9px] font-semibold text-gray-600 dark:bg-gray-700 dark:text-gray-200">
        {person && person.userPic ? <img src={person.userPic} alt="" className="h-full w-full object-cover" /> : initials(person && person.userName)}
      </span>
      <span className="truncate text-sm">{person ? person.userName : "…"}</span>
    </span>
    : EMPTY;
  if (disabled) return <span className={READONLY}>{shown}</span>;

  return (
    <PickerCell width={240} className={BOX} button={shown} onOpen={ensureMembers}>
      {(close) => members === null
        ? <div className="px-2 py-1.5 text-xs text-gray-500">…</div>
        : <>
          {members.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => { close(); if (Number(item.id) !== Number(value)) onSave(item.id); }}
              className="flex w-full cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-gray-100 dark:hover:bg-gray-800"
            >
              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gray-200 text-[9px] font-semibold text-gray-600 dark:bg-gray-700 dark:text-gray-200">
                {item.userPic ? <img src={item.userPic} alt="" className="h-full w-full object-cover" /> : initials(item.userName)}
              </span>
              <span className="min-w-0 flex-1 truncate">{item.userName}</span>
              {Number(item.id) === Number(value) ? <span className="text-indigo-600">✓</span> : null}
            </button>
          ))}
          {value ? (
            <button
              type="button"
              onClick={() => { close(); onSave(null); }}
              className="mt-1 w-full cursor-pointer rounded px-2 py-1.5 text-left text-xs text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
            >
              {t("project.customFields.clear", "Clear")}
            </button>
          ) : null}
        </>}
    </PickerCell>
  );
}

function FieldValue({ field, value, disabled, projectId, onSave }) {
  switch (field.type) {
    case "number":
    case "text":
      return <TextLikeEditor field={field} value={value} disabled={disabled} onSave={onSave} />;
    case "date":
      return <DateEditor value={value} disabled={disabled} onSave={onSave} />;
    case "person":
      return <PersonEditor value={value} disabled={disabled} projectId={projectId} onSave={onSave} />;
    default:
      return <SelectEditor field={field} value={value} disabled={disabled} onSave={onSave} />;
  }
}

/**
 * Кастомные поля задачи — строки блока свойств карточки (между приоритетом и статусом).
 * Определения полей и значения приходят одним запросом; правки уходят по одному полю.
 */
export default function TaskCustomFields({ taskId, canEdit }) {
  const { projectId } = useContext(ProjectContext);
  const { socket } = useSocket();
  const [data, setData] = useState({ fields: [], values: {} });
  const taskRef = useRef(taskId);
  taskRef.current = taskId;

  const load = useCallback(() => {
    if (!projectId || !taskId) return;
    rest.get(`/task_custom_fields/${projectId}/${taskId}`)
      .then((response) => {
        if (taskRef.current !== taskId) return;
        const body = response.data || {};
        setData({ fields: body.fields || [], values: body.values || {} });
      })
      .catch(() => setData({ fields: [], values: {} }));
  }, [projectId, taskId]);

  useEffect(() => { setData({ fields: [], values: {} }); load(); }, [load]);

  useSocketEvent("custom_fields_changed", (payload) => {
    if (payload && Number(payload.projectId) === Number(projectId)) load();
  });
  useSocketEvent("update_task_custom_field", (payload) => {
    if (!payload || Number(payload.taskId) !== Number(taskId)) return;
    setData((prev) => ({ ...prev, values: { ...prev.values, [payload.fieldId]: payload.value } }));
  });

  const save = (field, value) => {
    const previous = data.values[field.id];
    setData((prev) => ({ ...prev, values: { ...prev.values, [field.id]: value } }));
    rest.post("/set_task_custom_field_value", {
      projectId, taskId, fieldId: field.id, value, clientSocketId: socket ? socket.id : null,
    }).then((response) => {
      const saved = response.data ? response.data.value : null;
      setData((prev) => ({ ...prev, values: { ...prev.values, [field.id]: saved } }));
    }).catch(() => {
      setData((prev) => ({ ...prev, values: { ...prev.values, [field.id]: previous } }));
    });
  };

  if (!data.fields.length) return null;
  return (
    <>
      {data.fields.map((field) => (
        <div className="task-field-row" key={field.id}>
          <span className="task-field-caption truncate" title={field.name}>{field.name}</span>
          <div className="task-field-value">
            <FieldValue field={field} value={data.values[field.id]} disabled={!canEdit} projectId={projectId} onSave={(value) => save(field, value)} />
          </div>
        </div>
      ))}
    </>
  );
}
