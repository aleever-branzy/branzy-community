import React, {
  forwardRef,
  useContext,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  useLayoutEffect,
  useMemo,
} from "react";
import { useNavigate } from "react-router-dom";
import { stripHtml } from "../UsefullFunctions";
import ChatComposer from "./ChatComposer";
import MessageBubbleItem from "./MessageBubbleItem";
import { useTranslation } from "react-i18next";
import ModalView from "../Components/ModalView";
import ContextMenu from "../Components/ContextMenu";
import ChatPickerModal from "../Components/ChatPickerModal";
import { ArrowDownCircleIcon } from "@heroicons/react/24/outline";
import rest from "../http/axios";
import useSocketEvent from "../socket/useSocketEvent";
import BasicContext from "../Context/BasicContext";
import { motion } from "framer-motion";
import { formatChatDay } from "../Components/CompactDateTime";

// Целевая логика автоскролла в чатах:
// Первое открытие чата → скролл вниз один раз.
// Подгрузка старых сообщений вверх → чат не прыгает вниз, позиция восстанавливается (остаёшься на том же месте).
// Новые сообщения:
// если пользователь внизу → автоскролл вниз
// если пользователь читает историю (не внизу) → никакого автоскролла, показываем кнопку “вниз”.
// Моё сообщение (локальная отправка) → всегда скролл вниз (это ожидаемо UX’ом).
// Редактирование сообщения не должно влиять на скролл.

function copyTextToClipboardSafe(text) {
  const value = String(text || "");
  if (!value) return Promise.resolve(false);

  if (
    typeof navigator !== "undefined" &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === "function"
  ) {
    return navigator.clipboard
      .writeText(value)
      .then(() => true)
      .catch(() => false);
  }

  if (typeof document === "undefined") return Promise.resolve(false);

  try {
    const ta = document.createElement("textarea");
    ta.value = value;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    ta.style.pointerEvents = "none";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return Promise.resolve(Boolean(ok));
  } catch (e) {
    return Promise.resolve(false);
  }
}

function formatMessageDay(item) {
  if (!item || typeof item.createdAt !== "string") return "";
  return formatChatDay(item.createdAt);
}

