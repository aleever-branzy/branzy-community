import React, { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { MdAdd, MdArrowDownward, MdArrowUpward, MdClose } from "react-icons/md";
import rest from "../../../http/axios";
import Button from "../../../Components/Button";
import Checkbox from "../../../Components/Checkbox";
import { PickerCell } from "../../../Components/AnchoredPopover";
import useSocket from "../../../socket/useSocket";
import useSocketEvent from "../../../socket/useSocketEvent";
import { pillPalette } from "../../Task/Label/pillPalette";
import {
  CUSTOM_FIELD_TYPES,
  OPTION_COLORS,
  TypeIcon,
  isListType,
} from "../../CustomFields/customFieldTypes";
import { useSettings } from "../SettingsTabView";

const INPUT =
  "min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-indigo-400 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100";

const draftOf = (field) => ({
  name: field.name,
  multiple: field.type === "multiselect",
  decimals: field.decimals == null ? "" : String(field.decimals),
  unit: field.unit || "",
  options: (field.options || [])
    .filter((option) => !option.deleted)
    .map((option) => ({ name: option.name, color: option.color, emoji: option.emoji || "", previousName: option.name })),
});

const emptyDraft = () => ({ name: "", multiple: false, decimals: "", unit: "", options: [] });

function ColorDot({ color, className }) {
  return <span className={"inline-block h-4 w-4 rounded-full " + pillPalette(color) + " " + (className || "")} />;
}

function OptionRow({ option, onChange, onRemove, autoFocus }) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-2">
      <PickerCell
        width={188}
        title={t("project.customFields.color", "Color")}
        className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-200 hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-800"
        button={<ColorDot color={option.color} />}
      >
        {(close) => (
          <div className="grid grid-cols-6 gap-2 p-2">
            {OPTION_COLORS.map((color) => (
              <button
                key={color}
                type="button"
                aria-label={color}
                onClick={() => { close(); onChange({ ...option, color }); }}
                className={"cursor-pointer rounded-full " + (color === option.color ? "ring-2 ring-indigo-500 ring-offset-1" : "")}
              >
                <ColorDot color={color} className="h-5 w-5" />
              </button>
            ))}
          </div>
        )}
      </PickerCell>
      <input
        value={option.emoji}
        maxLength={8}
        placeholder="🙂"
        aria-label={t("project.customFields.emoji", "Emoji")}
        onChange={(event) => onChange({ ...option, emoji: event.target.value })}
        className={INPUT + " w-12 text-center"}
      />
      <input
        value={option.name}
        maxLength={100}
        autoFocus={autoFocus}
        placeholder={t("project.customFields.optionName", "Option name")}
        onChange={(event) => onChange({ ...option, name: event.target.value })}
        className={INPUT + " flex-1"}
      />
      <button
        type="button"
        onClick={onRemove}
        title={t("project.customFields.removeOption", "Remove option")}
        aria-label={t("project.customFields.removeOption", "Remove option")}
        className="shrink-0 cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
      >
        <MdClose className="h-4 w-4" />
      </button>
    </div>
  );
}

// Проверка черновика на клиенте: сервер всё равно перепроверяет.
function draftError(draft, type, t) {
  if (!draft.name.trim()) return t("project.customFields.errors.name", "Enter a field name");
  if (isListType(type)) {
    const seen = new Set();
    for (const option of draft.options) {
      const key = option.name.trim().toLowerCase();
      if (!key) return t("project.customFields.errors.optionName", "Fill in or remove empty options");
      if (seen.has(key)) return t("project.customFields.errors.duplicate", "Option names must be unique");
      seen.add(key);
    }
  }
  return "";
}

function payloadOf(draft, type) {
  const body = { name: draft.name.trim() };
  if (isListType(type)) {
    body.multiple = Boolean(draft.multiple);
    body.options = draft.options.map((option) => ({
      name: option.name.trim(), color: option.color, emoji: option.emoji.trim(),
      previousName: option.previousName || undefined,
    }));
  }
  if (type === "number") {
    body.decimals = draft.decimals === "" ? null : Number(draft.decimals);
    body.unit = draft.unit.trim();
  }
  return body;
}

