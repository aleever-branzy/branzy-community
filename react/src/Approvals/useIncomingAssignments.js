import { useCallback, useEffect, useRef, useState } from "react";

import rest from "../http/axios";
import useSocketEvent from "../socket/useSocketEvent";

/** Поручения, отправленные мне и ещё не принятые. */
export default function useIncomingAssignments() {
  const [items, setItems] = useState([]);
  const requestRef = useRef(0);

  const reload = useCallback(function () {
    const requestId = ++requestRef.current;
    rest.get("/assignments")
      .then(function (response) {
        if (requestId === requestRef.current) setItems(response.data?.items || []);
      })
      // Сбой обновления не должен прятать уже показанный список.
      .catch(function () {});
  }, []);

  useEffect(function () {
    reload();
    window.addEventListener("focus", reload);
    return function () { window.removeEventListener("focus", reload); };
  }, [reload]);

  useSocketEvent("approval_changed", reload);

  return { items, reload };
}
