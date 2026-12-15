import React from "react";

/**
 * RadioItem — строка выбора в группе radio.
 *
 * Props:
 *   name        string           — имя radio-группы
 *   value       string | number  — значение опции
 *   id          string | number  — id для <input>
 *   checked     bool             — выбрана ли опция
 *   onChange    (e) => void      — обработчик change
 *   title       string           — обязательный текст
 *   description string?          — дополнительное описание под title
 *   label       ReactNode?       — бейдж / пилюля справа
 *   actions     ReactNode?       — кнопки действий справа (между label и краем)
 */
export default function RadioItem({
  name,
  value,
  id,
  checked,
  onChange,
  title,
  description,
  label,
  actions,
}) {
  return (
    <label
      className={[
        "flex cursor-pointer items-center justify-between rounded-2xl border px-4 py-3 text-sm transition-colors duration-200 shadow-sm shadow-slate-100/70 dark:shadow-slate-950/60",
        checked
          ? "border-indigo-300 bg-indigo-50 dark:border-indigo-500/70 dark:bg-indigo-900/40"
          : "border-gray-200 hover:bg-slate-50 dark:border-gray-700 dark:hover:bg-slate-800",
      ].join(" ")}
    >
      <div className="flex flex-col gap-0.5 min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <input
            type="radio"
            id={id}
            name={name}
            value={value}
            className="peer hidden"
            checked={checked}
            onChange={onChange}
          />
          <span className="text-sm text-gray-900 dark:text-slate-300 transition-colors duration-200 truncate">
            {title}
          </span>
        </div>
        {description && (
          <span className="text-xs text-slate-500 dark:text-slate-400 transition-colors duration-200">
            {description}
          </span>
        )}
      </div>

      {(label || actions) && (
        <div className="flex items-center gap-2 shrink-0 ml-3">
          {actions}
          {label}
        </div>
      )}
    </label>
  );
}