// Редактор настроек поля: имя, варианты списка или формат числа.
function FieldEditorBody({ type, draft, setDraft }) {
  const { t } = useTranslation();
  const setOption = (index, option) =>
    setDraft({ ...draft, options: draft.options.map((item, i) => (i === index ? option : item)) });
  return (
    <div className="mt-3 space-y-3">
      <input
        value={draft.name}
        maxLength={200}
        placeholder={t("project.customFields.fieldName", "Field name")}
        onChange={(event) => setDraft({ ...draft, name: event.target.value })}
        className={INPUT + " w-full"}
      />
      {isListType(type) ? (
        <div className="space-y-2">
          <Checkbox
            checked={Boolean(draft.multiple)}
            onChange={(event) => setDraft({ ...draft, multiple: event.target.checked })}
            ariaLabel={t("project.customFields.multiple", "Allow selecting several values")}
            label={t("project.customFields.multiple", "Allow selecting several values")}
            className="py-1"
            inputClassName="h-5 w-5"
          />
          {draft.options.map((option, index) => (
            <OptionRow
              key={index}
              option={option}
              autoFocus={!option.previousName && !option.name && index === draft.options.length - 1}
              onChange={(next) => setOption(index, next)}
              onRemove={() => setDraft({ ...draft, options: draft.options.filter((_, i) => i !== index) })}
            />
          ))}
          <button
            type="button"
            onClick={() => setDraft({
              ...draft,
              options: [...draft.options, { name: "", color: OPTION_COLORS[(draft.options.length + 1) % OPTION_COLORS.length], emoji: "", previousName: "" }],
            })}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-sm text-indigo-600 hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-slate-800"
          >
            <MdAdd className="h-4 w-4" /> {t("project.customFields.addOption", "Add option")}
          </button>
        </div>
      ) : null}
      {type === "number" ? (
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-sm text-slate-500 dark:text-slate-400">{t("project.customFields.decimals", "Decimal places")}</label>
          <input
            type="number" min="0" max="8" value={draft.decimals} placeholder="auto"
            onChange={(event) => setDraft({ ...draft, decimals: event.target.value })}
            className={INPUT + " w-20"}
          />
          <label className="ml-2 text-sm text-slate-500 dark:text-slate-400">{t("project.customFields.unit", "Unit")}</label>
          <input
            value={draft.unit} maxLength={20} placeholder="$, kg, h"
            onChange={(event) => setDraft({ ...draft, unit: event.target.value })}
            className={INPUT + " w-24"}
          />
        </div>
      ) : null}
    </div>
  );
}

function FieldCard({ field, isFirst, isLast, onSaved, onMove, onDelete }) {
  const { t } = useTranslation();
  const { projectId, showSnackbar } = useSettings();
  const { socket } = useSocket();
  const [draft, setDraft] = useState(() => draftOf(field));
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Определение пришло с сервера (сокет, сохранение) — обновляем черновик.
  useEffect(() => { setDraft(draftOf(field)); }, [field]);
  useEffect(() => {
    if (!confirmDelete) return undefined;
    const timer = setTimeout(() => setConfirmDelete(false), 4000);
    return () => clearTimeout(timer);
  }, [confirmDelete]);

  const typeLabel = CUSTOM_FIELD_TYPES.find((item) => item.type === (isListType(field.type) ? "select" : field.type));
  const dirty = JSON.stringify(draft) !== JSON.stringify(draftOf(field));
  const error = dirty ? draftError(draft, field.type, t) : "";

  const save = () => {
    const problem = draftError(draft, field.type, t);
    if (problem) { showSnackbar(problem); return; }
    setSaving(true);
    rest.post("/custom_fields/update", {
      projectId, fieldId: field.id, clientSocketId: socket ? socket.id : null, ...payloadOf(draft, field.type),
    }).then((response) => onSaved(response.data.field))
      .catch((requestError) => {
        const message = requestError && requestError.response && requestError.response.data && requestError.response.data.message;
        showSnackbar(message || t("project.customFields.errors.save", "Could not save the field"));
      })
      .finally(() => setSaving(false));
  };

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white/70 p-4 dark:border-slate-700/60 dark:bg-slate-900/40">
      <div className="flex items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          <TypeIcon type={typeLabel.type} className="h-3.5 w-3.5" />
          {t(typeLabel.labelKey, typeLabel.fallback)}
        </span>
        <span className="ml-auto flex items-center gap-1">
          <button type="button" disabled={isFirst} onClick={() => onMove(-1)} aria-label={t("project.customFields.moveUp", "Move up")}
            className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:cursor-default disabled:opacity-30 dark:hover:bg-slate-800">
            <MdArrowUpward className="h-4 w-4" />
          </button>
          <button type="button" disabled={isLast} onClick={() => onMove(1)} aria-label={t("project.customFields.moveDown", "Move down")}
            className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:cursor-default disabled:opacity-30 dark:hover:bg-slate-800">
            <MdArrowDownward className="h-4 w-4" />
          </button>
        </span>
      </div>
      <FieldEditorBody type={field.type} draft={draft} setDraft={setDraft} />
      <div className="mt-4 flex items-center gap-2">
        <Button size="sm" disabled={!dirty || saving || Boolean(error)} onClick={save}>
          {t("project.customFields.save", "Save")}
        </Button>
        {dirty ? (
          <Button size="sm" variant="ghost" onClick={() => setDraft(draftOf(field))}>
            {t("project.customFields.cancel", "Cancel")}
          </Button>
        ) : null}
        {error ? <span className="text-xs text-rose-500">{error}</span> : null}
        <Button
          size="sm" variant="danger" className="ml-auto"
          onClick={() => { if (confirmDelete) onDelete(); else setConfirmDelete(true); }}
        >
          {confirmDelete ? t("project.customFields.confirmDelete", "Delete? Click again") : t("project.customFields.delete", "Delete")}
        </Button>
      </div>
    </div>
  );
}

