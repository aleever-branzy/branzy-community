export const MENTION_CHIP_CLASSNAME =
  "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-sm border border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-400/30 dark:bg-indigo-500/10 dark:text-indigo-200";

export function buildMentionChipHtml(options) {
  const opts = options && typeof options === "object" ? options : {};

  const safeId = opts.safeId || "";
  const safeName = opts.safeName || "";
  const closeTitle = opts.closeTitle || "";

  const closeClass =
    "ml-1 cursor-pointer select-none text-indigo-500 hover:text-indigo-800 dark:text-indigo-300 dark:hover:text-indigo-200";

  return (
    '<span data-mention="1" data-userid="' +
    safeId +
    '" contenteditable="false" class="' +
    MENTION_CHIP_CLASSNAME +
    '">' +
    "<span>@" +
    safeName +
    "</span>" +
    '<span data-mention-remove="1" class="' +
    closeClass +
    '" title="' +
    closeTitle +
    '">×</span>' +
    "</span>&nbsp;"
  );
}
