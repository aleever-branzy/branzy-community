import React, { useEffect, useState } from "react";
import { ArrowUpRightIcon } from "@heroicons/react/24/outline";
import rest from "../http/axios";
import StatusBadge from "../Project/Board/shared/StatusBadge";
import GptMarkdown from "../Components/GptMarkdown";

// Строка ответа агента, состоящая только из ссылки на задачу: «- [Название](…/web_app/tasks?task=1&project=2)».
// Такие строки показываем плашками, как задачи в самом приложении.
const TASK_LINE = /^\s*(?:[-*+]\s+|\d+[.)]\s+)?\[([^\]]+)\]\(([^)\s]*\/web_app\/tasks\?[^)\s]*)\)\s*$/;

function parseTaskLine(line) {
  const m = TASK_LINE.exec(line);
  if (!m) return null;
  let url;
  try { url = new URL(m[2], window.location.origin); } catch { return null; }
  const id = Number(url.searchParams.get("task"));
  if (!id) return null;
  return { id, projectId: Number(url.searchParams.get("project")) || 0, name: m[1], href: url.pathname + url.search };
}

// Делит текст на куски Markdown и группы плашек; незакрытый код-блок не трогаем.
export function splitTaskCards(text) {
  const parts = [];
  let buf = [], cards = [], fence = false;
  const flushText = () => { if (buf.length) parts.push({ type: "text", text: buf.join("\n") }); buf = []; };
  const flushCards = () => { if (cards.length) parts.push({ type: "cards", items: cards }); cards = []; };
  for (const line of String(text || "").split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence;
    const card = fence ? null : parseTaskLine(line);
    if (card) { flushText(); cards.push(card); }
    else if (cards.length && !line.trim()) continue;
    else { flushCards(); buf.push(line); }
  }
  flushText(); flushCards();
  return parts;
}

const columnCache = new Map(); // projectId -> Promise<Map(columnId -> color)>
const taskCache = new Map(); // taskId -> Promise<{columnName, columnId}>

function loadColors(projectId, taskId) {
  const key = projectId || "t" + taskId;
  if (!columnCache.has(key)) {
    columnCache.set(key, rest.get("/load_task_meta/" + taskId + "?peek=1").then((r) => {
      const list = (r.data && r.data.columnsMeta) || [];
      return new Map(list.map((c) => [String(c.id), c.color]));
    }).catch(() => { columnCache.delete(key); return new Map(); }));
  }
  return columnCache.get(key);
}

function loadTask(id) {
  if (!taskCache.has(id)) {
    taskCache.set(id, rest.get("/load_task/" + id + "?peek=1").then((r) => r.data).catch(() => { taskCache.delete(id); return null; }));
  }
  return taskCache.get(id);
}

function TaskCard({ item }) {
  const [info, setInfo] = useState(null);
  useEffect(() => {
    let dead = false;
    loadTask(item.id).then(async (task) => {
      if (dead || !task) return;
      const colors = await loadColors(Number(task.projectId) || item.projectId, item.id);
      if (!dead) setInfo({ name: task.name, status: task.columnName, color: colors.get(String(task.columnId)) });
    });
    return () => { dead = true; };
  }, [item.id, item.projectId]);
  return (
    <a href={item.href} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-gray-900 no-underline shadow-sm hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-900 dark:text-gray-100">
      <span className="min-w-0 flex-1 truncate text-sm font-medium">{(info && info.name) || item.name}</span>
      {info && info.status ? <StatusBadge name={info.status} color={info.color} /> : null}
      <ArrowUpRightIcon className="h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
    </a>
  );
}

export default function AgentMarkdown({ text }) {
  return splitTaskCards(text).map((part, i) => part.type === "text"
    ? <GptMarkdown key={i} text={part.text} />
    : <div key={i} className="my-2 flex flex-col gap-2">{part.items.map((item) => <TaskCard key={item.id} item={item} />)}</div>);
}
