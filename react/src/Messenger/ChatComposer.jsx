import React, { useState, useEffect, useRef } from "react";
import rest from "../http/axios";
import { stripHtml, transliterate } from "../UsefullFunctions";
import { useTranslation } from "react-i18next";
import EmojiPicker from "emoji-picker-react";
import DOMPurify from "dompurify";
import { AnimatePresence, motion } from "framer-motion";
import {
  MdSend,
  MdQuestionAnswer,
  MdEdit,
  MdClose,
  MdAttachFile,
  MdEmojiEmotions,
  MdMic,
} from "react-icons/md";
import { FaWandMagicSparkles } from "react-icons/fa6";
import AppContext from "../Context/AppContext";
import { buildMentionChipHtml } from "./MentionChip";
import SoundBar from "./SoundBar/SoundBar";
import { useVoiceRecorder } from "./SoundBar/useVoiceRecorder";

const MARTA_USER = { id: "marta", userName: "Jelly", userPic: null, isMarta: true };
import StickerPicker from "./StickerPicker";
import SlashCommandPopover from "./SlashCommandPopover";
import { clearDraft, readDraft, writeDraft } from "./store/draftsStore";
import { compressImageForChat } from "../utils/compressImage";
import MediaSendPreview from "./MediaSendPreview";

const SUPPORTED_PHOTO_EXTENSIONS = new Set(["jpg", "jpeg", "png", "gif", "webp", "heic", "heif"]);
const SUPPORTED_PHOTO_MIMES = new Set([
  "image/jpeg", "image/jpg", "image/png", "image/gif", "image/webp", "image/heic", "image/heif",
]);
const OTHER_IMAGE_EXTENSIONS = new Set(["avif", "bmp", "svg", "tif", "tiff", "ico", "jxl"]);

function isUnsupportedPhoto(file) {
  const name = String(file && file.name || "");
  const dotIndex = name.lastIndexOf(".");
  const extension = dotIndex > 0 ? name.slice(dotIndex + 1).toLowerCase() : "";
  const mime = String(file && file.type || "").split(";")[0].trim().toLowerCase();
  const isPhoto = mime.startsWith("image/") || SUPPORTED_PHOTO_EXTENSIONS.has(extension) || OTHER_IMAGE_EXTENSIONS.has(extension);
  if (!isPhoto) return false;
  if (!SUPPORTED_PHOTO_EXTENSIONS.has(extension)) return true;
  return mime.startsWith("image/") && !SUPPORTED_PHOTO_MIMES.has(mime);
}

