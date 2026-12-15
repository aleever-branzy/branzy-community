import React, { useEffect, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import GreetingRunner from "./GreetingRunner";
import "./GreetingSky.css";

// Шапка «Сегодня»: небо по часам компьютера. Цвета для обеих тем — в GreetingSky.css.
const HEIGHT = 190;
const STARS = [[53, 28, 1.6], [62, 56, 1], [72, 22, 1.3], [83, 70, 1], [94, 34, 1.6], [46, 16, 1]];

function sceneKey(hour) {
  if (hour < 5 || hour >= 22) return "night";
  if (hour < 12) return "morning";
  if (hour < 17) return "day";
  return "evening";
}

// Солнце идёт с 5:00 до 20:00, месяц — с 20:00 до 5:00.
// progress — доля пройденной дуги, top — высота центра светила от верха шапки.
function orbAt(hour) {
  const moon = hour < 5 || hour >= 20;
  const progress = moon ? ((hour + 4) % 24) / 9 : (hour - 5) / 15;
  let top = 150 - Math.sin(Math.PI * progress) * 112;
  // Вечером солнце садится ровно, а не по синусоиде: иначе в 17–18 оно ещё почти в зените.
  if (!moon && hour >= 17) top = Math.max(top, 46 + (hour - 17) * 20);
  return { moon, progress, top };
}

function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(function () {
    const timer = setInterval(function () { setNow(new Date()); }, 60000);
    return function () { clearInterval(timer); };
  }, []);
  return now;
}

export default function GreetingSky({ name }) {
  const { t, i18n } = useTranslation();
  const maskId = "greeting-moon" + useId().replace(/:/g, "");
  const now = useNow();
  const [playing, setPlaying] = useState(false);
  const hour = now.getHours() + now.getMinutes() / 60;
  const key = sceneKey(hour);
  const orb = orbAt(hour);
  const greeting = {
    night: t("myTasks.goodNight", "Good night"),
    morning: t("myTasks.goodMorning", "Good morning"),
    day: t("myTasks.goodAfternoon", "Good afternoon"),
    evening: t("myTasks.goodEvening", "Good evening"),
  }[key];
  const dateText = now.toLocaleDateString(i18n.language, { weekday: "long", day: "numeric", month: "long" });

  return (
    <header data-scene={key} className="greeting-sky relative overflow-hidden rounded-2xl text-[var(--ink)]" style={{ minHeight: HEIGHT }}>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 dark:brightness-90">
        <div className="absolute inset-0" style={{ background: `linear-gradient(var(--s1) 0 62px, var(--s2) 62px 100px, var(--s3) 100px 130px, var(--s4) 130px)` }} />
        {orb.moon || key === "evening" ? STARS.map(function ([left, top, radius]) {
          return <span key={left} className="absolute rounded-full bg-[var(--star)]" style={{ left: left + "%", top, width: radius * 2, height: radius * 2, opacity: orb.moon ? 1 : 0.5 }} />;
        }) : null}
        {/* Светило держится в правой половине, чтобы на узком экране не лезть под приветствие. */}
        <svg width="68" height="68" viewBox="-34 -34 68 68" className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${53 + orb.progress * 42}%`, top: orb.top }}>
          {orb.moon ? (
            <>
              <mask id={maskId}>
                <rect x="-34" y="-34" width="68" height="68" fill="#fff" />
                <circle cx="10" cy="-7" r="19" fill="#000" />
              </mask>
              <g mask={`url(#${maskId})`} style={{ fill: "var(--orb)" }}>
                <circle r="34" opacity="0.35" />
                <circle r="22" />
              </g>
            </>
          ) : (
            <g style={{ fill: "var(--orb)" }}>
              <circle r="34" opacity="0.35" />
              <circle r="22" />
            </g>
          )}
        </svg>
        <svg viewBox="0 0 680 60" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-[60px] w-full">
          <path d="M0 34 Q120 2 250 28 T480 18 T680 10 V60 H0Z" style={{ fill: "var(--hill1)" }} />
          <path d="M0 50 Q170 28 340 48 T680 36 V60 H0Z" style={{ fill: "var(--hill2)" }} />
        </svg>
        {orb.moon || key === "evening" ? [114, 102, 76].map(function (right, index) {
          return <span key={right} className="absolute h-[5px] w-1 bg-[var(--window)]" style={{ right, bottom: [29, 27, 31][index] }} />;
        }) : null}
      </div>
      {playing ? null : (
        <button type="button" onClick={function () { setPlaying(true); }} aria-label={t("myTasks.runnerPlay", "Play with the robot")} className="absolute inset-0 w-full cursor-pointer rounded-2xl" />
      )}
      <div aria-hidden={playing} className={"pointer-events-none relative px-4 py-6 transition-opacity duration-300 sm:px-7 " + (playing ? "opacity-0" : "opacity-100")}>
        <p className="text-sm font-semibold">{dateText.charAt(0).toUpperCase() + dateText.slice(1)}</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight">{greeting}{name ? ", " + name : ""}</h1>
      </div>
      {playing ? <GreetingRunner height={HEIGHT} onExit={function () { setPlaying(false); }} /> : null}
    </header>
  );
}
