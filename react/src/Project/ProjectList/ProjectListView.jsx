import React from "react";
import ProjectListContent from "./ProjectListContent.jsx";

export default function ProjectListView() {
  return (
    <div className="fixed inset-0 h-full w-full overflow-hidden sm:static sm:inset-auto">
      <div className="flex h-full w-full min-h-0 flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
        <ProjectListContent />
      </div>
    </div>
  );
}
