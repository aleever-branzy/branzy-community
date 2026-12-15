import { useEffect, useState } from "react";

export const CARD = "rounded-2xl border border-slate-200/80 bg-white/70 p-4 dark:border-slate-700/60 dark:bg-slate-900/40";

/**
 * Черновик поверх сохранённого значения. Обновляется, когда сервер прислал другое
 * значение или черновик сбросили.
 */
export function useCardDraft(saved, compare = function (value) { return value; }) {
  const signature = JSON.stringify(compare(saved));
  const [draft, setDraft] = useState(saved);
  const [version, setVersion] = useState(0);
  useEffect(function () { setDraft(saved); }, [signature, version]); // eslint-disable-line react-hooks/exhaustive-deps
  return {
    draft,
    setDraft,
    dirty: JSON.stringify(compare(draft)) !== signature,
    reset: function () { setVersion(function (value) { return value + 1; }); },
  };
}
