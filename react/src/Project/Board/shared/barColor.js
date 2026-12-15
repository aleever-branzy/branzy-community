// Цвет бара — по цвету первого ярлыка задачи; без ярлыка — нейтральный.
const BAR_COLORS = {
  red: ["bg-red-500", "text-red-500"], blue: ["bg-sky-500", "text-sky-500"], green: ["bg-emerald-500", "text-emerald-500"],
  orange: ["bg-orange-500", "text-orange-500"], violet: ["bg-violet-500", "text-violet-500"], grey: ["bg-slate-500", "text-slate-500"],
  "dark-grey": ["bg-slate-700", "text-slate-700"], "dark-red": ["bg-red-700", "text-red-700"], "dark-blue": ["bg-blue-700", "text-blue-700"],
  "dark-green": ["bg-green-700", "text-green-700"], "dark-orange": ["bg-orange-700", "text-orange-700"], "dark-violet": ["bg-violet-700", "text-violet-700"],
  "electric-grey": ["bg-zinc-500", "text-zinc-500"], "electric-red": ["bg-rose-500", "text-rose-500"], "electric-blue": ["bg-indigo-500", "text-indigo-500"],
  "electric-green": ["bg-lime-600", "text-lime-600"], "electric-orange": ["bg-amber-600", "text-amber-600"], "electric-violet": ["bg-fuchsia-500", "text-fuchsia-500"],
};
const NEUTRAL_BAR = ["bg-gray-500 dark:bg-gray-600", "text-gray-500 dark:text-gray-600"];

export function barColor(task) {
  const label = Array.isArray(task.labels) ? task.labels.find(item => item && item.color) : null;
  const pair = (label && BAR_COLORS[label.color]) || NEUTRAL_BAR;
  return { bg: pair[0], fg: pair[1] };
}
