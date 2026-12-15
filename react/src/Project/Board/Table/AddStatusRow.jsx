import React, { useState } from "react";
import { PlusIcon } from "@heroicons/react/24/outline";

// «Добавить статус» под группами таблицы: по клику превращается в поле, Enter — создать, Esc — отменить.
export default function AddStatusRow({ ru, onAdd }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const label = ru ? "Добавить статус" : "Add status";

  function close() { setOpen(false); setName(""); }
  async function submit(event) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || saving) return;
    setSaving(true);
    // При ошибке onAdd возвращает false: поле остаётся открытым, чтобы не потерять название.
    const added = await onAdd(trimmed);
    setSaving(false);
    if (added) close();
  }

  // Сплошной фон перекрывает линейки пустых строк, нарисованные на обёртке таблицы.
  // Выглядит как строка «New task» и прокручивается вместе с таблицей; левый край — как у заголовков групп.
  return <div className="flex h-12 items-center border-b border-gray-200 bg-white pl-[17px] dark:border-gray-800 dark:bg-gray-950">
    {open ? <form onSubmit={submit}>
      <input
        autoFocus
        type="text"
        maxLength={200}
        value={name}
        readOnly={saving}
        placeholder={ru ? "Название статуса" : "Status name"}
        aria-label={label}
        onChange={event => setName(event.target.value)}
        onKeyDown={event => { if (event.key === "Escape") close(); }}
        onBlur={() => { if (!name.trim()) close(); }}
        className="w-72 rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-base text-gray-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/30 sm:text-sm dark:border-gray-600 dark:bg-gray-950 dark:text-gray-200"
      />
    </form> : <button type="button" onClick={() => setOpen(true)} className="flex cursor-pointer items-center gap-2 text-[13px] text-gray-400 transition-colors hover:text-gray-700 dark:hover:text-gray-200">
      <span className="flex w-2.5 justify-center"><PlusIcon className="h-4 w-4 shrink-0" aria-hidden="true" /></span>{label}
    </button>}
  </div>;
}
