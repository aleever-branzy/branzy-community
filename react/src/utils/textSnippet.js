const SNIPPET_LINES = 4;
const SNIPPET_CHARS = 240;

// Первые строки HTML-текста для превью в карточках чата. Правила совпадают с
// WidgetsUpdaterKafka (build_html_snippet): сервер пересчитывает то же самое
// при изменении сущности.
export function htmlToSnippet(html, skipFirstLine) {
  const lines = String(html || "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6]|blockquote|pre|tr)>/gi, "$&\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .split("\n")
    .map(function (line) { return line.trim(); })
    .filter(Boolean);
  if (skipFirstLine && lines[0] === String(skipFirstLine).trim()) lines.shift();
  return lines.slice(0, SNIPPET_LINES).join("\n").slice(0, SNIPPET_CHARS) || null;
}
