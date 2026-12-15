import { useEffect, useState } from "react";
import rest from "../http/axios";

/** Проекты, куда пользователь может класть задачи. null — ещё грузятся. */
export default function useMyProjects(enabled) {
  const [state, setState] = useState({ projects: null, failed: false });

  useEffect(function () {
    if (!enabled) return undefined;
    let cancelled = false;
    setState({ projects: null, failed: false });
    rest
      .get("/load_project_list_minified")
      .then(function (response) {
        if (cancelled) return;
        const items = Array.isArray(response.data) ? response.data : [];
        setState({
          failed: false,
          projects: items
            .filter(function (item) { return item && Number(item.id) > 0 && item.canCreateTask !== false; })
            .map(function (item) { return { id: Number(item.id), name: item.name || "", pic: item.pic || null }; }),
        });
      })
      .catch(function () {
        if (!cancelled) setState({ projects: [], failed: true });
      });
    return function () { cancelled = true; };
  }, [enabled]);

  return state;
}
