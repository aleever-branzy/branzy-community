import React from "react";

function AppShell(props) {
  const { children } = props;

  return (
    <div className="app-shell bg-slate-50 text-gray-900 transition-colors duration-300 dark:bg-gray-900 dark:text-slate-300">
      <div className="app-shell-inner">
        <div className="app-shell-content">{children}</div>
      </div>
    </div>
  );
}

export default AppShell;
