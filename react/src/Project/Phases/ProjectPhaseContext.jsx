import React, { createContext, useCallback, useContext, useEffect, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { useProject } from "../ProjectContext";
import usePhaseList from "./usePhaseList";

const NO_PHASES = [];
const ProjectPhaseContext = createContext({
  projectId: null, supported: false, phases: NO_PHASES, selected: null, selectedPhase: null, canManage: false,
  setSelected: function () {}, upsert: function () {}, reload: function () { return Promise.resolve(); },
  query: function (value) { return value || ""; },
});

// Выбранный этап живёт в адресе (?phase=), отдельно от сохранённого фильтра проекта.
export function ProjectPhaseProvider({ projectId, enabled = true, children }) {
  const { permissions } = useProject();
  const [searchParams, setSearchParams] = useSearchParams();
  const { phases: loaded, reload, upsert } = usePhaseList(enabled ? projectId : null);
  const raw = enabled ? searchParams.get("phase") : null;
  const parsed = raw === "none" ? "none" : /^\d+$/.test(raw || "") ? Number(raw) : null;
  const selectedPhase = typeof parsed === "number" && loaded ? loaded.find(phase => phase.id === parsed) || null : null;
  // Этап удалён или остался в адресе от другого проекта — показываем все.
  const stale = typeof parsed === "number" && Boolean(loaded) && !selectedPhase;
  const selected = stale ? null : parsed;

  const setSelected = useCallback(function (next) {
    setSearchParams(function (prev) {
      const params = new URLSearchParams(prev);
      if (next == null) params.delete("phase"); else params.set("phase", String(next));
      return params;
    });
  }, [setSearchParams]);

  useEffect(function () {
    if (!stale) return;
    setSearchParams(function (prev) {
      const params = new URLSearchParams(prev);
      params.delete("phase");
      return params;
    }, { replace: true });
  }, [stale, setSearchParams]);

  const query = useCallback(function (value) {
    if (selected == null) return value || "";
    const params = new URLSearchParams(value || "");
    params.set("phases", String(selected));
    return params.toString();
  }, [selected]);

  const canManage = Boolean(permissions && permissions.updateColumn);
  const value = useMemo(function () {
    return {
      projectId: projectId, supported: Boolean(loaded), phases: loaded || NO_PHASES, selected: selected, selectedPhase: selectedPhase,
      canManage: canManage, setSelected: setSelected, upsert: upsert, reload: reload, query: query,
    };
  }, [projectId, loaded, selected, selectedPhase, canManage, setSelected, upsert, reload, query]);

  return <ProjectPhaseContext.Provider value={value}>{children}</ProjectPhaseContext.Provider>;
}

export function useProjectPhases() {
  return useContext(ProjectPhaseContext);
}