function readImageDimensionsWithElement(file) {
  return new Promise(function (resolve) {
    if (typeof URL === "undefined" || !URL.createObjectURL) {
      resolve(null);
      return;
    }
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = function () {
      const dimensions =
        image.naturalWidth > 0 && image.naturalHeight > 0
          ? { imageWidth: image.naturalWidth, imageHeight: image.naturalHeight }
          : null;
      URL.revokeObjectURL(url);
      resolve(dimensions);
    };
    image.onerror = function () {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    image.src = url;
  });
}

function readImageDimensions(file) {
  if (!file || typeof file.type !== "string" || !file.type.startsWith("image/")) {
    return Promise.resolve(null);
  }

  if (typeof createImageBitmap !== "function") {
    return readImageDimensionsWithElement(file);
  }

  return createImageBitmap(file, { imageOrientation: "from-image" })
    .then(function (bitmap) {
      const dimensions =
        bitmap.width > 0 && bitmap.height > 0
          ? { imageWidth: bitmap.width, imageHeight: bitmap.height }
          : null;
      bitmap.close();
      return dimensions;
    })
    .catch(function () {
      return readImageDimensionsWithElement(file);
    });
}

// Кнопка быстрых команд (slash-меню) в нижней панели composer'а.
function PowerButton({ onClick, title, disabled }) {
  return (
    <button
      type="button"
      className="inline-flex items-center justify-center rounded-2xl px-2.5 py-1.5 text-sm font-semibold shadow active:scale-[0.99] transition-colors duration-150 cursor-pointer bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-gray-800 dark:text-slate-300 dark:hover:bg-slate-700"
      onMouseDown={function (e) {
        e.preventDefault();
      }}
      onClick={onClick}
      title={title}
      aria-label={title}
      disabled={disabled}
    >
      <FaWandMagicSparkles className="h-4.5 w-4.5" />
    </button>
  );
}

export default function ChatComposer(props) {
  const {
    taskId,
    draftKey,
    // Тип чата нужен виджету /task: в личном чате собеседник по умолчанию
    // становится участником задачи, в группе состав группы — список кандидатов.
    chatType,
    chatId,
    projectId,
    subscribers,
    currentUser,
    messageHelperProps,
    typingProps,
    sendMessageEvent,
    sendTypingEventOnServer,
    closeMessageHelper,
    showSnackbar,
    onSlashCommand,
    onConfigCommand,
    draftWidget,
    onWidgetDone,
    onWidgetCancel,
    // Десктоп: при выборе чата в списке сразу переносим фокус в поле ввода.
    // На мобильном не надо — там открытие чата ведёт к появлению клавиатуры.
    autoFocusOnChatChange = false,
  } = props;
  // Черновой чат: chatId ещё нет, пока не отправлено первое сообщение.
  const widgetsDisabled = true;

  const { t } = useTranslation();
  const { realTheme } = React.useContext(AppContext);

  const [canSend, setCanSend] = useState(false);
  const [showPlaceholder, setShowPlaceholder] = useState(true);

  const [typingTimestamp, setTypingTimestamp] = useState(Date.now());

  const [optionalUserPopover, setOptionalUserPopover] = useState(false);
  const [optionalUsers, setOptionalUsers] = useState([]);
  const [filteredOptionalUsers, setFilteredOptionalUsers] = useState([]);
  const [atQuery, setAtQuery] = useState("");

  const [slashPopoverOpen, setSlashPopoverOpen] = useState(false);
  const [slashQuery, setSlashQuery] = useState("");
  const activeIntegrations = new Set();

  const [attachedFiles, setAttachedFiles] = useState([]);
  const [isSending, setIsSending] = useState(false);
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const [stickerPickerOpen, setStickerPickerOpen] = useState(false);
  const [martaMode, setMartaMode] = useState(false);
  const [fileOverContainer, setFileOverContainer] = useState(false);

  const voiceRecorder = useVoiceRecorder();
  const [sendingVoice, setSendingVoice] = useState(false);
  // Микрофон сначала схлопывается к центру (micLeaving), и только потом
  // показывается строка записи, где «Стоп» разворачивается из центра.
  const [micLeaving, setMicLeaving] = useState(false);
  const voiceActive =
    (voiceRecorder.state !== "idle" || sendingVoice) && !micLeaving;
  const isEditingMessage = !!(messageHelperProps && messageHelperProps.action === "edit");
  // Пусто в поле и нет вложений — вместо «отправить» показываем микрофон,
  // как в native ChatComposer.tsx (showMicButton).
  const showMicButton = !isEditingMessage && !canSend;

  const texteditorRef = useRef(null);
  const fileInputRef = useRef(null);
  const emojiPopoverRef = useRef(null);
  const emojiButtonRef = useRef(null);
  const stickerPopoverRef = useRef(null);
  const stickerButtonRef = useRef(null);
  const savedRangeRef = useRef(null);
  const fileDragDepthRef = useRef(0);
  const nextAttachmentIdRef = useRef(0);
  const mountedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  function persistDraftFromEditor(editor) {
    if (!editor || !draftKey || !currentUser || !currentUser.id) return;
    writeDraft(currentUser.id, draftKey, editor.innerHTML || "");
  }

  // Restore the draft for this chat after the composer is mounted. Editing an
  // existing message is a separate flow and must keep its own editor content.
  useEffect(() => {
    const el = texteditorRef.current;
    if (!el || (messageHelperProps && messageHelperProps.action === "edit")) {
      return;
    }

    const saved = readDraft(currentUser && currentUser.id, draftKey);
    el.innerHTML = saved && typeof saved.html === "string" ? saved.html : "";
    savedRangeRef.current = null;
    syncSendStateFromEl(el);
    if (autoFocusOnChatChange) {
      el.focus();
      focusOnEndOfText(el);
    }
  }, [
    draftKey,
    currentUser && currentUser.id,
    messageHelperProps && messageHelperProps.action,
    autoFocusOnChatChange,
  ]);

  useEffect(() => {
    const el = texteditorRef.current;
    if (!el) return;

    if (messageHelperProps && messageHelperProps.quoteId > 0) {
      el.focus();
    }

    if (messageHelperProps && messageHelperProps.action === "edit") {
      el.innerHTML = messageHelperProps.quoteText;
      setShowPlaceholder(false);
      setCanSend(true);
      focusOnEndOfText(el);
    }
  }, [messageHelperProps]);

  // Some composer actions update contentEditable programmatically (mentions,
  // emoji, paste, slash commands). Observe those mutations so every draft
  // change reaches localStorage, not only regular keyboard input.
  useEffect(() => {
    const el = texteditorRef.current;
    if (
      !el ||
      !draftKey ||
      !currentUser ||
      !currentUser.id ||
      (messageHelperProps && messageHelperProps.action === "edit") ||
      typeof MutationObserver === "undefined"
    ) {
      return undefined;
    }

    const observer = new MutationObserver(function () {
      persistDraftFromEditor(el);
    });
    observer.observe(el, {
      childList: true,
      characterData: true,
      subtree: true,
    });

    return function () {
      persistDraftFromEditor(el);
      observer.disconnect();
    };
  }, [
    draftKey,
    currentUser && currentUser.id,
    messageHelperProps && messageHelperProps.action,
  ]);

  // Десктоп: выбор чата в списке (MessengerView) сразу переносит фокус
  // в поле ввода, чтобы можно было печатать без дополнительного клика.
  useEffect(() => {
    if (!autoFocusOnChatChange) return;
    const el = texteditorRef.current;
    if (!el) return;
    el.focus();
    focusOnEndOfText(el);
  }, [chatId, autoFocusOnChatChange]);

  useEffect(() => {
    if (!optionalUserPopover) return;
    const q = atQuery.toLowerCase();
    const trQ = transliterate(q);
    const filtered = optionalUsers.filter((u) => {
      if (u.isMarta) {
        return !q || "jelly".includes(q) || "марта".includes(q) || "marta".includes(q) || "marta".includes(trQ);
      }
      const name = (u.userName || "").toLowerCase();
      return name.includes(q) || name.includes(trQ);
    });
    setFilteredOptionalUsers(filtered);
  }, [atQuery, optionalUsers, optionalUserPopover]);

  function focusOnEndOfText(element) {
    const range = document.createRange();
    const selection = window.getSelection();
    range.selectNodeContents(element);
    range.collapse(false);
    selection.removeAllRanges();
    selection.addRange(range);
    savedRangeRef.current = range.cloneRange();
  }

  function saveSelectionIfInsideEditor() {
    const el = texteditorRef.current;
    if (!el) return;

    try {
      const selection = window.getSelection ? window.getSelection() : null;
      if (!selection || selection.rangeCount === 0) return;

      const range = selection.getRangeAt(0);
      const container = range.commonAncestorContainer;
      const containerEl =
        container && container.nodeType === 3
          ? container.parentNode
          : container;

      if (!containerEl || !el.contains(containerEl)) return;
      savedRangeRef.current = range.cloneRange();
    } catch (e) {}
  }

  function restoreSavedSelection() {
    const el = texteditorRef.current;
    const range = savedRangeRef.current;
    if (!el || !range) return false;

    try {
      const container = range.commonAncestorContainer;
      const containerEl =
        container && container.nodeType === 3
          ? container.parentNode
          : container;

      if (!containerEl || !el.contains(containerEl)) return false;

      el.focus();
      const selection = window.getSelection ? window.getSelection() : null;
      if (!selection) return false;
      selection.removeAllRanges();
      selection.addRange(range.cloneRange());
      return true;
    } catch (e) {
      return false;
    }
  }

  function insertPlainTextAtCursor(text) {
    const el = texteditorRef.current;
    if (!el) return;

    try {
      const restored = restoreSavedSelection();
      if (!restored) {
        el.focus();
      }

      const selection = window.getSelection ? window.getSelection() : null;
      const hasSelection = selection && selection.rangeCount > 0;

      if (!hasSelection) {
        el.appendChild(document.createTextNode(String(text)));
        focusOnEndOfText(el);
        syncSendStateFromEl(el);
        return;
      }

      const range = selection.getRangeAt(0);
      const container = range.commonAncestorContainer;
      const containerEl =
        container && container.nodeType === 3
          ? container.parentNode
          : container;

      if (!containerEl || !el.contains(containerEl)) {
        el.appendChild(document.createTextNode(String(text)));
        focusOnEndOfText(el);
        syncSendStateFromEl(el);
        return;
      }

      range.deleteContents();
      range.insertNode(document.createTextNode(String(text)));
      range.collapse(false);
      selection.removeAllRanges();
      selection.addRange(range);
      savedRangeRef.current = range.cloneRange();
      syncSendStateFromEl(el);
    } catch (e) {}
  }

  function insertHtmlAtCursor(html) {
    const el = texteditorRef.current;
    if (!el) return;

    try {
      const restored = restoreSavedSelection();
      if (!restored) {
        el.focus();
      }

      const selection = window.getSelection ? window.getSelection() : null;
      const hasSelection = selection && selection.rangeCount > 0;

      if (!hasSelection) {
        el.insertAdjacentHTML("beforeend", String(html || ""));
        focusOnEndOfText(el);
        syncSendStateFromEl(el);
        return;
      }

      const range = selection.getRangeAt(0);
      const container = range.commonAncestorContainer;
      const containerEl =
        container && container.nodeType === 3
          ? container.parentNode
          : container;

      if (!containerEl || !el.contains(containerEl)) {
        el.insertAdjacentHTML("beforeend", String(html || ""));
        focusOnEndOfText(el);
        syncSendStateFromEl(el);
        return;
      }

      range.deleteContents();

      // Use contextual fragment to keep basic HTML structure (br, b, i, a, etc)
      const frag = range.createContextualFragment(String(html || ""));
      range.insertNode(frag);

      range.collapse(false);
      selection.removeAllRanges();
      selection.addRange(range);
      savedRangeRef.current = range.cloneRange();
      syncSendStateFromEl(el);
    } catch (e) {}
  }

  function sanitizePastedHtml(html) {
    const src = typeof html === "string" ? html : "";
    if (!src) return "";

    const clean = DOMPurify.sanitize(src, {
      ALLOWED_TAGS: [
        "b",
        "strong",
        "i",
        "em",
        "u",
        "s",
        "br",
        "div",
        "p",
        "span",
        "a",
        "ul",
        "ol",
        "li",
        "code",
        "pre",
        "blockquote",
      ],
      ALLOWED_ATTR: [
        "href",
        "target",
        "rel",
        "data-mention",
        "data-userid",
        "data-mention-remove",
      ],
      FORBID_ATTR: ["style", "class", "id"],
    });

    return typeof clean === "string" ? clean : "";
  }

  function typingMessageEvent(event) {
    const el = event && event.target ? event.target : null;
    if (!el) return;

    if (Date.now() - typingTimestamp > 3000) {
      sendTypingEventOnServer();
      setTypingTimestamp(Date.now());
    }

    syncSendStateFromEl(el);
  }

  function syncSendStateFromEl(el) {
    const text = el && el.innerText ? el.innerText.trim() : "";
    if (text.length > 0) {
      setShowPlaceholder(false);
      setCanSend(true);
    } else {
      setShowPlaceholder(true);
      setCanSend(false);
    }
  }

  function escapeHtml(value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  /**
   * Trim only leading/trailing empty lines in contentEditable HTML.
   *
   * Important: keeps empty lines *between* paragraphs intact.
   * This is used right before sending a message to avoid saving/broadcasting
   * messages that start/end with empty paragraphs.
   */
  function trimLeadingTrailingEmptyBlocks(html) {
    const container = document.createElement("div");
    container.innerHTML = String(html || "");

    // Normalize whitespace for "empty" checks (nbsp/zero-width/etc).
    function normalizeText(s) {
      return String(s || "")
        .replace(/\u00a0/g, " ")
        .replace(/\u200b/g, "")
        .trim();
    }

    // Defines what we treat as an "empty line" (removable only at the edges).
    function isEmptyNode(node) {
      if (!node) return true;
      if (node.nodeType === Node.COMMENT_NODE) return true;
      if (node.nodeType === Node.TEXT_NODE) {
        return normalizeText(node.textContent) === "";
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return true;

      const tag = (node.tagName || "").toLowerCase();
      if (tag === "br") return true;

      const text = normalizeText(node.textContent);
      if (text !== "") return false;

      // defensive: treat embedded media as content (shouldn't be present after sanitize)
      if (typeof node.querySelector === "function") {
        if (node.querySelector("img,video,audio,iframe")) return false;
      }

      return true;
    }

    function trimEdges(el) {
      if (!el || !el.childNodes) return;

      // Remove empty nodes from the start, but preserve internal empties.
      while (el.firstChild && isEmptyNode(el.firstChild)) {
        el.removeChild(el.firstChild);
      }
      if (el.firstChild && el.firstChild.nodeType === Node.ELEMENT_NODE) {
        trimEdges(el.firstChild);
        while (el.firstChild && isEmptyNode(el.firstChild)) {
          el.removeChild(el.firstChild);
        }
      }

      // Remove empty nodes from the end, but preserve internal empties.
      while (el.lastChild && isEmptyNode(el.lastChild)) {
        el.removeChild(el.lastChild);
      }
      if (el.lastChild && el.lastChild.nodeType === Node.ELEMENT_NODE) {
        trimEdges(el.lastChild);
        while (el.lastChild && isEmptyNode(el.lastChild)) {
          el.removeChild(el.lastChild);
        }
      }
    }

    trimEdges(container);

    return container.innerHTML;
  }

  function handleEditorClick(e) {
    const el = texteditorRef.current;
    if (!el) return;

    const target = e && e.target ? e.target : null;
    if (!target || !target.getAttribute) return;

    if (target.getAttribute("data-mention-remove") === "1") {
      e.preventDefault();
      e.stopPropagation();

      const chip =
        typeof target.closest === "function"
          ? target.closest('[data-mention="1"]')
          : null;

      if (chip && chip.parentNode) {
        chip.parentNode.removeChild(chip);
        syncSendStateFromEl(el);
        saveSelectionIfInsideEditor();
      }
    }
  }

  function tryDeleteMentionNearCaret(kind) {
    const root = texteditorRef.current;
    if (!root) return false;

    const selection = window.getSelection ? window.getSelection() : null;
    if (!selection || selection.rangeCount === 0) return false;
    const range = selection.getRangeAt(0);
    if (!range || !range.collapsed) return false;

    const startContainer = range.startContainer;
    const startOffset = range.startOffset;

    function isMentionNode(node) {
      return (
        node &&
        node.nodeType === 1 &&
        typeof node.getAttribute === "function" &&
        node.getAttribute("data-mention") === "1"
      );
    }

    let candidate = null;

    if (startContainer && startContainer.nodeType === 3) {
      // Text node
      if (kind === "backspace" && startOffset === 0) {
        candidate = startContainer.previousSibling;
      } else if (
        kind === "delete" &&
        startOffset === startContainer.textContent.length
      ) {
        candidate = startContainer.nextSibling;
      }
    } else if (startContainer && startContainer.nodeType === 1) {
      // Element node
      const cn = startContainer.childNodes || [];
      if (kind === "backspace" && startOffset > 0) {
        candidate = cn[startOffset - 1];
      } else if (kind === "delete" && startOffset < cn.length) {
        candidate = cn[startOffset];
      }
    }

    if (!isMentionNode(candidate)) return false;

    try {
      const parent = candidate.parentNode;
      if (parent) parent.removeChild(candidate);
      syncSendStateFromEl(root);
      saveSelectionIfInsideEditor();
      return true;
    } catch (e) {
      return false;
    }
  }

  function handleMicClick() {
    if (isSending) return;
    setOptionalUserPopover(false);
    setEmojiPickerOpen(false);
    setStickerPickerOpen(false);
    setMicLeaving(true);
    setTimeout(function () {
      setMicLeaving(false);
    }, 180);
    void voiceRecorder.start();
  }

  async function handleVoiceStop() {
    const result = await voiceRecorder.stop();
    if (!result) return;
    setSendingVoice(true);
    try {
      if (typeof sendMessageEvent === "function") {
        await Promise.resolve(sendMessageEvent("", [result.file]));
      }
    } catch (e) {
      if (typeof showSnackbar === "function") {
        showSnackbar(t("messages.meaning.errorFallback", "Couldn’t get an answer. Please try again later."), "error");
      }
    } finally {
      setSendingVoice(false);
    }
  }

  function handleVoiceCancel() {
    voiceRecorder.cancel();
  }

  async function sendMessage(files = [], originalQuality = false) {
    const el = texteditorRef.current;
    if (!el) return;

    if (isSending) return;
    setEmojiPickerOpen(false);

    if (martaMode && !el.innerText.toLowerCase().includes("@marta")) {
      const chip = buildMentionChipHtml({
        safeId: "marta",
        safeName: "Jelly",
        closeTitle: escapeHtml(t("project.task.messages.editor.close", "Close")),
      });
      el.innerHTML = chip + " " + el.innerHTML;
    }

    const rawMessage = el.innerHTML || "";
    const message = trimLeadingTrailingEmptyBlocks(rawMessage).trim();
    const hasText = message.length > 0;
    if (!hasText && files.length === 0) return;

    setIsSending(true);

    try {
      const prepared = files.length === 0 ? [] : await Promise.all(files.map(async ({ file }) => {
        const source = originalQuality ? file : await compressImageForChat(file);
        const dimensions = await readImageDimensions(source);
        return dimensions ? { file: source, ...dimensions } : source;
      }));
      if (!mountedRef.current) return;
      const ok =
        typeof sendMessageEvent === "function"
          ? await Promise.resolve(sendMessageEvent(message, prepared))
          : false;

      if (ok === false) return;

      el.innerHTML = "";
      clearDraft(currentUser && currentUser.id, draftKey);
      if (!mountedRef.current) return;
      setAttachedFiles([]);
      setShowPlaceholder(true);
      setCanSend(false);
      savedRangeRef.current = null;
    } catch (e) {
      if (typeof showSnackbar === "function") {
        showSnackbar(t("messages.meaning.errorFallback", "Couldn’t get an answer. Please try again later."), "error");
      }
    } finally {
      if (mountedRef.current) setIsSending(false);
    }
  }

  function serveTextareaKeyDown(event) {
    if (event.key === "Escape" && optionalUserPopover) {
      event.preventDefault();
      setOptionalUserPopover(false);
      return;
    }

    if (event.key === "Enter" && optionalUserPopover) {
      event.preventDefault();
      const first = filteredOptionalUsers[0];
      if (first) tagUserInMessage(first.id, first.userName);
      return;
    }

    if (event.key === "Backspace") {
      if (tryDeleteMentionNearCaret("backspace")) {
        event.preventDefault();
        return;
      }
    }

    if (event.key === "Delete") {
      if (tryDeleteMentionNearCaret("delete")) {
        event.preventDefault();
        return;
      }
    }

    if (event.key === "Enter") {
      // Shift+Enter: newline inside message
      if (event.shiftKey) return;

      // Ctrl+Enter / Cmd+Enter: do nothing (do not send, do not insert newline)
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        return;
      }

      // Enter: send
      event.preventDefault();
      sendMessage();
    }
  }

  async function checkingForMentions(event) {
    const text = event.target.innerText;

    // Slash commands: detect "/" at word boundary
    const slashMatch = text.match(/(^|\s)\/(\w*)$/);
    // В черновом чате (настоящего чата ещё нет) виджеты и команды недоступны:
    // первое сообщение — обычное, виджет к нему не из чего привязать.
    if (slashMatch && !widgetsDisabled) {
      setSlashQuery(slashMatch[2] || "");
      setSlashPopoverOpen(true);
      setOptionalUserPopover(false);
      return;
    } else {
      setSlashPopoverOpen(false);
    }

    const atMatch = text.match(/(^|\s)@(\S*)$/);
    if (atMatch) {
      const q = atMatch[2] || "";
      setAtQuery(q);
      if (!optionalUserPopover) {
        if (chatType === "task") {
          // Чат задачи: тегать можно любого участника проекта, даже если он
          // ещё не в задаче.
          if (!projectId) return;
          try {
            const rsp = await rest.get(
              taskId
                ? `/load_optional_users/${projectId}/${taskId}`
                : `/load_project_members/${projectId}`,
            );
            const data = rsp && rsp.data ? rsp.data : [];
            setOptionalUsers(data);
          } catch (e) {
            setOptionalUsers([]);
          }
        } else {
          // Остальные чаты (личный, группа, встреча, клиентский): только
          // участники самого чата. Состав уже загружен вместе с чатом.
          const currentUserId = Number(currentUser && currentUser.id) || 0;
          setOptionalUsers(
            (Array.isArray(subscribers) ? subscribers : [])
              .filter((s) => s && s.active !== false && Number(s.userId) !== currentUserId)
              .map((s) => ({ id: Number(s.userId), userName: s.userName, userPic: s.userPic })),
          );
        }
        setOptionalUserPopover(true);
      }
    } else {
      setOptionalUserPopover(false);
    }
  }

  function handleSlashSelect(cmd) {
    setSlashPopoverOpen(false);

    // Remove the "/command" text from the editor
    const el = texteditorRef.current;
    if (el) {
      const text = el.innerText || "";
      const cleaned = text.replace(/(^|\s)\/\w*$/, (m, leading) => leading);
      el.innerText = cleaned.trimEnd();
      syncSendStateFromEl(el);
      if (cleaned.trim().length === 0) {
        setShowPlaceholder(true);
        setCanSend(false);
      }
      focusOnEndOfText(el);
    }

    if (typeof onSlashCommand === "function") {
      onSlashCommand(cmd);
    }
  }

  function openSlashCommandMenu() {
    const el = texteditorRef.current;
    if (!el) return;

    setOptionalUserPopover(false);
    setEmojiPickerOpen(false);
    setStickerPickerOpen(false);

    const text = el.innerText || "";
    const slashMatch = text.match(/(^|\s)\/(\w*)$/);

    el.focus();
    focusOnEndOfText(el);

    if (slashMatch) {
      setSlashQuery(slashMatch[2] || "");
      setSlashPopoverOpen(true);
      return;
    }

    const prefix = text.length > 0 && !/\s$/.test(text) ? " " : "";
    insertPlainTextAtCursor(prefix + "/");
    setSlashQuery("");
    setSlashPopoverOpen(true);
  }

  function tagUserInMessage(userId, userName) {
    setOptionalUserPopover(false);

    const el = texteditorRef.current;
    if (!el) return;

    const safeName = escapeHtml(userName || "");
    const safeId = escapeHtml(userId);
    const mention_chip = buildMentionChipHtml({
      safeId: safeId,
      safeName: safeName,
      closeTitle: escapeHtml(t("project.task.messages.editor.close", "Close")),
    });

    // Remove @query from end of innerHTML and replace with chip
    el.innerHTML = el.innerHTML.replace(/@\S*$/, "") + mention_chip;
    syncSendStateFromEl(el);
    focusOnEndOfText(el);
  }

  function closeHelperAndClear() {
    closeMessageHelper();
    const el = texteditorRef.current;
    if (el) el.innerHTML = "";
    clearDraft(currentUser && currentUser.id, draftKey);
    setAttachedFiles([]);
    setShowPlaceholder(true);
    setCanSend(false);
  }

  function addAttachedFiles(files) {
    if (isSending || isEditingMessage || voiceActive) return;
    const validFiles = files.filter(function (file) {
      return !isUnsupportedPhoto(file);
    });
    if (validFiles.length !== files.length && typeof showSnackbar === "function") {
      showSnackbar(
        t(
          "messenger.chatComposer.errors.unsupportedPhotoFormat",
          "Unsupported photo format. Use JPEG, PNG, GIF, WebP, HEIC, or HEIF.",
        ),
        "error",
      );
    }
    if (validFiles.length === 0) return;

    const added = validFiles.map((file) => ({ id: nextAttachmentIdRef.current++, file }));
    setAttachedFiles((prev) => prev.concat(added));
    setOptionalUserPopover(false);
    setEmojiPickerOpen(false);
    setStickerPickerOpen(false);
    setSlashPopoverOpen(false);
  }

  function updateAttachmentCaption(html) {
    const editor = texteditorRef.current;
    if (!editor) return;
    editor.innerHTML = html;
    savedRangeRef.current = null;
    syncSendStateFromEl(editor);
    persistDraftFromEditor(editor);
  }

  function handleFilePickChange(e) {
    const files =
      e && e.target && e.target.files ? Array.from(e.target.files) : [];
    if (!files || files.length === 0) return;
    addAttachedFiles(files);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function eventHasFiles(event) {
    const dataTransfer = event && event.dataTransfer;
    if (!dataTransfer) return false;
    if (dataTransfer.files && dataTransfer.files.length > 0) return true;
    return Boolean(
      dataTransfer.types &&
        Array.from(dataTransfer.types).some(function (type) {
          return type === "Files";
        }),
    );
  }

  function handleFileDragEnter(event) {
    if (!eventHasFiles(event)) return;
    event.preventDefault();
    event.stopPropagation();
    if (isSending) return;
    fileDragDepthRef.current += 1;
    setFileOverContainer(true);
  }

  function handleFileDragOver(event) {
    if (!eventHasFiles(event)) return;
    event.preventDefault();
    event.stopPropagation();
    if (isSending) return;
    event.dataTransfer.dropEffect = "copy";
    setFileOverContainer(true);
  }

  function handleFileDragLeave(event) {
    if (!eventHasFiles(event)) return;
    event.preventDefault();
    event.stopPropagation();
    if (isSending) return;
    fileDragDepthRef.current = Math.max(0, fileDragDepthRef.current - 1);
    if (fileDragDepthRef.current === 0) setFileOverContainer(false);
  }

  function handleFileDrop(event) {
    if (!eventHasFiles(event)) return;
    event.preventDefault();
    event.stopPropagation();
    fileDragDepthRef.current = 0;
    setFileOverContainer(false);
    if (isSending) return;

    const files = Array.from(event.dataTransfer.files || []);
    if (files.length === 0) return;
    addAttachedFiles(files);
  }

  useEffect(() => {
    if (!emojiPickerOpen) return;

    function onDocMouseDown(e) {
      const target = e && e.target ? e.target : null;
      if (!target) return;

      if (
        emojiPopoverRef.current &&
        typeof emojiPopoverRef.current.contains === "function" &&
        emojiPopoverRef.current.contains(target)
      ) {
        return;
      }

      if (
        emojiButtonRef.current &&
        typeof emojiButtonRef.current.contains === "function" &&
        emojiButtonRef.current.contains(target)
      ) {
        return;
      }

      setEmojiPickerOpen(false);
    }

    function onKeyDown(e) {
      if (e && e.key === "Escape") setEmojiPickerOpen(false);
    }

    document.addEventListener("mousedown", onDocMouseDown, true);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocMouseDown, true);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [emojiPickerOpen]);

  useEffect(() => {
    if (!stickerPickerOpen) return;

    function onDocMouseDown(e) {
      const target = e && e.target ? e.target : null;
      if (!target) return;

      if (
        stickerPopoverRef.current &&
        typeof stickerPopoverRef.current.contains === "function" &&
        stickerPopoverRef.current.contains(target)
      ) {
        return;
      }

      if (
        stickerButtonRef.current &&
        typeof stickerButtonRef.current.contains === "function" &&
        stickerButtonRef.current.contains(target)
      ) {
        return;
      }

      setStickerPickerOpen(false);
    }

    function onKeyDown(e) {
      if (e && e.key === "Escape") setStickerPickerOpen(false);
    }

    document.addEventListener("mousedown", onDocMouseDown, true);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocMouseDown, true);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [stickerPickerOpen]);

  async function sendSticker(sticker) {
    if (isSending || !sticker) return;
    setStickerPickerOpen(false);

    const meta = {
      kind: "sticker",
      pack: sticker.pack,
      name: sticker.name,
      file: sticker.file,
    };

    if (typeof sendMessageEvent !== "function") return;
    setIsSending(true);
    try {
      await Promise.resolve(sendMessageEvent("", [meta]));
    } catch (e) {
      if (typeof showSnackbar === "function") {
        showSnackbar(t("messages.meaning.errorFallback", "Couldn’t get an answer. Please try again later."), "error");
      }
    } finally {
      setIsSending(false);
    }
  }

  function StickerButtonIcon() {
    return (
      <svg
        viewBox="0 0 24 24"
        className="h-5 w-5"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <path
          d="M21.2424 13.7083L13.7083 21.2424C13.6419 21.3087 13.5725 21.3718 13.5004 21.431C13.448 21.4741 13.3943 21.5151 13.3392 21.554C12.9462 21.8314 12.4858 22 12 22C12 21.4484 12 20.9513 12.003 20.5C12.0153 18.6662 12.0776 17.5889 12.3928 16.688C13.0964 14.6773 14.6773 13.0964 16.688 12.3928C17.5889 12.0776 18.6662 12.0153 20.5 12.003C20.9513 12 21.4484 12 22 12C22 12.4858 21.8314 12.9462 21.554 13.3392C21.5151 13.3943 21.4741 13.448 21.431 13.5004C21.3718 13.5725 21.3087 13.6419 21.2424 13.7083Z"
          fill="currentColor"
        />
        <path
          d="M12 2C17.5228 2 22 6.47715 22 12C21.4484 12 20.9513 12 20.5 12.003C18.6662 12.0153 17.5889 12.0776 16.688 12.3928C14.6773 13.0964 13.0964 14.6773 12.3928 16.688C12.0776 17.5889 12.0153 18.6662 12.003 20.5C12 20.9513 12 21.4484 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2Z"
          fill="currentColor"
          opacity="0.28"
        />
      </svg>
    );
  }

  return (
    <div className="space-y-2">
      {/* Helper (reply/edit) */}
      {messageHelperProps && messageHelperProps.action !== "" ? (
        <div className="flex items-start gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2 dark:border-gray-700 dark:bg-gray-900 transition-colors duration-200">
          <div className="shrink-0 pt-0.5">
            {messageHelperProps.action === "answer" ? (
              <MdQuestionAnswer className="h-5 w-5 text-gray-500 dark:text-slate-300" />
            ) : (
              <MdEdit className="h-5 w-5 text-gray-500 dark:text-slate-300" />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="text-xs text-gray-500 dark:text-slate-400">
              {messageHelperProps.action === "answer"
                ? t("project.task.messages.editor.answer", "Reply to:")
                : t("project.task.messages.editor.edit", "Editing:")}
            </div>
            <div className="text-sm text-gray-900 dark:text-gray-300 break-words line-clamp-2">
              {stripHtml(messageHelperProps.quoteText)}
            </div>
          </div>

          <button
            type="button"
            className="cursor-pointer inline-flex h-7 w-7 items-center justify-center rounded-md border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 active:scale-[0.97] dark:border-gray-700 dark:bg-gray-900 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors duration-200"
            onClick={closeHelperAndClear}
            title={t("project.task.messages.editor.close", "Close")}
          >
            <MdClose className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {/* Place for optionalUserPopover */}
      {optionalUserPopover ? (
        <div className="rounded-xl border border-gray-200 bg-white px-3 py-2 dark:border-gray-700 dark:bg-gray-900 transition-colors duration-200">
          <div className="max-h-[300px] overflow-auto -mx-2 px-2 py-1">
            {filteredOptionalUsers.length === 0 ? (
              <div className="px-2 py-3 text-sm text-gray-400 dark:text-slate-500 text-center">
                Никого не найдено
              </div>
            ) : filteredOptionalUsers.map((user) => (
              <button
                key={user.id}
                type="button"
                className={
                  "cursor-pointer flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors duration-150 " +
                  (user.isMarta
                    ? "hover:bg-indigo-50 dark:hover:bg-indigo-900/30"
                    : "hover:bg-gray-50 dark:hover:bg-slate-800")
                }
                onClick={() => tagUserInMessage(user.id, user.userName)}
              >
                {user.isMarta ? (
                  <img
                    src="/images/jelly.png"
                    alt=""
                    className="h-6 w-6 shrink-0 rounded-full object-cover"
                  />
                ) : (
                  <div
                    className="h-6 w-6 shrink-0 rounded-full bg-cover bg-center border border-gray-200 dark:border-gray-700"
                    style={{ backgroundImage: `url(${user.userPic})` }}
                  />
                )}
                <span className={
                  "truncate text-sm " +
                  (user.isMarta
                    ? "font-medium text-indigo-700 dark:text-indigo-300"
                    : "text-gray-900 dark:text-gray-300")
                }>
                  {user.userName}
                  {user.isMarta && (
                    <span className="ml-1.5 text-xs font-normal text-indigo-400 dark:text-indigo-500">
                      ИИ-агент
                    </span>
                  )}
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {attachedFiles.length > 0 && (
        <MediaSendPreview
          files={attachedFiles}
          sending={isSending}
          captionHtml={texteditorRef.current?.innerHTML || ""}
          onCaptionChange={updateAttachmentCaption}
          onAdd={addAttachedFiles}
          onRemove={(id) => setAttachedFiles((prev) => prev.filter((item) => item.id !== id))}
          onReplace={(id, file) => setAttachedFiles((prev) => prev.map((item) => item.id === id ? { id, file } : item))}
          onClose={() => setAttachedFiles([])}
          onSend={(originalQuality) => void sendMessage(attachedFiles, originalQuality)}
        />
      )}

      {/* Editor */}
      <div
        className="relative rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-900 transition-colors duration-200"
        onDragEnter={handleFileDragEnter}
        onDragOver={handleFileDragOver}
        onDragLeave={handleFileDragLeave}
        onDrop={handleFileDrop}
      >
        {fileOverContainer ? (
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-2xl border-2 border-dashed border-indigo-500 bg-indigo-50/70 text-sm font-medium text-indigo-700 dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-indigo-200">
            {t("project.files.dropzone.hint", "Drag files here")}
          </div>
        ) : null}

        {emojiPickerOpen ? (
          <div
            ref={emojiPopoverRef}
            className="absolute left-2 bottom-[58px] z-30"
            style={{ maxWidth: "calc(100vw - 1rem)" }}
          >
            <EmojiPicker
              onEmojiClick={function (emojiData) {
                const emoji =
                  emojiData && typeof emojiData.emoji === "string"
                    ? emojiData.emoji
                    : "";
                if (!emoji) return;
                insertPlainTextAtCursor(emoji);
                setEmojiPickerOpen(false);
              }}
              height={500}
              width={320}
              theme={realTheme === "dark" ? "dark" : "light"}
            />
          </div>
        ) : null}

        {stickerPickerOpen ? (
          <div
            ref={stickerPopoverRef}
            className="absolute left-2 bottom-[58px] z-30"
            style={{ maxWidth: "calc(100vw - 1rem)" }}
          >
            <StickerPicker
              theme={realTheme === "dark" ? "dark" : "light"}
              onPick={sendSticker}
            />
          </div>
        ) : null}

        {/* Slash command popover: поверх чата, не сдвигает его */}
        <AnimatePresence>
          {slashPopoverOpen ? (
            <motion.div
              key="slash-popover"
              className="absolute left-0 bottom-full z-40 mb-2 max-w-full"
              initial={{ opacity: 0, y: 8, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.97 }}
              transition={{ duration: 0.16, ease: "easeOut" }}
              style={{ transformOrigin: "bottom left" }}
            >
              <SlashCommandPopover
                query={slashQuery}
                onSelect={handleSlashSelect}
                onConfig={(cmd) => {
                  setSlashPopoverOpen(false);
                  if (typeof onConfigCommand === "function") onConfigCommand(cmd);
                }}
                onClose={() => setSlashPopoverOpen(false)}
                isTaskChat={Boolean(taskId)}
                activeIntegrations={activeIntegrations}
              />
            </motion.div>
          ) : null}
        </AnimatePresence>

        <div
          contentEditable={!voiceActive}
          className="min-h-[60px] max-h-[260px] overflow-y-auto w-full px-3 py-2 text-base text-gray-900 outline-none dark:text-gray-300 overscroll-contain"
          style={{
            WebkitOverflowScrolling: "touch",
            overscrollBehavior: "contain",
          }}
          onInput={(e) => {
            typingMessageEvent(e);
            checkingForMentions(e);
            saveSelectionIfInsideEditor();
          }}
          ref={texteditorRef}
          onClick={handleEditorClick}
          onKeyDown={serveTextareaKeyDown}
          onKeyUp={saveSelectionIfInsideEditor}
          onMouseUp={saveSelectionIfInsideEditor}
          onFocus={saveSelectionIfInsideEditor}
          onPaste={(event) => {
            event.preventDefault();
            const files = Array.from(event.clipboardData?.files || []);
            if (files.length && !isEditingMessage) {
              addAttachedFiles(files);
              return;
            }
            const html =
              event && event.clipboardData
                ? event.clipboardData.getData("text/html")
                : "";
            const text =
              event && event.clipboardData
                ? event.clipboardData.getData("text/plain")
                : "";

            const cleanHtml = sanitizePastedHtml(html);
            if (cleanHtml) {
              insertHtmlAtCursor(cleanHtml);
              return;
            }

            insertPlainTextAtCursor(text);
          }}
        />

        {showPlaceholder ? (
          <span className="pointer-events-none absolute left-3 top-2.5 text-sm text-gray-400 dark:text-slate-500">
            {t("project.task.messages.placeholder", "Write a message...")}
          </span>
        ) : null}
        {voiceActive ? (
          // Пока идёт запись голосового — меняется только эта строка (сам
          // textbox выше остаётся на месте, только неактивен), а не вся
          // карточка целиком — см. native ChatComposer.tsx.
          <div className="h-12 px-2 pb-1">
            <SoundBar
              state={sendingVoice ? "sending" : voiceRecorder.state}
              durationMs={voiceRecorder.durationMs}
              level={voiceRecorder.level}
              onStop={handleVoiceStop}
              onCancel={handleVoiceCancel}
            />
          </div>
        ) : (
        <div className="flex h-12 items-center justify-between gap-2 px-2 pb-1">
        <div className="flex min-w-0 items-center gap-2">
          <button
            ref={emojiButtonRef}
            type="button"
            className="inline-flex items-center justify-center rounded-2xl px-2.5 py-1.5 text-sm font-medium shadow active:scale-[0.99] transition-colors duration-150 cursor-pointer bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-gray-800 dark:text-slate-300 dark:hover:bg-slate-700"
            onMouseDown={function (e) {
              e.preventDefault();
              saveSelectionIfInsideEditor();
            }}
            onClick={function () {
              setEmojiPickerOpen(function (v) {
                const next = !v;
                if (next) {
                  setOptionalUserPopover(false);
                  setStickerPickerOpen(false);
                }
                return next;
              });
            }}
            title={t("messenger.chatComposer.actions.emoji", "Emoji")}
            aria-label={t("messenger.chatComposer.actions.emoji", "Emoji")}
            disabled={isSending}
          >
            <MdEmojiEmotions className="h-5 w-5" />
          </button>

          <button
            ref={stickerButtonRef}
            type="button"
            className="inline-flex items-center justify-center rounded-2xl px-2.5 py-1.5 text-sm font-medium shadow active:scale-[0.99] transition-colors duration-150 cursor-pointer bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-gray-800 dark:text-slate-300 dark:hover:bg-slate-700"
            onMouseDown={function (e) {
              e.preventDefault();
            }}
            onClick={function () {
              setStickerPickerOpen(function (v) {
                const next = !v;
                if (next) {
                  setOptionalUserPopover(false);
                  setEmojiPickerOpen(false);
                }
                return next;
              });
            }}
            title={t("messenger.chatComposer.actions.stickers", "Stickers")}
            aria-label={t("messenger.chatComposer.actions.stickers", "Stickers")}
            disabled={isSending}
          >
            <StickerButtonIcon />
          </button>

          <input
            type="file"
            className="hidden"
            multiple
            ref={fileInputRef}
            onChange={handleFilePickChange}
          />
          <button
            type="button"
            className="inline-flex items-center justify-center rounded-2xl px-2.5 py-1.5 text-sm font-medium shadow active:scale-[0.99] transition-colors duration-150 cursor-pointer bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-gray-800 dark:text-slate-300 dark:hover:bg-slate-700"
            onClick={function () {
              if (fileInputRef.current) fileInputRef.current.click();
            }}
            title={t("messenger.chatComposer.actions.attachFile", "Attach file")}
            disabled={isSending || isEditingMessage}
          >
            <MdAttachFile className="h-5 w-5" />
          </button>

          {widgetsDisabled ? null : (
            <PowerButton
              onClick={openSlashCommandMenu}
              title={t("messenger.chatComposer.actions.commands", "Commands")}
              disabled={isSending}
            />
          )}

          {/* @M button hidden temporarily */}

          {/* Typing mesage: прыгающие точки + имя, без слова "печатает" —
              как в native ChatComposer.tsx. */}
          {typingProps && typingProps.show ? (
            <div className="flex min-w-0 max-w-[180px] items-center gap-1.5 text-xs text-gray-400 dark:text-slate-500">
              <span className="flex items-center gap-0.5">
                <span
                  className="h-1 w-1 animate-bounce rounded-full bg-gray-400 dark:bg-slate-500"
                  style={{ animationDelay: "0ms" }}
                />
                <span
                  className="h-1 w-1 animate-bounce rounded-full bg-gray-400 dark:bg-slate-500"
                  style={{ animationDelay: "150ms" }}
                />
                <span
                  className="h-1 w-1 animate-bounce rounded-full bg-gray-400 dark:bg-slate-500"
                  style={{ animationDelay: "300ms" }}
                />
              </span>
              <span className="truncate">{typingProps.name}</span>
            </div>
          ) : null}
        </div>

        {/* Send button */}
        <div className="flex shrink-0 items-center gap-2">
          <AnimatePresence initial={false} mode="popLayout">
            {showMicButton ? (
              micLeaving ? null : (
              <motion.button
                key="mic"
                initial={{ opacity: 0, scale: 0 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0 }}
                transition={{ duration: 0.18, ease: "easeOut" }}
                type="button"
                disabled={isSending}
                className="inline-flex items-center justify-center h-9 w-9 shrink-0 rounded-full text-sm font-medium shadow-md active:scale-[0.99] transition-colors duration-150 cursor-pointer bg-indigo-600 text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                onClick={handleMicClick}
                title={t("messenger.chatComposer.actions.voiceRecording", "Voice recording")}
                aria-label={t("messenger.chatComposer.actions.voiceRecording", "Voice recording")}
              >
                <MdMic className="h-[18px] w-[18px]" />
              </motion.button>
              )
            ) : (
              <motion.button
                key="send"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ duration: 0.18, ease: "easeOut" }}
                type="button"
                disabled={!canSend || isSending}
                className={
                  "inline-flex items-center justify-center h-9 w-9 shrink-0 rounded-full text-sm font-medium shadow-md active:scale-[0.99] transition-colors duration-150 " +
                  (canSend
                    ? "cursor-pointer bg-indigo-600 text-white hover:bg-indigo-700"
                    : "cursor-not-allowed bg-gray-200 text-gray-400 dark:bg-gray-800 dark:text-slate-500")
                }
                onClick={() => void sendMessage()}
                title={t("project.task.messages.send.title", "Send (Ctrl/⌘+Enter)")}
                aria-label={t("project.task.messages.send.title", "Send (Ctrl/⌘+Enter)")}
              >
                <MdSend className="h-5 w-5" />
              </motion.button>
            )}
          </AnimatePresence>
        </div>
        </div>
        )}
      </div>

    </div>
  );
}