const ChatPanel = forwardRef(function ChatPanel(props, ref) {
  const {
    chatId,
    draftKey,
    taskId,
    chatType,
    projectId,
    isMobile = false,
    taskMeta,
    messages,
    socket,
    currentUser,
    onPressAvatar,
    onSend,
    onEdit,
    onDelete,
    onDeleteOptimistic,
    onTyping,
    onRequestOlder,
    hasMoreOlder = false,
    loadingOlder = false,
    isArchived = false,
    translateTo = null,
    onRetryTranslation,
    onRetryOutgoing,
  } = props;

  const { t } = useTranslation();
  const navigate = useNavigate();
  const basicCtx = useContext(BasicContext);
  const showSnackbar =
    basicCtx && typeof basicCtx.showSnackbar === "function"
      ? basicCtx.showSnackbar
      : null;

  const handEmoji = ["👍", "👌", "👆", "🤝", "🙏"];
  const smileEmoji = ["😃", "🤣", "😊", "🤩", "🤪"];

  const [isContextMenuOpen, setIsContextMenuOpen] = useState(false);
  const [contextMenuAnchor, setContextMenuAnchor] = useState(null);

  const [contextActiveMessage, setContextActiveMessage] = useState({});
  // Пересылка: сообщение фиксируем в момент выбора пункта меню — контекстное
  // закрывается и сбрасывает contextActiveMessage.
  const [forwardMessageId, setForwardMessageId] = useState(null);
  const [forwardRecipients, setForwardRecipients] = useState(() => new Map());
  const [forwarding, setForwarding] = useState(false);
  const forwardOperationIdRef = useRef("");
  const [messageHelperProps, setMessageHelperProps] = useState({
    action: "",
    quoteId: 0,
    quoteText: "",
    quoteName: "",
  });

  const [typingProps, setTypingProps] = useState({ show: false, name: "" });
  const [flashMessageId, setFlashMessageId] = useState(null);
  const flashTimerRef = useRef(null);

  useEffect(() => {
    // Reply/edit state belongs to the previous chat and must not leak into the
    // composer when the user switches chats.
    setMessageHelperProps({
      action: "",
      quoteId: 0,
      quoteText: "",
      quoteName: "",
    });
  }, [draftKey]);

  const [waitingTimer, setWaitingTimer] = useState(null);
  const [showScrollDown, setShowScrollDown] = useState(false);
  const visibleMessages = useMemo(() => {
    const list = Array.isArray(messages) ? messages : [];
    return list.filter((m) => !(m && m.deleted));
  }, [messages]);

  const [chatPanelWidth, setChatPanelWidth] = useState(null);

  // -----------------------
  // SMART AUTOSCROLL REFS
  // -----------------------
  const listRef = useRef(null);
  const contentRef = useRef(null);
  const scrollFrameRef = useRef(null);
  const userScrollRef = useRef(false);
  const scrollIdleTimerRef = useRef(null);
  const olderOptionsRef = useRef(null);
  olderOptionsRef.current = { onRequestOlder, hasMoreOlder, loadingOlder }; // это ссылка на контейнер, который скролим функциями
  const isAtBottomRef = useRef(true); // можно ли автоскроллить вниз при новых сообщениях или пользователь читает историю и нельзя его дергать
  const prevMessagesLenRef = useRef(0); // отличать edit от нового сообщения
  const didInitialScrollRef = useRef(false); // один раз при первом открытии чата выполнить скролл вниз.
  const restoreScrollRef = useRef(null); // хранит данные, чтобы восстановить позицию скролла при подгрузке старых сообщений
  const localSendRef = useRef(false); // отметить, что новое сообщение добавилось из локальной отправки, и тогда можно скроллить вниз.
  // дополнительные refs чтобы отличать prepend/append/edit
  const prevFirstMsgIdRef = useRef(null);
  const prevLastMsgIdRef = useRef(null);

  const isTouchDevice =
    typeof window !== "undefined" &&
    ("ontouchstart" in window ||
      (navigator && typeof navigator.maxTouchPoints === "number"
        ? navigator.maxTouchPoints > 0
        : false));


  useLayoutEffect(() => {
    const el = listRef.current;
    if (!el) return;

    function updateWidth() {
      const w = Math.round(el.getBoundingClientRect().width || 0);
      if (!w) return;
      setChatPanelWidth((prev) => (prev === w ? prev : w));
    }

    updateWidth();

    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(() => updateWidth());
      ro.observe(el);
      return () => ro.disconnect();
    }

    window.addEventListener("resize", updateWidth);
    return () => window.removeEventListener("resize", updateWidth);
  }, []);

  // -----------------------
  // SMART AUTOSCROLL HELPERS
  // -----------------------
  function checkIsAtBottom() {
    const el = listRef.current;
    if (!el) return true;

    const threshold = 80;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    return distanceFromBottom <= threshold;
  }

  function cancelScheduledScroll() {
    if (scrollFrameRef.current != null) cancelAnimationFrame(scrollFrameRef.current);
    scrollFrameRef.current = null;
  }

  function scrollToBottomInstant() {
    const el = listRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }

  function scheduleBottom() {
    cancelScheduledScroll();
    scrollFrameRef.current = requestAnimationFrame(() => {
      scrollFrameRef.current = null;
      if (isAtBottomRef.current && !userScrollRef.current) scrollToBottomInstant();
    });
  }

  function scrollToBottomSmooth() {
    userScrollRef.current = false;
    isAtBottomRef.current = true;
    setShowScrollDown(false);
    scheduleBottom();
  }

  function scrollToBottomAfterPaint() {
    scheduleBottom();
  }

  function captureVisibleAnchor(el) {
    const top = el.getBoundingClientRect().top;
    const row = Array.from(el.querySelectorAll('[data-scroll-key]'))
      .find((node) => node.getBoundingClientRect().bottom > top);
    return row ? { key: row.dataset.scrollKey, top: row.getBoundingClientRect().top - top } : null;
  }

  function highlightAndScrollToMessage(messageId) {
    if (!messageId || !listRef.current) return false;
    const el = listRef.current.querySelector('[data-message-id="' + String(messageId) + '"]');
    if (!el) return false;
    cancelScheduledScroll();
    isAtBottomRef.current = false;
    setShowScrollDown(true);
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    setFlashMessageId(String(messageId));
    flashTimerRef.current = setTimeout(function () {
      setFlashMessageId(null);
      flashTimerRef.current = null;
    }, 2000);
    return true;
  }

  function scrollToMessage(messageId) {
    highlightAndScrollToMessage(messageId);
  }

  // Прыжок к сообщению из результатов поиска по переписке чата. В отличие от
  // тапа по цитате (scrollToMessage выше), целевое сообщение почти всегда
  // старше уже подгруженной страницы — донакапливаем историю тем же
  // onRequestOlder, что и обычный infinite-scroll, пока не найдём его в DOM
  // или не упрёмся в конец/лимит попыток.
  const JUMP_MAX_ATTEMPTS = 8;
  const pendingJumpRef = useRef(null); // { messageId, attempts }

  function jumpToMessage(messageId) {
    const targetId = messageId ? String(messageId) : "";
    if (!targetId) return;
    if (highlightAndScrollToMessage(targetId)) {
      pendingJumpRef.current = null;
      return;
    }
    if (!hasMoreOlder || typeof onRequestOlder !== "function") return;
    pendingJumpRef.current = { messageId: targetId, attempts: 0 };
    onRequestOlder();
  }

  useEffect(function () {
    const pending = pendingJumpRef.current;
    if (!pending || loadingOlder) return;
    if (highlightAndScrollToMessage(pending.messageId)) {
      pendingJumpRef.current = null;
      return;
    }
    if (!hasMoreOlder || pending.attempts >= JUMP_MAX_ATTEMPTS) {
      pendingJumpRef.current = null;
      return;
    }
    pendingJumpRef.current = { ...pending, attempts: pending.attempts + 1 };
    if (typeof onRequestOlder === "function") onRequestOlder();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages, loadingOlder, hasMoreOlder]);

  useImperativeHandle(ref, () => ({ jumpToMessage }));

  // -----------------------
  // RESET SCROLL LOGIC on task change
  // -----------------------
  useEffect(() => {
    didInitialScrollRef.current = false;
    restoreScrollRef.current = null;
    prevMessagesLenRef.current = 0;
    prevFirstMsgIdRef.current = null;
    prevLastMsgIdRef.current = null;
    isAtBottomRef.current = true;
    setShowScrollDown(false);
  }, [chatId]);

  // -----------------------
  // Track user scroll position + request older
  // -----------------------
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    function settleUserScroll() {
      userScrollRef.current = false;
      if (didInitialScrollRef.current && isAtBottomRef.current) scheduleBottom();
    }
    function onIntent(event) {
      userScrollRef.current = true;
      cancelScheduledScroll();
      if ((event.type === "wheel" && event.deltaY < 0) ||
          (event.type === "keydown" && ["ArrowUp", "PageUp", "Home"].includes(event.key))) {
        isAtBottomRef.current = false;
      }
      if (scrollIdleTimerRef.current) clearTimeout(scrollIdleTimerRef.current);
      scrollIdleTimerRef.current = setTimeout(settleUserScroll, 200);
    }
    function onScroll() {
      if (userScrollRef.current) {
        isAtBottomRef.current = checkIsAtBottom();
        setShowScrollDown(!isAtBottomRef.current);
        if (scrollIdleTimerRef.current) clearTimeout(scrollIdleTimerRef.current);
        scrollIdleTimerRef.current = setTimeout(settleUserScroll, 200);
      }
      if (restoreScrollRef.current && userScrollRef.current) {
        restoreScrollRef.current.anchor = captureVisibleAnchor(el);
      }
      const { onRequestOlder, hasMoreOlder, loadingOlder } = olderOptionsRef.current;
      if (typeof onRequestOlder === "function" && hasMoreOlder && !loadingOlder &&
          el.scrollTop < 80 && !restoreScrollRef.current) {
        restoreScrollRef.current = {
          prevScrollHeight: el.scrollHeight,
          prevScrollTop: el.scrollTop,
          anchor: captureVisibleAnchor(el),
        };
        if (onRequestOlder() === false) restoreScrollRef.current = null;
      }
    }
    el.addEventListener("scroll", onScroll);
    for (const event of ["wheel", "touchstart", "pointerdown", "keydown"]) el.addEventListener(event, onIntent);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => {
      if (didInitialScrollRef.current && isAtBottomRef.current && !userScrollRef.current) scheduleBottom();
    });
    if (observer) {
      observer.observe(el);
      if (contentRef.current) observer.observe(contentRef.current);
    }
    return () => {
      el.removeEventListener("scroll", onScroll);
      for (const event of ["wheel", "touchstart", "pointerdown", "keydown"]) el.removeEventListener(event, onIntent);
      observer?.disconnect();
      cancelScheduledScroll();
      if (scrollIdleTimerRef.current) clearTimeout(scrollIdleTimerRef.current);
      userScrollRef.current = false;
    };
  }, [chatId]);

  useEffect(() => {
    if (!loadingOlder) restoreScrollRef.current = null;
  }, [loadingOlder]);

  // -----------------------
  // Initial scroll down once when messages appear
  // -----------------------
  useEffect(() => {
    const len = messages ? messages.length : 0;
    if (didInitialScrollRef.current) return;
    if (len <= 0) return;

    didInitialScrollRef.current = true;
    isAtBottomRef.current = true;
    setShowScrollDown(false);

    scrollToBottomAfterPaint();

    const first = messages[0];
    const last = messages[len - 1];

    prevMessagesLenRef.current = len;
    prevFirstMsgIdRef.current = first && first.id ? first.id : null;
    prevLastMsgIdRef.current = last && (last.clientId || last.id) ? (last.clientId || last.id) : null;
  }, [messages]);

  // -----------------------
  // Core scroll behavior: prepend older / append new / local send / edit
  // -----------------------
  useLayoutEffect(() => {
    const el = listRef.current;
    if (!el) return;

    const len = messages ? messages.length : 0;
    const prevLen = prevMessagesLenRef.current;

    if (len <= 0) {
      prevMessagesLenRef.current = 0;
      prevFirstMsgIdRef.current = null;
      prevLastMsgIdRef.current = null;
      return;
    }

    const first = messages[0];
    const last = messages[len - 1];

    const firstId = first && first.id ? first.id : null;
    const lastId = last && (last.clientId || last.id) ? (last.clientId || last.id) : null;

    const prevFirstId = prevFirstMsgIdRef.current;
    const prevLastId = prevLastMsgIdRef.current;

    const grew = len > prevLen;
    const sameLen = len === prevLen;

    const prependOlder =
      grew && prevFirstId && firstId && String(firstId) !== String(prevFirstId);

    const appendNew =
      grew && prevLastId && lastId && String(lastId) !== String(prevLastId);

    // 1) PREPEND OLDER: restore scroll position
    if (grew && localSendRef.current) {
      restoreScrollRef.current = null;
      userScrollRef.current = false;
      isAtBottomRef.current = true;
      scheduleBottom();
    } else if (restoreScrollRef.current && prependOlder) {
      const snap = restoreScrollRef.current;
      const anchor = snap.anchor && Array.from(el.querySelectorAll('[data-scroll-key]'))
        .find((node) => node.dataset.scrollKey === snap.anchor.key);
      if (anchor) {
        el.scrollTop += anchor.getBoundingClientRect().top - el.getBoundingClientRect().top - snap.anchor.top;
      } else {
        el.scrollTop = snap.prevScrollTop + el.scrollHeight - snap.prevScrollHeight;
      }
      restoreScrollRef.current = null;
    }
    // 2) LOCAL SEND: always scroll down
    else if (appendNew) {
      if (isAtBottomRef.current) {
        scheduleBottom();
      }
    }
    // 4) EDIT: no scroll changes
    else if (sameLen) {
      // do nothing
    }

    localSendRef.current = false;

    prevMessagesLenRef.current = len;
    prevFirstMsgIdRef.current = firstId;
    prevLastMsgIdRef.current = lastId;
  }, [messages]);

  // -----------------------
  // SOCKET: typing only (UI-level)
  // -----------------------
  useSocketEvent("typing_message", function (data) {
    if (!data) return;
    if (Number(data.chatId) !== Number(chatId)) return;

    setTypingProps({ show: true, name: data.firstName || data.name });

    if (waitingTimer) clearTimeout(waitingTimer);
    setWaitingTimer(
      setTimeout(() => setTypingProps({ show: false, name: "" }), 3000),
    );
  });

  // -----------------------
  // CONTEXT MENU
  // -----------------------
  function showContextMenu(e, item) {
    if (e && typeof e.preventDefault === "function") {
      e.preventDefault();
    }

    setContextActiveMessage(item);

    const pt = (e.touches && e.touches[0]) || e.nativeEvent || e;
    const X = pt.clientX || 0;
    const Y = pt.clientY || 0;

    setContextMenuAnchor({ x: X, y: Y });
    setIsContextMenuOpen(true);
  }

  function hideContextMenu() {
    setContextActiveMessage({});
    setContextMenuAnchor(null);
    setIsContextMenuOpen(false);
  }

  function beginForward(messageId) {
    forwardOperationIdRef.current =
      (window.crypto && window.crypto.randomUUID
        ? window.crypto.randomUUID()
        : String(Date.now()) + Math.random().toString(36).slice(2)
      ).replace(/-/g, "").slice(0, 32);
    setForwardRecipients(new Map());
    setForwardMessageId(messageId);
  }

  function toggleForwardRecipient(item) {
    if (!item || !item.chatId) return;
    const id = Number(item.chatId);
    setForwardRecipients(function (prev) {
      const next = new Map(prev);
      if (next.has(id)) next.delete(id);
      else next.set(id, item);
      return next;
    });
  }

  function cancelForward() {
    if (forwarding) return;
    setForwardMessageId(null);
    setForwardRecipients(new Map());
  }

  async function sendForward() {
    if (forwarding) return;
    const messageId = forwardMessageId;
    const recipients = Array.from(forwardRecipients.keys());
    setForwardMessageId(null);
    if (!messageId || recipients.length === 0) return;
    setForwarding(true);
    const results = await Promise.allSettled(
      recipients.map(async function (destinationId) {
        // operationId делает повтор идемпотентным на сервере.
        await rest.post("/forward_messages", {
          chatId: destinationId,
          sourceChatId: chatId,
          messageIds: [messageId],
          operationId: forwardOperationIdRef.current + "-" + destinationId,
        });
      }),
    );
    setForwarding(false);
    if (showSnackbar) {
      const failed = results.filter((r) => r.status === "rejected").length;
      if (failed) {
        showSnackbar(
          t("project.task.messages.forwardError", "Unable to forward message"),
          "warning",
        );
      } else {
        showSnackbar(t("project.task.messages.forwarded", "Message forwarded"), "success");
      }
    }
  }

  function getDisplayedMessageText(m) {
    return m && typeof m.message === "string" ? m.message : "";
  }

  const contextMenuItems = useMemo(() => {
    if (!contextActiveMessage) return [];

    // Optimistic (pending/processing) message — only "Delete" locally
    if (!contextActiveMessage.id && contextActiveMessage.clientId) {
      const isMinePending =
        currentUser &&
        currentUser.id !== undefined &&
        contextActiveMessage.userId !== undefined &&
        String(currentUser.id) === String(contextActiveMessage.userId);
      if (!isMinePending) return [];
      return [
        {
          id: "delete",
          label: t("project.task.messages.delete", "Delete"),
          danger: true,
          onClick: function () {
            if (onDeleteOptimistic) onDeleteOptimistic(contextActiveMessage.clientId);
          },
        },
      ];
    }

    if (!contextActiveMessage.id) return [];

    const isMine =
      currentUser &&
      currentUser.id !== undefined &&
      contextActiveMessage.userId !== undefined &&
      String(currentUser.id) === String(contextActiveMessage.userId);

    const items = [
      {
        id: "reply",
        label: t("project.task.messages.reply", "Reply to message"),
        onClick: function () {
          const quoteText =
            getDisplayedMessageText(contextActiveMessage) ||
            (contextActiveMessage.kind === "system_card"
              ? contextActiveMessage.cardType || "Системное событие"
              : "Сообщение");
          openMessageHelper(
            contextActiveMessage.id,
            quoteText,
            contextActiveMessage.userName || "",
            "answer",
          );
        },
      },
      ...(function () {
        const entry =
          translateTo && contextActiveMessage.translations
            ? contextActiveMessage.translations[translateTo]
            : null;
        const canTranslate =
          Boolean(translateTo && onRetryTranslation && !isMine) &&
          contextActiveMessage.kind !== "system_card" &&
          stripHtml(String(getDisplayedMessageText(contextActiveMessage) || "")).trim().length > 0 &&
          (!entry || entry.status === "failed");
        return canTranslate
          ? [
              {
                id: "translate",
                label: t("project.task.messages.translation.translateMessage", "Translate"),
                onClick: function () {
                  onRetryTranslation(contextActiveMessage);
                },
              },
            ]
          : [];
      })(),
      ...(contextActiveMessage.kind === "system_card"
        ? []
        : [
            {
              id: "forward",
              label: t("project.task.messages.forward", "Forward"),
              onClick: function () {
                beginForward(contextActiveMessage.id);
              },
            },
          ]),
      {
        id: "copy",
        label: t("project.task.messages.copy", { defaultValue: "Скопировать" }),
        onClick: async function () {
          const textContent = stripHtml(String(getDisplayedMessageText(contextActiveMessage) || ""));
          const copied = await copyTextToClipboardSafe(textContent);
          if (!copied && showSnackbar) {
            showSnackbar(t("messages.meaning.errorFallback", "Couldn’t get an answer. Please try again later."), "warning");
          }
        },
      },
    ];

    // Текст сообщения с карточкой задачи под карточкой не виден — править нечего.
    const hasTaskCard = (contextActiveMessage.filesMeta || []).some(function (meta) {
      return meta && meta.kind === "task_card";
    });

    if (isMine && !hasTaskCard) {
      items.push({
        id: "edit",
        label: t("project.task.messages.edit", {
          defaultValue: "Редактировать",
        }),
        onClick: function () {
          openMessageHelper(
            contextActiveMessage.id,
            // Переведённое при отправке сообщение правится на языке автора.
            contextActiveMessage.originalText || contextActiveMessage.message,
            contextActiveMessage.userName,
            "edit",
          );
        },
      });
    }

    if (isMine || contextActiveMessage.kind === "system_card") {
      items.push(
        {
          id: "delete",
          label: t("project.task.messages.delete", "Delete"),
          danger: true,
          onClick: function () {
            if (onDelete) onDelete(contextActiveMessage.id);
          },
        },
      );
    }

    return items;
  }, [
    contextActiveMessage,
    currentUser.id,
    onDelete,
    onDeleteOptimistic,
    openMessageHelper,
    showSnackbar,
    t,
    translateTo,
    onRetryTranslation,
  ]);

  const contextMenuTopSlot = (
    <div className="px-2 py-1.5 border-b border-gray-200 dark:border-gray-700">
      <div className="flex items-center gap-1.5">
        {handEmoji.map((em, key) => (
          <button
            key={key}
            type="button"
            className="
              cursor-pointer inline-flex h-8 w-8 items-center justify-center rounded-md
              border border-gray-200 bg-white text-base hover:bg-gray-50 active:scale-[0.97]
              dark:border-gray-700 dark:bg-gray-900 dark:hover:bg-slate-800
              transition-colors duration-150
            "
            onClick={(e) => {
              e.stopPropagation();
              hideContextMenu();
              if (contextActiveMessage && contextActiveMessage.id) {
                sendEmojiToServer(contextActiveMessage.id, em.codePointAt(0));
              }
            }}
          >
            {em}
          </button>
        ))}
      </div>

      <div className="mt-1.5 flex items-center gap-1.5">
        {smileEmoji.map((em, key) => (
          <button
            key={key}
            type="button"
            className="
              cursor-pointer inline-flex h-8 w-8 items-center justify-center rounded-md
              border border-gray-200 bg-white text-base hover:bg-gray-50 active:scale-[0.97]
              dark:border-gray-700 dark:bg-gray-900 dark:hover:bg-slate-800
              transition-colors duration-150
            "
            onClick={(e) => {
              e.stopPropagation();
              hideContextMenu();
              if (contextActiveMessage && contextActiveMessage.id) {
                sendEmojiToServer(contextActiveMessage.id, em.codePointAt(0));
              }
            }}
          >
            {em}
          </button>
        ))}
      </div>
    </div>
  );

  // -----------------------
  // SEND / EDIT / DELETE (delegated)
  // -----------------------
  function sendMessage(newText, attachedFiles) {
    if (!onSend) return false;
    localSendRef.current = messageHelperProps.action !== "edit";

    // Stickers always send as a standalone new message — never edit/quote.
    const isStickerSend =
      Array.isArray(attachedFiles) &&
      attachedFiles.some((m) => m && m.kind === "sticker");
    if (isStickerSend) {
      const ok = onSend(newText, { action: "" }, attachedFiles);
      if (ok === false) localSendRef.current = false;
      closeMessageHelper();
      return ok !== false;
    }

    if (messageHelperProps.action === "") {
      const ok = onSend(newText, messageHelperProps, attachedFiles);
      if (ok === false) localSendRef.current = false;
      closeMessageHelper();
      return ok !== false;
    } else if (messageHelperProps.action === "answer") {
      const ok = onSend(newText, messageHelperProps, attachedFiles);
      if (ok === false) localSendRef.current = false;
      closeMessageHelper();
      return ok !== false;
    } else if (messageHelperProps.action === "edit") {
      if (onEdit) onEdit(messageHelperProps.quoteId, newText);
      closeMessageHelper();
      return true;
    }

    closeMessageHelper();
    return true;
  }

  function openMessageHelper(quoteId, quoteText, quoteName, type = "answer") {
    if (!quoteId || !quoteText) return;

    if (type === "answer") {
      setMessageHelperProps({
        action: "answer",
        quoteId,
        quoteText,
        quoteName,
      });
    } else if (type === "edit") {
      setMessageHelperProps({
        action: "edit",
        quoteId,
        quoteText,
        quoteName: "",
      });
    }
  }

  function closeMessageHelper() {
    setMessageHelperProps({
      action: "",
      quoteId: 0,
      quoteText: "",
      quoteName: "",
    });
  }

  // -----------------------
  // EMOJI
  // -----------------------
  function sendEmojiToServer(messageId, emoji, action = "add") {
    const payload = {
      emoji,
      chatId,
      taskId,
      messageId,
      action,
      clientSocketId: socket && socket.id ? socket.id : null,
    };
    rest.post("/update_message_emojies", payload).catch(function () {});
  }

  // -----------------------
  // JSX
  // -----------------------
  return (
    <div className="relative flex h-full min-h-0 flex-col">
      {/* Messages list */}
      <div className="relative flex-1 min-h-0">
        <motion.div
          ref={listRef}
          className="desc-style-mini h-full overflow-y-auto p-4 relative overscroll-contain"
          style={{
            WebkitOverflowScrolling: "touch",
            overscrollBehavior: "contain",
          }}
        >
        <div ref={contentRef} className="min-h-full flex flex-col">
          <div className="flex-1" />

          {visibleMessages.length > 0 ? (
            visibleMessages.map((item, index) => {
              const key =
                item && item.clientId
                  ? "cid_" + String(item.clientId)
                  : item && item.id
                    ? "id_" + String(item.id)
                    : "idx_" + String(index);

              const prev = index > 0 ? visibleMessages[index - 1] : null;
              const messageDay = formatMessageDay(item);
              const showDateSeparator =
                Boolean(messageDay) &&
                (!prev || formatMessageDay(prev) !== messageDay);

              return (
                <div key={key} data-scroll-key={key} className="pb-3">
                  {showDateSeparator ? (
                    <div className="flex items-center gap-3 px-1 py-2">
                      <span className="h-px flex-1 bg-gray-300/50 dark:bg-slate-700/50" />
                      <span className="shrink-0 text-xs font-medium text-gray-500 dark:text-slate-400">
                        {messageDay}
                      </span>
                      <span className="h-px flex-1 bg-gray-300/50 dark:bg-slate-700/50" />
                    </div>
                  ) : null}

                  <MessageBubbleItem
                    item={item && item.kind === "system_card"
                      ? { ...item, userName: "Branzy", userPic: "/web_app/images/branzy_logo.svg" }
                      : item}
                    currentUserId={currentUser.id}
                    chatPanelWidth={chatPanelWidth}
                    isFlashHighlighted={flashMessageId !== null && item && item.id && String(item.id) === flashMessageId}
                    activeContextMessageId={contextActiveMessage.id}
                        showContextMenu={showContextMenu}
                        onPressAvatar={onPressAvatar}
                    isTouchDevice={isTouchDevice}
                    onScrollToMessage={scrollToMessage}
                    sendEmojiToServer={sendEmojiToServer}
                    projectId={projectId}
                    chatId={chatId}
                    translateTo={translateTo}
                    onRetryTranslation={onRetryTranslation}
                    onRetryOutgoing={onRetryOutgoing}
                  />
                </div>
              );
            })
          ) : (
            <div className="flex flex-col items-center justify-center h-full py-6 px-6">
              <div className="flex flex-col items-center gap-4 text-center px-8 py-8 max-w-sm w-full">
                <div className="text-base font-medium text-slate-700 dark:text-slate-200">
                  {t("chatEmptyPrompt")}
                </div>
              </div>
            </div>
          )}

        </div>

      </motion.div>

      {showScrollDown ? (
        <button
          type="button"
          className="
          cursor-pointer absolute right-4 bottom-4 z-20
          w-12 h-12 flex items-center justify-center
          rounded-full border border-gray-300
          backdrop-blur shadow-lg dark:border-white/10 dark:bg-gray-900/80 dark:supports-[backdrop-filter]:bg-gray-900/60 border-black/10 bg-white/70 supports-[backdrop-filter]:bg-white/50
        "
          onClick={scrollToBottomSmooth}
          aria-label={t("messages.scrollToBottom", "Down")}
          title={t("messages.scrollToBottom", "Down")}
        >
          <ArrowDownCircleIcon className="h-8 w-8" />
        </button>
      ) : null}
      </div>

      <div className="px-3 pb-3">
        {isArchived ? (
          <div className="flex items-center justify-center rounded-md bg-gray-100 px-4 py-2.5 text-sm text-gray-500 dark:bg-gray-800 dark:text-slate-400">
            Канал архивирован — новые сообщения недоступны
          </div>
        ) : (
        <ChatComposer
          key={draftKey || "composer-empty"}
          taskId={taskId}
          chatType={chatType}
          chatId={chatId}
          draftKey={draftKey}
          projectId={projectId}
          autoFocusOnChatChange={!isMobile}
          subscribers={taskMeta && Array.isArray(taskMeta.subscribers) ? taskMeta.subscribers : []}
          currentUser={currentUser}
          showSnackbar={showSnackbar}
          messageHelperProps={messageHelperProps}
          typingProps={typingProps}
          closeMessageHelper={closeMessageHelper}
          sendMessageEvent={sendMessage}
          sendTypingEventOnServer={onTyping}
        />
        )}
      </div>

      {forwardMessageId ? (
        <ChatPickerModal
          title={t("project.task.messages.forwardTitle", "Forward message")}
          doneLabel={t("project.task.messages.forwardSend", "Send")}
          excludeChatIds={[Number(chatId)]}
          selectedChats={forwardRecipients}
          doneDisabled={forwardRecipients.size === 0}
          onToggle={toggleForwardRecipient}
          onDone={sendForward}
          onClose={cancelForward}
        />
      ) : null}

      {/* Context menu */}
      <ContextMenu
        isOpen={isContextMenuOpen}
        anchorPoint={contextMenuAnchor}
        onClose={hideContextMenu}
        items={contextMenuItems}
        renderTopSlot={contextMenuTopSlot}
      />

    </div>
  );
});

export default ChatPanel;
