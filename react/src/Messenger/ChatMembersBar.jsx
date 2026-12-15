import React from "react";

export default function ChatMembersBar({ subscribers, presenceMap }) {
  const total = subscribers.length;
  const onlineCount = subscribers.filter(function (s) {
    const entry = presenceMap && presenceMap[Number(s.userId)];
    return entry && entry.online;
  }).length;

  if (total === 0) return null;

  return (
    <div className="text-xs text-slate-500 dark:text-slate-400">
      Участники {total}, Онлайн {onlineCount}
    </div>
  );
}
