// Диапазонные операции над Inline: тоггл марок и установка цвета на
// символьном интервале [start, end). Полностью модель-first и портируемо
// в native (никакого DOM / execCommand).

import { normalizeInline } from "./normalize";

function toChars(inline) {
  const out = [];
  if (!Array.isArray(inline)) return out;
  for (let i = 0; i < inline.length; i++) {
    const span = inline[i];
    const text = span.text || "";
    const marks = Array.isArray(span.marks) ? span.marks : [];
    const color = span.color || null;
    const href = span.href || null;
    for (let c = 0; c < text.length; c++) {
      out.push({ ch: text[c], marks: marks.slice(), color: color, href: href });
    }
  }
  return out;
}

function fromChars(chars) {
  const spans = [];
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    spans.push({
      text: ch.ch,
      marks: ch.marks.length ? ch.marks.slice() : undefined,
      color: ch.color || undefined,
      href: ch.href || undefined,
    });
  }
  return normalizeInline(spans);
}

function clampRange(len, start, end) {
  let s = Math.max(0, Math.min(start | 0, end | 0));
  let e = Math.min(len, Math.max(start | 0, end | 0));
  if (s > e) {
    const t = s;
    s = e;
    e = t;
  }
  return [s, e];
}

/**
 * Тоггл марки на диапазоне: если ВЕСЬ диапазон уже имеет марку — снимаем,
 * иначе — проставляем.
 */
export function toggleMarkOnRange(inline, start, end, mark) {
  const chars = toChars(inline);
  const [s, e] = clampRange(chars.length, start, end);
  if (s === e) return normalizeInline(inline);

  let allHave = true;
  for (let i = s; i < e; i++) {
    if (chars[i].marks.indexOf(mark) === -1) {
      allHave = false;
      break;
    }
  }

  for (let i = s; i < e; i++) {
    const marks = chars[i].marks;
    const has = marks.indexOf(mark) !== -1;
    if (allHave && has) {
      chars[i].marks = marks.filter(function (m) {
        return m !== mark;
      });
    } else if (!allHave && !has) {
      marks.push(mark);
    }
  }

  return fromChars(chars);
}

/** Установить (или снять при color=null) цвет на диапазоне. */
export function setColorOnRange(inline, start, end, color) {
  const chars = toChars(inline);
  const [s, e] = clampRange(chars.length, start, end);
  if (s === e) return normalizeInline(inline);

  for (let i = s; i < e; i++) {
    chars[i].color = color || null;
  }
  return fromChars(chars);
}

/** Проверка: имеет ли весь диапазон указанную марку (для активного состояния). */
export function rangeHasMark(inline, start, end, mark) {
  const chars = toChars(inline);
  const [s, e] = clampRange(chars.length, start, end);
  if (s === e) return false;
  for (let i = s; i < e; i++) {
    if (chars[i].marks.indexOf(mark) === -1) return false;
  }
  return true;
}
