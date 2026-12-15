// Утилиты работы с кареткой/выделением внутри contenteditable-блока.
// Веб-специфично. На native этим занимается нативный TextInput.

import { htmlToInline } from "./blockModel/inlineHtml";

function getRange() {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return null;
  return sel.getRangeAt(0);
}

/** Каретка схлопнута и стоит в самом начале элемента? */
export function isCaretAtStart(el) {
  const range = getRange();
  if (!range || !range.collapsed) return false;
  if (!el.contains(range.startContainer)) return false;

  const pre = document.createRange();
  pre.selectNodeContents(el);
  pre.setEnd(range.startContainer, range.startOffset);
  return pre.toString().length === 0;
}

/** Каретка схлопнута и стоит в самом конце элемента? */
export function isCaretAtEnd(el) {
  const range = getRange();
  if (!range || !range.collapsed) return false;
  if (!el.contains(range.startContainer)) return false;

  const post = document.createRange();
  post.selectNodeContents(el);
  post.setStart(range.endContainer, range.endOffset);
  return post.toString().length === 0;
}

/**
 * Разбить контент элемента по позиции каретки на две части (Inline).
 * @returns {{ before: import("./blockModel/types").Inline, after: import("./blockModel/types").Inline }}
 */
export function splitInlineAtCaret(el) {
  const range = getRange();
  if (!range || !el.contains(range.startContainer)) {
    return { before: htmlToInline(el), after: [] };
  }

  const beforeRange = document.createRange();
  beforeRange.selectNodeContents(el);
  beforeRange.setEnd(range.startContainer, range.startOffset);

  const afterRange = document.createRange();
  afterRange.selectNodeContents(el);
  afterRange.setStart(range.endContainer, range.endOffset);

  const beforeHolder = document.createElement("div");
  beforeHolder.appendChild(beforeRange.cloneContents());
  const afterHolder = document.createElement("div");
  afterHolder.appendChild(afterRange.cloneContents());

  return {
    before: htmlToInline(beforeHolder),
    after: htmlToInline(afterHolder),
  };
}

/** Поставить каретку на символьный offset внутри элемента. */
export function setCaretAtCharOffset(el, offset) {
  if (!el) return;
  el.focus();

  const sel = window.getSelection();
  if (!sel) return;

  // собираем текстовые узлы по порядку
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
  let remaining = Math.max(0, offset | 0);
  let node = walker.nextNode();
  let target = null;
  let targetOffset = 0;

  while (node) {
    const len = node.nodeValue ? node.nodeValue.length : 0;
    if (remaining <= len) {
      target = node;
      targetOffset = remaining;
      break;
    }
    remaining -= len;
    node = walker.nextNode();
  }

  const range = document.createRange();
  if (target) {
    range.setStart(target, targetOffset);
  } else {
    // нет текста (пустой блок) или offset за пределами → в конец
    range.selectNodeContents(el);
    range.collapse(false);
  }
  range.collapse(true);
  sel.removeAllRanges();
  sel.addRange(range);
}

/** Текущее выделение как символьный диапазон внутри el, либо null. */
export function getSelectionCharRange(el) {
  const range = getRange();
  if (!range || !el.contains(range.startContainer)) return null;

  const pre = document.createRange();
  pre.selectNodeContents(el);
  pre.setEnd(range.startContainer, range.startOffset);
  const start = pre.toString().length;

  const post = document.createRange();
  post.selectNodeContents(el);
  post.setEnd(range.endContainer, range.endOffset);
  const end = post.toString().length;

  return { start: start, end: end };
}

/** Восстановить выделение по символьным offset'ам. */
export function setSelectionCharRange(el, start, end) {
  if (!el) return;
  el.focus();
  const sel = window.getSelection();
  if (!sel) return;

  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
  let node = walker.nextNode();
  let startNode = null;
  let startOff = 0;
  let endNode = null;
  let endOff = 0;
  let acc = 0;

  const s = Math.max(0, start | 0);
  const e = Math.max(s, end | 0);

  while (node) {
    const len = node.nodeValue ? node.nodeValue.length : 0;
    if (startNode === null && s <= acc + len) {
      startNode = node;
      startOff = s - acc;
    }
    if (e <= acc + len) {
      endNode = node;
      endOff = e - acc;
      break;
    }
    acc += len;
    node = walker.nextNode();
  }

  const range = document.createRange();
  if (startNode) range.setStart(startNode, Math.min(startOff, startNode.nodeValue.length));
  else {
    range.selectNodeContents(el);
    range.collapse(false);
  }
  if (endNode) range.setEnd(endNode, Math.min(endOff, endNode.nodeValue.length));
  else if (startNode) range.setEnd(startNode, Math.min(startOff, startNode.nodeValue.length));

  sel.removeAllRanges();
  sel.addRange(range);
}

export function focusStart(el) {
  setCaretAtCharOffset(el, 0);
}

export function focusEnd(el) {
  if (!el) return;
  el.focus();
  const sel = window.getSelection();
  if (!sel) return;
  const range = document.createRange();
  range.selectNodeContents(el);
  range.collapse(false);
  sel.removeAllRanges();
  sel.addRange(range);
}
