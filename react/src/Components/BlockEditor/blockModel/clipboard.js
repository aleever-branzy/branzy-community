import { createBlock, createParagraph } from "./types";
import { normalizeDocument } from "./normalize";

function indentationLevel(prefix) {
  if (!prefix) return 0;
  const tabs = (prefix.match(/\t/g) || []).length;
  const spaces = prefix.replace(/\t/g, "").length;
  return Math.min(8, tabs + Math.floor(spaces / 2));
}

function makeTextBlock(type, text, indent, checked) {
  if (type === "paragraph") return createParagraph(text ? [{ text: text }] : []);
  const block = createBlock(type, {
    content: text ? [{ text: text }] : [],
    indent: indent || 0,
  });
  if (type === "to_do") block.checked = Boolean(checked);
  return block;
}

/** Plain-text fallback for sources that do not expose text/html. */
export function textToRichDocument(text, fallbackType) {
  const normalized = String(text || "").replace(/\r\n?/g, "\n");
  if (!normalized) return { version: 1, blocks: [createParagraph([])] };

  const lines = normalized.split("\n");
  if (lines.length > 1 && lines[lines.length - 1] === "") lines.pop();
  const blocks = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].replace(/[ \t]+$/, "");
    if (!line.trim()) {
      blocks.push(createParagraph([]));
      continue;
    }

    const todo = line.match(/^(\s*)(?:[-*+•]\s+)?(?:\[([ xX])\]|☐|☑|✅)\s+(.*)$/);
    if (todo) {
      const checked = todo[2] ? todo[2].toLowerCase() === "x" : /^(?:☑|✅)/.test(line.trim());
      blocks.push(makeTextBlock("to_do", todo[3], indentationLevel(todo[1]), checked));
      continue;
    }

    const bullet = line.match(/^(\s*)[-*+•◦▪]\s+(.*)$/);
    if (bullet) {
      blocks.push(makeTextBlock("bullet_list_item", bullet[2], indentationLevel(bullet[1])));
      continue;
    }

    const ordered = line.match(/^(\s*)\d+[.)]\s+(.*)$/);
    if (ordered) {
      blocks.push(makeTextBlock("ordered_list_item", ordered[2], indentationLevel(ordered[1])));
      continue;
    }

    const type = fallbackType === "bullet_list_item"
      || fallbackType === "ordered_list_item"
      || fallbackType === "to_do"
      ? fallbackType
      : "paragraph";
    blocks.push(makeTextBlock(type, line, 0, false));
  }

  return normalizeDocument({ version: 1, blocks: blocks });
}
