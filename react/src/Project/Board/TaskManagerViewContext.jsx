import React, { createContext, useContext } from "react";

const defaultValue = {
  filterStr: "",
  reportSelection: function () {},
  showFiltersModal: function () {},
  clearFilters: function () {},
  applyFilterStr: function () {},
  showChangesModal: function () {},
  hasNewChanges: false,
};

export const TaskManagerViewContext = createContext(defaultValue);

export function TaskManagerViewContextProvider(props) {
  return (
    <TaskManagerViewContext.Provider value={props.value || defaultValue}>
      {props.children}
    </TaskManagerViewContext.Provider>
  );
}

export function useTaskManagerViewContext() {
  return useContext(TaskManagerViewContext) || defaultValue;
}
