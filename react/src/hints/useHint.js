import { useState, useCallback } from "react";

/**
 * Хук для управления одной подсказкой.
 * @param {string} id — hint id из HINTS.*
 * @param {boolean} defaultVisible — показывать по умолчанию
 */
export function useHint(id, defaultVisible = true) {
  const stored = localStorage.getItem(id);
  const initialVisible = stored === null ? defaultVisible : stored !== "closed";

  const [visible, setVisible] = useState(initialVisible);

  const close = useCallback(() => {
    localStorage.setItem(id, "closed");
    setVisible(false);
  }, [id]);

  const reset = useCallback(() => {
    localStorage.removeItem(id);
    setVisible(true);
  }, [id]);

  return { visible, close, reset };
}
