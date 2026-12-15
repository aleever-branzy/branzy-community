import React from "react";
import { useTranslation } from "react-i18next";

export const MEETING_COLORS = [
  "#EF4444",
  "#F97316",
  "#F59E0B",
  "#10B981",
  "#14B8A6",
  "#3B82F6",
  "#8B5CF6",
  "#EC4899",
];

export const MEETING_COLOR_KEYS = [
  "red",
  "orange",
  "amber",
  "green",
  "teal",
  "blue",
  "violet",
  "pink",
];

export const MEETING_COLOR_FALLBACK_NAMES = [
  "Sunset",
  "Ember",
  "Sand",
  "Meadow",
  "Lagoon",
  "Sky",
  "Twilight",
  "Rose",
];

export function normalizeMeetingColor(value) {
  const color = String(value || "").trim();
  return /^#[0-9a-f]{6}$/i.test(color) ? color.toUpperCase() : null;
}

export function colorWithAlpha(value, alpha) {
  const color = normalizeMeetingColor(value);
  if (!color) return undefined;
  const red = Number.parseInt(color.slice(1, 3), 16);
  const green = Number.parseInt(color.slice(3, 5), 16);
  const blue = Number.parseInt(color.slice(5, 7), 16);
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

function mixWithChannel(value, amount, target) {
  const color = normalizeMeetingColor(value);
  if (!color) return undefined;
  const channels = [1, 3, 5].map((index) => {
    const channel = Number.parseInt(color.slice(index, index + 2), 16);
    return Math.round(channel * (1 - amount) + target * amount)
      .toString(16)
      .padStart(2, "0");
  });
  return `#${channels.join("")}`;
}

export function lightenMeetingColor(value, amount = 0.5) {
  return mixWithChannel(value, amount, 255);
}

// Цвета текста поверх заливки цветной встречи: на светлой теме затемняем,
// на тёмной осветляем — иначе сырой цвет тонет в заливке карточки.
export function meetingTextVars(value) {
  if (!normalizeMeetingColor(value)) return undefined;
  return {
    "--mc-text-light": mixWithChannel(value, 0.45, 0),
    "--mc-text-dark": mixWithChannel(value, 0.45, 255),
  };
}

export const MEETING_TEXT_CLASS = "text-[color:var(--mc-text-light)] dark:text-[color:var(--mc-text-dark)]";

export default function MeetingColorPicker({ value, onChange, compact = false }) {
  const { t } = useTranslation();
  const selectedColor = normalizeMeetingColor(value);
  const defaultColorLabel = t("meetings.colorPicker.default", "По умолчанию");

  return (
    <div className={["flex flex-nowrap items-center", compact ? "gap-1" : "gap-2"].join(" ")} role="radiogroup" aria-label={t("meetings.colorPicker.label", "Цвет встречи")}>
      <button
        type="button"
        role="radio"
        aria-label={defaultColorLabel}
        aria-checked={!selectedColor}
        onClick={() => onChange(null)}
        className={
          (compact ? "h-6 w-6" : "h-7 w-7") + " rounded-full border-2 bg-gradient-to-br from-indigo-400 to-violet-500 shadow-sm transition-transform hover:scale-110 focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:ring-offset-2 dark:focus:ring-offset-slate-900 " +
          (!selectedColor ? "scale-110 border-slate-900 dark:border-white" : "border-white/80 dark:border-slate-700")
        }
        title={defaultColorLabel}
      />
      {MEETING_COLORS.map((color, index) => {
        const selected = selectedColor === color;
        const colorName = t(
          `meetings.colorPicker.colors.${MEETING_COLOR_KEYS[index]}`,
          MEETING_COLOR_FALLBACK_NAMES[index],
        );
        return (
          <button
            key={color}
            type="button"
            role="radio"
            aria-label={colorName}
            aria-checked={selected}
            onClick={() => onChange(color)}
            className={
              (compact ? "h-6 w-6" : "h-7 w-7") + " rounded-full border-2 shadow-sm transition-transform hover:scale-110 focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:ring-offset-2 dark:focus:ring-offset-slate-900 " +
              (selected ? "scale-110 border-slate-900 dark:border-white" : "border-white/80 dark:border-slate-700")
            }
            style={{ backgroundColor: color }}
            title={colorName}
          />
        );
      })}
    </div>
  );
}