function NewFieldCard({ onCreated }) {
  const { t } = useTranslation();
  const { projectId, showSnackbar } = useSettings();
  const { socket } = useSocket();
  const [open, setOpen] = useState(false);
  const [type, setType] = useState("select");
  const [draft, setDraft] = useState(emptyDraft);
  const [saving, setSaving] = useState(false);

  const reset = () => { setOpen(false); setType("select"); setDraft(emptyDraft()); };
  const create = () => {
    const problem = draftError(draft, type, t);
    if (problem) { showSnackbar(problem); return; }
    setSaving(true);
    rest.post("/custom_fields/create", {
      projectId, type, clientSocketId: socket ? socket.id : null, ...payloadOf(draft, type),
    }).then((response) => { onCreated(response.data.field); reset(); })
      .catch((requestError) => {
        const message = requestError && requestError.response && requestError.response.data && requestError.response.data.message;
        showSnackbar(message || t("project.customFields.errors.save", "Could not save the field"));
      })
      .finally(() => setSaving(false));
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 px-4 py-4 text-sm font-medium text-slate-600 transition-colors hover:border-indigo-300 hover:bg-indigo-50/60 hover:text-indigo-700 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800"
      >
        <MdAdd className="h-5 w-5" /> {t("project.customFields.newField", "New field")}
      </button>
    );
  }
  return (
    <div className="rounded-2xl border border-indigo-200 bg-white/80 p-4 dark:border-indigo-500/40 dark:bg-slate-900/50">
      <div className="mb-3 text-sm font-semibold text-slate-800 dark:text-slate-100">{t("project.customFields.newField", "New field")}</div>
      <div className="flex flex-wrap gap-2">
        {CUSTOM_FIELD_TYPES.filter((item) => item.type !== "multiselect").map((item) => (
          <button
            key={item.type}
            type="button"
            onClick={() => setType(item.type)}
            aria-pressed={type === item.type}
            className={"inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors " +
              (type === item.type
                ? "border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-500/60 dark:bg-slate-800 dark:text-indigo-300"
                : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800")}
          >
            <TypeIcon type={item.type} className="h-4 w-4" />
            {t(item.labelKey, item.fallback)}
          </button>
        ))}
      </div>
      <FieldEditorBody type={type} draft={draft} setDraft={setDraft} />
      <div className="mt-4 flex items-center gap-2">
        <Button size="sm" disabled={saving} onClick={create}>{t("project.customFields.create", "Create field")}</Button>
        <Button size="sm" variant="ghost" onClick={reset}>{t("project.customFields.cancel", "Cancel")}</Button>
      </div>
    </div>
  );
}

export default function CustomFieldsSettings() {
  const { t } = useTranslation();
  const { projectId, showSnackbar } = useSettings();
  const { socket } = useSocket();
  const [fields, setFields] = useState(null);

  const load = useCallback(() => {
    rest.get("/custom_fields/" + projectId)
      .then((response) => setFields((response.data && response.data.fields) || []))
      .catch(() => setFields((prev) => prev || []));
  }, [projectId]);

  useEffect(() => { load(); }, [load]);
  useSocketEvent("custom_fields_changed", (payload) => {
    if (payload && Number(payload.projectId) === Number(projectId)) load();
  });

  const replace = (field) => setFields((prev) => prev.map((item) => (item.id === field.id ? field : item)));

  const move = (index, delta) => {
    const next = fields.slice();
    const [item] = next.splice(index, 1);
    next.splice(index + delta, 0, item);
    setFields(next);
    rest.post("/custom_fields/reorder", {
      projectId, fieldIds: next.map((f) => f.id), clientSocketId: socket ? socket.id : null,
    }).catch(load);
  };

  const remove = (field) => {
    rest.post("/custom_fields/delete", { projectId, fieldId: field.id, clientSocketId: socket ? socket.id : null })
      .then(() => setFields((prev) => prev.filter((item) => item.id !== field.id)))
      .catch(() => showSnackbar(t("project.customFields.errors.delete", "Could not delete the field")));
  };

  return (
    <section className="p-4">
      <h1 className="mb-1 text-2xl font-bold text-gray-900 transition-colors duration-300 dark:text-gray-300">
        {t("project.customFields.title", "Custom Fields")}
      </h1>
      <p className="mb-5 text-sm text-slate-500 dark:text-slate-400">
        {t("project.customFields.description", "Extra fields for the tasks of this project. They appear in the task card between priority and status.")}
      </p>
      {fields === null ? null : (
        <div className="space-y-3">
          {fields.map((field, index) => (
            <FieldCard
              key={field.id}
              field={field}
              isFirst={index === 0}
              isLast={index === fields.length - 1}
              onSaved={replace}
              onMove={(delta) => move(index, delta)}
              onDelete={() => remove(field)}
            />
          ))}
          <NewFieldCard onCreated={(field) => setFields((prev) => [...prev, field])} />
        </div>
      )}
    </section>
  );
}
