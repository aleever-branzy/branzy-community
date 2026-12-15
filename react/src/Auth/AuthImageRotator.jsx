import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import AuthApprovalPreview from "./AuthApprovalPreview";
import "./authSlides.css";

const ROTATE_MS = 15000;
const imageBase = `${import.meta.env.BASE_URL}images/welcome/`;
const slides = [
  {
    type: "board", mountain: 1, preview: "kanban.webp",
    title: ["Move tasks with a simple drag", "Перемещайте задачи одним движением"],
  },
  {
    type: "gantt", mountain: 2, preview: "gantt.webp",
    title: ["Manage your project timeline", "Управляйте сроками проекта"],
  },
  {
    type: "task", mountain: 3, preview: "task-agent.webp",
    title: ["Discuss every detail inside the task", "Обсуждайте все детали внутри задачи"],
  },
  {
    type: "approval", mountain: 1,
    title: ["Get initiatives approved across teams", "Согласуйте инициативы между подразделениями"],
  },
];

export default function AuthImageRotator() {
  const { t, i18n } = useTranslation();
  const russian = i18n.resolvedLanguage?.startsWith("ru");
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setTimeout(() => setIndex((current) => (current + 1) % slides.length), ROTATE_MS);
    return () => window.clearTimeout(timer);
  }, [index, paused]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-slate-700"
      onFocus={() => setPaused(true)}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false); }}>
      {slides.map(({ type, mountain, title, preview }, i) => (
        <div key={type} aria-hidden={i !== index}
          className={`absolute inset-0 transition-opacity duration-700 motion-reduce:transition-none ${i === index ? "opacity-100" : "opacity-0"}`}>
          <img src={`${imageBase}mountains-${mountain}.jpg`} alt="" className="absolute inset-0 h-full w-full object-cover" />
          <div className="absolute inset-0 bg-linear-to-b from-black/50 via-black/10 to-black/25" />
          <h2 className="absolute inset-x-5 top-[7%] mx-auto max-w-[32rem] text-balance text-center text-[26px] leading-tight font-semibold tracking-tight text-white drop-shadow-sm xl:text-[32px]">
            {title[russian ? 1 : 0]}
          </h2>
          <div className="auth-slide-content">
            {preview ? (
              <div className={`auth-preview auth-preview--${type}`}>
                <div className="auth-preview-viewport">
                  <img src={imageBase + preview} alt="" draggable={false} />
                </div>
              </div>
            ) : <AuthApprovalPreview t={t} russian={russian} />}
          </div>
        </div>
      ))}

      <div className="absolute inset-x-0 bottom-3 flex justify-center">
        {slides.map(({ type, title }, i) => (
          <button key={type} type="button" onClick={() => setIndex(i)}
            aria-label={title[russian ? 1 : 0]} aria-current={i === index ? "true" : undefined}
            className="group flex h-10 min-w-8 cursor-pointer items-center justify-center rounded-xl px-1.5 focus-visible:outline-2 focus-visible:outline-white">
            <span className={`block h-1.5 rounded-full transition-all ${i === index ? "w-10 bg-white" : "w-4 bg-white/45 group-hover:bg-white/80"}`} />
          </button>
        ))}
      </div>
    </div>
  );
}
