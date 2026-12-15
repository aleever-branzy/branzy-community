import { useCallback, useEffect, useMemo, useState } from "react";
import rest from "../../../http/axios";
import useSocketEvent from "../../../socket/useSocketEvent";

/**
 * Активная вкладка-документ задачи. Главное «Описание» живёт в состоянии задачи
 * (descriptionContent), содержимое остальных документов подгружается сюда и
 * обновляется чужими правками по сокету.
 */
export default function useTaskDocument(taskId, documents) {
  const [selectedId, setSelectedId] = useState(null); // null — главное описание
  const [state, setState] = useState({
    loadedId: null,
    content: "",
    contentJson: null,
    failed: false,
  });

  const activeDoc = useMemo(
    function () {
      if (selectedId == null) return null;
      return (
        (documents || []).find(function (doc) {
          return doc.id === selectedId && !doc.isMain;
        }) || null
      );
    },
    [documents, selectedId],
  );

  const activeId = activeDoc ? activeDoc.id : null;

  // Задача сменилась или вкладку удалили — возвращаемся к описанию.
  useEffect(
    function () {
      setSelectedId(null);
    },
    [taskId],
  );
  useEffect(
    function () {
      if (selectedId != null && !activeDoc) setSelectedId(null);
    },
    [activeDoc, selectedId],
  );

  useEffect(
    function () {
      if (activeId == null) return undefined;
      let cancelled = false;
      setState({ loadedId: null, content: "", contentJson: null, failed: false });
      rest
        .get("/load_task_description/" + String(taskId), {
          params: { documentId: activeId },
        })
        .then(function (resp) {
          const obj = resp && resp.data ? resp.data.descriptionObj : null;
          if (cancelled || !obj) return;
          setState({
            loadedId: activeId,
            content: obj.content || "",
            contentJson: obj.contentJson || null,
            failed: false,
          });
        })
        .catch(function () {
          if (!cancelled) {
            setState({ loadedId: null, content: "", contentJson: null, failed: true });
          }
        });
      return function () {
        cancelled = true;
      };
    },
    [taskId, activeId],
  );

  // Чужая правка открытого документа.
  useSocketEvent("update_task_description", function (payload) {
    if (!payload || payload.isMain !== false) return;
    if (activeId == null || payload.id !== activeId) return;
    setState({
      loadedId: activeId,
      content: typeof payload.content === "string" ? payload.content : "",
      contentJson: payload.contentJson || null,
      failed: false,
    });
  });

  const select = useCallback(function (documentId, mainId) {
    setSelectedId(documentId === mainId ? null : documentId);
  }, []);

  return {
    activeDoc: activeDoc,
    activeId: activeId,
    select: select,
    setSelectedId: setSelectedId,
    ready: activeId == null || state.loadedId === activeId,
    failed: state.failed,
    content: state.content,
    contentJson: state.contentJson,
  };
}
