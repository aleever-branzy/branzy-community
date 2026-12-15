import React, { forwardRef, useContext, useEffect, useImperativeHandle, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import rest from "../http/axios";
import { applyCardUpdate, loadChatCards } from "./cardUpdates";
import BasicContext from "../Context/BasicContext";
import AppContext from "../Context/AppContext";
import { ProjectContext } from "../Project/ProjectContext";
import useSocket from "../socket/useSocket";
import { useTranslation } from "react-i18next";

import {
  ArrowLeftIcon,
  ArrowTopRightOnSquareIcon,
  InformationCircleIcon,
  MagnifyingGlassIcon,
  EllipsisVerticalIcon,
  LanguageIcon,
  XMarkIcon,
  Bars3Icon,
} from "@heroicons/react/24/outline";
import ContextMenu from "../Components/ContextMenu.jsx";
import ChatPanel from "./ChatPanel";
import Avatar from "../Components/Avatar";
import Button from "../Components/Button";
import usePresence from "../presence/usePresence";
import ChatMembersBar from "./ChatMembersBar";
import useSocketEvent from "../socket/useSocketEvent";
import useJoinChatRoom from "../socket/useJoinChatRoom";
import { SocketContext } from "../socket/SocketProvider";
import { trackGaEvent } from "../UsefullFunctions";
import { playSound, setActiveChatId, isDocumentVisible } from "./notifications/soundManager";
import { useOpenTask } from "../Project/Task/useOpenTask";
import {
  useChatTaskMeta,
  setChatTaskMeta,
  readChatCache,
  writeChatCache,
  readUnsync,
  writeUnsync,
  upsertMessage,
  reconcileMessagePage,
  patchMessageById,
  markDeletedById,
  replaceEmojiesById,
  makeClientId,
  buildLocalMessageCreatedAt,
} from "./store/messagesStore";
import { getMessengerDraftKey } from "./store/draftsStore";
import {
  appTranslationLanguage,
  mergeTranslations,
  translationLanguageName,
} from "./translation";
import { changeChatTranslation, TRANSLATION_SAVED_EVENT } from "./settings/ChatTranslationRow.jsx";
import ChatTranslationWidget from "./ChatTranslationWidget";
import { getChatImage } from "./chatImage";
import { formatUserDisplayName, formatUserFirstName } from "./displayName";

const EMPTY_MESSAGES = [];

function getInitials(value, fallback = "?") {
  const src = typeof value === "string" ? value.trim() : "";
  if (!src) return fallback;

  const initials = src
    .split(/\s+/)
    .slice(0, 2)
    .map(function (part) {
      return part.slice(0, 1).toUpperCase();
    })
    .join("");

  return initials || fallback;
}

function HeaderChatLead(props) {
  const {
    chatType,
    channelType,
    image,
    title,
    fallback,
  } = props;

  if (chatType === "direct") {
    return (
      <Avatar
        src={image}
        alt={title}
        title={title}
        fallback={fallback}
        size={40}
      />
    );
  }

  return (
    <div className="relative">
      <div
        className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-gray-200 text-sm font-semibold text-gray-700 dark:bg-gray-700 dark:text-slate-300"
        title={title}
      >
        {image ? (
          <img src={image} alt={title} className="h-full w-full object-cover" />
        ) : (
          <span>{fallback}</span>
        )}
      </div>
    </div>
  );
}

// --------------------------
// COMPONENT
// --------------------------
const ChatView = forwardRef(function ChatView({
  activeChat,
  isMobile,
  onCloseMobile,
  onMessageActivity,
  onChatFlagsUpdate,
  onCreateDraftChat,
  onDraftChatCreated,
  onOpenChatSettings,
  onOpenUserProfile,
  onOpenChatMessageSearch,
  showHeader = true,
  compactTaskSheetHeader = false,
  showMembersBar = false,
  onToggleAside,
  asideOpen,
  onToggleSidebar,
  sidebarUnread,
  chatTabs = null,
  activeChatTab = null,
  onChatTabChange = null,
  taskSubscribers = [],
}, ref) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const chatPanelRef = useRef(null);
  useImperativeHandle(ref, () => ({
    jumpToMessage: (messageId) => chatPanelRef.current?.jumpToMessage(messageId),
  }));
  const chatMenuButtonRef = useRef(null);
  const [chatMenuAnchor, setChatMenuAnchor] = useState(null);
  const openTaskCard = useOpenTask();
  const { currentUser } = useContext(AppContext);
  const basicContext = useContext(BasicContext) || {};
  const showSnackbar = basicContext.showSnackbar;
  const currentUserDisplayName = formatUserDisplayName(currentUser, currentUser?.name);
  const projectContext = useContext(ProjectContext) || {};
  const { socket, emitSafe } = useSocket();
  const socketCtx = useContext(SocketContext);

  const [chatLoaded, setChatLoaded] = useState(false);
  // Normalize ids for stable load dependencies.
  const chatIdNum =
    activeChat && activeChat.chatId ? Number(activeChat.chatId) : 0;
  const taskIdNum =
    activeChat && activeChat.taskId ? Number(activeChat.taskId) : 0;
  const chatProjectId =
    activeChat && activeChat.projectId ? Number(activeChat.projectId) : 0;
  const activeProjectId = Number(projectContext.projectId || 0);
  const projectIdNum = chatProjectId || activeProjectId;

  // ID собеседника для прямого чата — используется для глобального
  // application presence, а не для активности в комнате чата.
  const headerCounterpartId =
    activeChat &&
    activeChat.chatType === "direct" &&
    activeChat.counterpartUserId
      ? Number(activeChat.counterpartUserId)
      : 0;

  // Messages belong to this view. Every chat opening hydrates from localStorage
  // and then fetches the server, without an in-memory cache of other chats.
  const activeChatIdRef = useRef(chatIdNum);
  activeChatIdRef.current = chatIdNum;
  const mountedRef = useRef(false);
  const messageStateRef = useRef({ chatId: 0, items: EMPTY_MESSAGES });
  const [messageState, setMessageState] = useState(messageStateRef.current);
  const messages = messageState.chatId === chatIdNum
    ? messageState.items
    : EMPTY_MESSAGES;
  // Metadata remains shared with chat settings and the translation picker.
  const taskMeta = useChatTaskMeta(chatIdNum);
  // Язык, на котором читатель смотрит этот чат (null — переводчик выключен).
  const translateTo = taskMeta && taskMeta.translateTo ? taskMeta.translateTo : null;
  // Контейнер перевода: открыт кнопкой «Перевести» или сам, пока перевод включён.
  const [translationWidgetOpen, setTranslationWidgetOpen] = useState(false);
  const [translationBusy, setTranslationBusy] = useState(false);
  // Язык собеседника и переключатель «переводить мои сообщения» — серверные настройки чата.
  const translateFrom = taskMeta && taskMeta.translateFrom ? taskMeta.translateFrom : null;
  const translateWrite = !taskMeta || taskMeta.translateWrite !== false;

  const taskSubscribersForTabs = Array.isArray(taskSubscribers)
    ? taskSubscribers
    : [];

  const taskTabPresenceIds = React.useMemo(function () {
    if (!chatTabs || chatTabs.length === 0) return [];
    return taskSubscribersForTabs
      .filter(function (s) { return s && s.userId != null; })
      .map(function (s) { return Number(s.userId); });
  }, [chatTabs, taskSubscribersForTabs]);

  // Presence: прямой чат — собеседник; групповой — все подписчики.
  const _subscriberPresenceIds = React.useMemo(function () {
    const subs = taskMeta && Array.isArray(taskMeta.subscribers) ? taskMeta.subscribers : [];
    return subs
      .filter(function (s) { return s && s.userId != null; })
      .map(function (s) { return Number(s.userId); });
  }, [taskMeta]);

  const _presenceIds = React.useMemo(function () {
    if (headerCounterpartId) return [headerCounterpartId];
    return _subscriberPresenceIds.concat(taskTabPresenceIds);
  }, [headerCounterpartId, _subscriberPresenceIds, taskTabPresenceIds]);

  const headerPresenceMap = usePresence(_presenceIds);

  // Call sites persist their updates explicitly. Apply message updaters now,
  // rather than running cache writes inside a React state updater.
  function setTaskMeta(metaOrUpdater) {
    if (!mountedRef.current || activeChatIdRef.current !== chatIdNum) return;
    const next = setChatTaskMeta(chatIdNum, metaOrUpdater, { persist: false });
    taskMetaRef.current = next;
    return next;
  }
  function setMessages(msgsOrUpdater) {
    if (!mountedRef.current || activeChatIdRef.current !== chatIdNum) return;
    const prev = messageStateRef.current.chatId === chatIdNum
      ? messageStateRef.current.items
      : EMPTY_MESSAGES;
    const next = typeof msgsOrUpdater === "function"
      ? msgsOrUpdater(prev)
      : msgsOrUpdater;
    if (!Array.isArray(next)) return prev;
    if (next === prev && messageStateRef.current.chatId === chatIdNum) return prev;
    const snapshot = { chatId: chatIdNum, items: next };
    messageStateRef.current = snapshot;
    messagesRef.current = next;
    setMessageState(snapshot);
    return next;
  }


  const pageRef = useRef(1);
  const initialLoadingRef = useRef(false);
  const loadingOlderRef = useRef(false);
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);

  // guard for in-flight loads (avoid stale replace wiping local state)
  const loadSeqRef = useRef(0);

  // "catch-up" sync (socket is notify, REST is source of truth)
  const latestSyncRef = useRef({ ts: 0, controller: null });
  const pendingLatestSyncRef = useRef(false);
  const latestSyncTimerRef = useRef(null);
  const cacheReconcileRef = useRef(null);
  const cacheReconcileTimerRef = useRef(null);
  const socketSyncRef = useRef({ chatId: 0, socketId: null });
  const resumeSyncEpochRef = useRef(0);

  // refs to avoid stale closures
  const taskMetaRef = useRef(null);
  const messageActivityRef = useRef(onMessageActivity);
  const messagesRef = useRef(messages);
  const deletedMessageIdsRef = useRef(new Set());
  const lastReadMessageIdByUserRef = useRef(new Map());
  const readTimerRef = useRef(null);
  const readRequestRef = useRef(null);
  const sentLastReadMessageIdRef = useRef(0);
  const chatLoadedRef = useRef(false);
  const scheduleMarkChatReadRef = useRef(null);

  useEffect(() => {
    taskMetaRef.current = taskMeta;
  }, [taskMeta]);

  useEffect(() => {
    if (messageStateRef.current.chatId !== chatIdNum) {
      messagesRef.current = EMPTY_MESSAGES;
    }
  }, [chatIdNum]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Без deps: эффект возврата во вкладку висит на [chatIdNum], и замыкание
  // первого рендера держало бы currentUser === null — гейт внутри
  // scheduleMarkChatRead отсекал бы дочтение навсегда.
  useEffect(() => {
    scheduleMarkChatReadRef.current = scheduleMarkChatRead;
  });

  useEffect(() => {
    messageActivityRef.current = onMessageActivity;
  }, [onMessageActivity]);

  useEffect(() => {
    chatLoadedRef.current = chatLoaded;
  }, [chatLoaded]);

  function updateLastReadMessageIds(meta) {
    const participants = meta && meta.readState && Array.isArray(meta.readState.participants)
      ? meta.readState.participants
      : [];
    for (const participant of participants) {
      const userId = Number(participant && participant.userId);
      const lastReadMessageId = Number(participant && participant.lastReadMessageId);
      if (userId > 0 && Number.isFinite(lastReadMessageId)) {
        lastReadMessageIdByUserRef.current.set(userId, Math.max(0, lastReadMessageId));
      }
    }
  }

  // Наибольший last_read_message_id среди остальных участников: 0 — никто не
  // читал (или значения ещё не пришли). Две галочки означают «прочитал хотя бы
  // один участник»: по минимуму один человек, ни разу не открывший групповой
  // чат, держал бы 0 и гасил галочки всем и навсегда.
  function peerLastReadMessageId() {
    const currentUserId = currentUser && Number(currentUser.id);
    if (!currentUserId) return 0;
    const peerIds = Array.from(lastReadMessageIdByUserRef.current.entries())
      .filter(([userId]) => Number(userId) !== currentUserId)
      .map(([, lastReadMessageId]) => Number(lastReadMessageId))
      .filter((lastReadMessageId) => Number.isFinite(lastReadMessageId));
    if (peerIds.length === 0) return 0;
    return Math.max(...peerIds);
  }

  function applyReadTicks(list) {
    const items = Array.isArray(list) ? list : [];
    const currentUserId = currentUser && Number(currentUser.id);
    const lastReadMessageId = peerLastReadMessageId();
    if (!currentUserId || lastReadMessageId <= 0) return items;

    // Возвращаем ТОТ ЖЕ массив, если ни одна галочка не поменялась: функция
    // вызывается на каждом пересинхе и открытии чата, а лишняя новая ссылка —
    // это лишняя запись в стор и лишний ререндер всего списка.
    let changed = false;
    const next = items.map((item) => {
      const id = item && item.id ? Number(item.id) : 0;
      const isOwn = item && Number(item.userId) === currentUserId;
      if (!isOwn || !id || item.status === "pending" || item.status === "failed") {
        return item;
      }
      const read = id <= lastReadMessageId;
      if (Boolean(item.read) === read) return item;
      changed = true;
      return { ...item, read };
    });
    return changed ? next : items;
  }

  // Прочитанным считается только то, что человек мог реально увидеть: чат
  // открыт И вкладка на экране. Скрытая вкладка продолжает получать
  // new_message по живому сокету (в фон уходит heartbeat, а не сокет — см.
  // SocketProvider.startHeartbeat), и без этой проверки курсор уезжал вперёд
  // из фона: отправитель получал вторую галочку от собеседника, который по
  // presence уже офлайн. Пропущенное досылает onVis ниже.
  function scheduleMarkChatRead(items) {
    if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
    if (!chatIdNum || !currentUser || !Array.isArray(items) || items.length === 0) return;
    let maxMessageId = 0;
    for (const item of items) {
      const id = item && item.id ? Number(item.id) : 0;
      if (Number.isFinite(id) && id > maxMessageId) maxMessageId = id;
    }
    function alreadyReadOrPending() {
      // Use the server's cursor, not the cached messages: reopening a read
      // chat should not send another receipt, while mark-unread must still work.
      const serverCursor = lastReadMessageIdByUserRef.current.get(Number(currentUser.id)) || 0;
      const pending = readRequestRef.current;
      return maxMessageId <= Math.max(sentLastReadMessageIdRef.current, serverCursor) ||
        (pending && pending.chatId === chatIdNum && maxMessageId <= pending.messageId);
    }
    if (alreadyReadOrPending()) return;

    if (readTimerRef.current) clearTimeout(readTimerRef.current);
    readTimerRef.current = setTimeout(() => {
      readTimerRef.current = null;
      // Свернуть/переключить вкладку можно и за эти 250 мс.
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      if (alreadyReadOrPending()) return;
      const request = { chatId: chatIdNum, messageId: maxMessageId };
      readRequestRef.current = request;
      rest.post("/chat/read", {
        chatId: chatIdNum,
        lastReadMessageId: maxMessageId,
      }).then(() => {
        if (readRequestRef.current !== request) return;
        sentLastReadMessageIdRef.current = Math.max(sentLastReadMessageIdRef.current, maxMessageId);
      }).catch(() => {
        // The next load/resume/new message retries the same lastReadMessageId.
      }).finally(() => {
        if (readRequestRef.current === request) readRequestRef.current = null;
      });
    }, 250);
  }

  function upsertServerMessage(prev, incoming) {
    return upsertMessage(prev, incoming);
  }

  // Draft chat: a direct conversation that has no real chat yet. The chat is
  // created on the first message send (see handleSendMessage).
  const isDraft = Boolean(activeChat && activeChat.isDraft);
  const composerDraftKey = getMessengerDraftKey(activeChat);
  const draftSendingRef = useRef(false);

  const activeNeedsAnswer =
    activeChat && typeof activeChat.needsAnswer === "boolean"
      ? activeChat.needsAnswer
      : undefined;
  useEffect(() => {
    if (!chatIdNum) return;
    if (typeof activeNeedsAnswer !== "boolean") return;

    setTaskMeta((prev) => {
      if (!prev) return prev;
      if (prev.needsAnswer === activeNeedsAnswer) return prev;

      const next = { ...prev, needsAnswer: activeNeedsAnswer };
      writeChatCache(chatIdNum, next, messagesRef.current || []);
      return next;
    });
  }, [chatIdNum, activeNeedsAnswer]);

  useJoinChatRoom(chatIdNum, taskIdNum);
  const counterpartOnline = Boolean(
    headerCounterpartId &&
    headerPresenceMap[headerCounterpartId] &&
    headerPresenceMap[headerCounterpartId].online,
  );

  // Register the open chat so unread counters/toasts treat it as engaged.
  useEffect(() => {
    if (!chatIdNum) return;
    setActiveChatId(chatIdNum);
    return () => setActiveChatId(0);
  }, [chatIdNum]);

  // --------------------------
  // Load chat (cache -> network)
  // --------------------------
  useEffect(() => {
    if (readTimerRef.current) clearTimeout(readTimerRef.current);
    readTimerRef.current = null;
    readRequestRef.current = null;
    lastReadMessageIdByUserRef.current = new Map();
    sentLastReadMessageIdRef.current = 0;
    // Recovery before this chat opened is covered by its initial REST load.
    // Only a subsequent epoch should trigger a catch-up request.
    resumeSyncEpochRef.current = Number((socketCtx && socketCtx.recoveryEpoch) || 0);
    chatLoadedRef.current = false;
    setChatLoaded(false);
    pageRef.current = 1;
    deletedMessageIdsRef.current = new Set();
    initialLoadingRef.current = false;
    loadingOlderRef.current = false;
    setHasMore(false);
    setLoadingOlder(false);

    setMessages(EMPTY_MESSAGES);
    setTaskMeta(null);

    if (!chatIdNum) return;

    // 1) cache
    const cached = readChatCache(chatIdNum);
    if (cached) {
      updateLastReadMessageIds(cached.task);
      setTaskMeta(cached.task);
      setMessages(applyReadTicks(cached.messages));
      chatLoadedRef.current = true;
      setChatLoaded(true);
    }

    // 2) network
    loadMessagesPage(1, true);

    return () => {
      // Invalidate success, error and completion handlers of this opening.
      loadSeqRef.current += 1;
      if (latestSyncRef.current.controller) {
        latestSyncRef.current.controller.abort();
      }
      latestSyncRef.current = { ts: 0, controller: null };
      pendingLatestSyncRef.current = false;
      if (latestSyncTimerRef.current) clearTimeout(latestSyncTimerRef.current);
      latestSyncTimerRef.current = null;
      cacheReconcileRef.current = null;
      if (cacheReconcileTimerRef.current) clearTimeout(cacheReconcileTimerRef.current);
      cacheReconcileTimerRef.current = null;
      if (readTimerRef.current) clearTimeout(readTimerRef.current);
      readTimerRef.current = null;
      readRequestRef.current = null;
    };
  }, [chatIdNum]);

  async function reconcileCachedHistory() {
    const chatId = chatIdNum;
    if (!chatId || cacheReconcileRef.current === chatId) return;
    const baseline = new Map((messagesRef.current || [])
      .filter((m) => m && Number(m.id) > 0)
      .map((m) => [Number(m.id), m]));
    if (!baseline.size) return;
    cacheReconcileRef.current = chatId;
    let retryChanged = false;
    try {
      const ids = [...baseline.keys()];
      for (let offset = 0; offset < ids.length; offset += 500) {
        const batch = ids.slice(offset, offset + 500);
        const response = await rest.post("/chat/reconcile_messages", { chatId, ids: batch });
        if (!mountedRef.current || activeChatIdRef.current !== chatId || cacheReconcileRef.current !== chatId) return;
        const allowed = new Set(batch);
        const missing = new Set((response.data?.missingIds || []).map(Number).filter((id) => allowed.has(id)));
        if (!missing.size) continue;
        setMessages((prev) => {
          const next = prev.filter((message) => {
            const id = Number(message && message.id || 0);
            if (!missing.has(id)) return true;
            if (baseline.get(id) !== message) { retryChanged = true; return true; }
            deletedMessageIdsRef.current.add(id);
            return false;
          });
          if (next.length === prev.length) return prev;
          writeChatCache(chatId, taskMetaRef.current, next);
          return next;
        });
      }
    } catch (_) {
      // Offline or an older server: retry when the chat next synchronizes.
    } finally {
      if (cacheReconcileRef.current === chatId) cacheReconcileRef.current = null;
      if (retryChanged && mountedRef.current && activeChatIdRef.current === chatId && !cacheReconcileTimerRef.current) {
        cacheReconcileTimerRef.current = setTimeout(() => {
          cacheReconcileTimerRef.current = null;
          void reconcileCachedHistory();
        }, 300);
      }
    }
  }

  function loadMessagesPage(pageToLoad, replace) {
    if (!chatIdNum || activeChatIdRef.current !== chatIdNum) return false;
    const params = new URLSearchParams();
    if (pageToLoad > 1) {
      const ids = (messagesRef.current || []).map((m) => Number(m && m.id || 0)).filter((id) => id > 0);
      if (!ids.length) return false;
      params.set("before", String(Math.min(...ids)));
    } else if (pageToLoad) params.set("page", String(pageToLoad));
    params.set("by", "chat");
    if (projectIdNum > 0) params.set("projectId", String(projectIdNum));

    if (pageToLoad > 1) {
      loadingOlderRef.current = true;
      setLoadingOlder(true);
    } else {
      initialLoadingRef.current = true;
    }

    const seq = (loadSeqRef.current = loadSeqRef.current + 1);
    const expectedChatId = chatIdNum;
    const isCurrentLoad = () => mountedRef.current &&
      activeChatIdRef.current === expectedChatId && loadSeqRef.current === seq;

    const baseline = (messagesRef.current || []).slice();
    const before = Number(params.get("before") || 0);
    rest
      .get(`/load_chat_messages/${chatIdNum}?${params.toString()}`)
      .then((rsp) => {
        // ignore stale responses (e.g., switched chat or a newer load started)
        if (!isCurrentLoad()) return;

        const data = rsp && rsp.data ? rsp.data : {};
        const meta = data && data.task ? data.task : null;
        const msgs = (Array.isArray(data.messages) ? data.messages : [])
          .filter((m) => !deletedMessageIdsRef.current.has(Number(m && m.id || 0)));
        const hasMoreFlag = data && data.hasMore ? data.hasMore : false;

        updateLastReadMessageIds(meta);
        setTaskMeta(meta);
        setHasMore(hasMoreFlag);

        setMessages((prev) => {
          const next = applyReadTicks(reconcileMessagePage(prev, msgs, baseline, before, hasMoreFlag));
          writeChatCache(chatIdNum, meta, next);
          return next;
        });
        pageRef.current = replace ? 1 : pageToLoad;

        setChatLoaded(true);
        chatLoadedRef.current = true;
        scheduleMarkChatRead(msgs);
        if (replace) void reconcileCachedHistory();
        refreshCards();
      })
      .catch(() => {
        if (!isCurrentLoad()) return;
        chatLoadedRef.current = true;
        setChatLoaded(true);
      })
      .finally(() => {
        if (!isCurrentLoad()) return;
        initialLoadingRef.current = false;
        loadingOlderRef.current = false;
        setLoadingOlder(false);
        if (pendingLatestSyncRef.current) {
          pendingLatestSyncRef.current = false;
          syncLatest("after_initial_load");
        }
      });
    return true;
  }

  function syncLatest(reason) {
    if (!chatIdNum) return;
    if (!mountedRef.current || activeChatIdRef.current !== chatIdNum) return;
    if (initialLoadingRef.current || !chatLoadedRef.current) {
      pendingLatestSyncRef.current = true;
      return;
    }

    // Coalesce reconnect storms without discarding the last recovery event.
    const now = Date.now();
    const remaining = 1500 - (now - (latestSyncRef.current.ts || 0));
    if (remaining > 0) {
      if (!latestSyncTimerRef.current) {
        latestSyncTimerRef.current = setTimeout(() => {
          latestSyncTimerRef.current = null;
          syncLatest("coalesced_recovery");
        }, remaining);
      }
      return;
    }
    latestSyncRef.current.ts = now;

    try {
      if (latestSyncRef.current.controller) {
        latestSyncRef.current.controller.abort();
      }
    } catch (e) {}

    const controller = new AbortController();
    latestSyncRef.current.controller = controller;

    // Phase 3b: catch up with a delta when we already hold messages — request
    // only ids newer than our max loaded id. Falls back to a full page-1 load
    // when the pane is empty (first sync / cold cache).
    let maxLoadedId = 0;
    for (const m of messagesRef.current || []) {
      const id = m && m.id != null ? Number(m.id) : 0;
      if (Number.isFinite(id) && id > maxLoadedId) maxLoadedId = id;
    }
    const url =
      maxLoadedId > 0
        ? `/load_chat_messages/${chatIdNum}?${new URLSearchParams({
            by: "chat",
            after: String(maxLoadedId),
            ...(projectIdNum > 0 ? { projectId: String(projectIdNum) } : {}),
          }).toString()}`
        : `/load_chat_messages/${chatIdNum}?${new URLSearchParams({
            page: "1",
            by: "chat",
            ...(projectIdNum > 0 ? { projectId: String(projectIdNum) } : {}),
          }).toString()}`;

    const syncBaseline = new Map((messagesRef.current || []).filter((m) => m && m.id).map((m) => [Number(m.id), m]));
    rest
      .get(url, {
        signal: controller.signal,
      })
      .then((rsp) => {
        if (!mountedRef.current || activeChatIdRef.current !== chatIdNum || controller.signal.aborted) return;
        const data = rsp && rsp.data ? rsp.data : {};
        const meta = data && data.task ? data.task : null;
        const msgs = (Array.isArray(data.messages) ? data.messages : [])
          .filter((m) => !deletedMessageIdsRef.current.has(Number(m && m.id || 0)));

        updateLastReadMessageIds(meta);
        setTaskMeta(meta);

        setMessages((prev) => {
          let next = Array.isArray(prev) ? prev : [];
          for (const m of msgs) {
            const id = Number(m && m.id || 0);
            const current = prev.find((item) => Number(item && item.id || 0) === id);
            if ((syncBaseline.has(id) && current !== syncBaseline.get(id)) || (!syncBaseline.has(id) && current)) continue;
            next = upsertServerMessage(next, m);
          }
          const decorated = applyReadTicks(next);
          if (msgs.length > 0) writeChatCache(chatIdNum, meta, decorated);
          return decorated;
        });
        scheduleMarkChatRead(msgs);
        void reconcileCachedHistory();
        refreshCards();
      })
      .catch((e) => {
        if (e && e.name === "AbortError") return;
      })
      .finally(() => {
        if (latestSyncRef.current.controller === controller) {
          latestSyncRef.current.controller = null;
        }
      });
  }

  // Применяет обновления карточек к сообщениям и к кешу чата.
  function applyCardUpdates(updates) {
    const byId = new Map((updates || []).map((u) => [Number(u.messageId), u]));
    setMessages((prev) => {
      let changed = false;
      const next = prev.map((m) => {
        const update = m && m.id != null ? byId.get(Number(m.id)) : null;
        const updated = update ? applyCardUpdate(m, update) : m;
        if (updated !== m) changed = true;
        return updated;
      });
      if (!changed) return prev;
      writeChatCache(chatIdNum, taskMetaRef.current, next);
      return next;
    });
  }

  // Сверка карточек окна с сервером: событие сокета приходит только в открытый
  // чат, а дельта ?after= изменённые старые сообщения не досылает.
  function refreshCards() {
    let minId = 0;
    for (const m of messagesRef.current || []) {
      const id = m && m.id != null ? Number(m.id) : 0;
      const hasCard = Array.isArray(m && m.filesMeta) && m.filesMeta.some((f) => f && f.kind === "task_card");
      if (hasCard && id > 0 && (minId === 0 || id < minId)) minId = id;
    }
    if (!minId) return;
    loadChatCards(chatIdNum, minId)
      .then(applyCardUpdates)
      .catch(() => {});
  }

  function updateNeedsAnswer(nextValue) {
    if (!chatIdNum) return;

    rest
      .post("/chat/needs_answer", {
        chatId: chatIdNum,
        taskId: taskIdNum || null,
        needsAnswer: Boolean(nextValue),
      })
      .then((rsp) => {
        const data = rsp && rsp.data ? rsp.data : {};
        const updated =
          typeof data.needsAnswer === "boolean"
            ? data.needsAnswer
            : Boolean(nextValue);

        setTaskMeta((prev) => {
          const base = prev || {
            id: chatIdNum,
            chatId: chatIdNum,
            projectId: projectIdNum,
          };
          const next = { ...base, needsAnswer: updated };
          writeChatCache(chatIdNum, next, messagesRef.current || []);
          return next;
        });

        if (typeof onChatFlagsUpdate === "function") {
          onChatFlagsUpdate({
            chatId: chatIdNum,
            taskId: taskIdNum,
            projectId: projectIdNum,
            needsAnswer: updated,
          });
        }
      })
      .catch(() => {});
  }

  function clearNeedsAnswerLocal() {
    if (!chatIdNum) return;

    setTaskMeta((prev) => {
      if (prev && prev.needsAnswer === false) return prev;
      const base = prev || {
        id: chatIdNum,
        chatId: chatIdNum,
        projectId: projectIdNum,
      };
      const next = { ...base, needsAnswer: false };
      writeChatCache(chatIdNum, next, messagesRef.current || []);
      return next;
    });

    if (typeof onChatFlagsUpdate === "function") {
      onChatFlagsUpdate({
        chatId: chatIdNum,
        taskId: taskIdNum,
        projectId: projectIdNum,
        needsAnswer: false,
      });
    }
  }

  // --------------------------
  // SOCKET: stable subscriptions (no stale closures)
  // --------------------------
  useSocketEvent("add_subscriber_to_task", (payload) => {
    try {
      const taskId = taskIdNum;
      const projectId = projectIdNum;
      if (!taskId) return;

      const pTaskId =
        payload && payload.taskId !== undefined && payload.taskId !== null
          ? Number(payload.taskId)
          : 0;
      if (pTaskId !== taskId) return;
      if (!payload || payload.action !== "add") return;

      setTaskMeta((prev) => {
        const base = prev || {
          id: taskId,
          projectId: projectId,
          subscribers: [],
        };
        const prevSubs = Array.isArray(base.subscribers)
          ? base.subscribers
          : [];
        const exists = prevSubs.some(function (s) {
          return String(s.userId) === String(payload.userId);
        });

        const nextSub = {
          userId: payload.userId,
          userPic: payload.userPic,
          userName: payload.userName || payload.username || "",
          active: true,
        };

        const nextSubs = exists
          ? prevSubs.map(function (s) {
              return String(s.userId) === String(payload.userId)
                ? { ...s, ...nextSub }
                : s;
            })
          : [nextSub].concat(prevSubs);

        const next = { ...base, subscribers: nextSubs };
        writeChatCache(chatIdNum, next, messagesRef.current || []);
        return next;
      });
    } catch (e) {}
  });

  useSocketEvent("add_subscriber_to_channel", (payload) => {
    try {
      const chatId = chatIdNum;
      const projectId = projectIdNum;
      if (!chatId) return;

      const pChatId =
        payload && payload.chatId !== undefined && payload.chatId !== null
          ? Number(payload.chatId)
          : 0;
      if (pChatId !== chatId) return;
      if (!payload || payload.action !== "add") return;

      setTaskMeta((prev) => {
        const base = prev || {
          id: chatId,
          chatId: chatId,
          projectId: projectId,
          subscribers: [],
        };
        const prevSubs = Array.isArray(base.subscribers)
          ? base.subscribers
          : [];
        const exists = prevSubs.some(function (s) {
          return String(s.userId) === String(payload.userId);
        });

        const nextSub = {
          userId: payload.userId,
          userPic: payload.userPic,
          userName: payload.userName || payload.username || "",
          active: true,
        };

        const nextSubs = exists
          ? prevSubs.map(function (s) {
              return String(s.userId) === String(payload.userId)
                ? { ...s, ...nextSub, active: true }
                : s;
            })
          : [nextSub].concat(prevSubs);

        const next = { ...base, subscribers: nextSubs };
        writeChatCache(chatId, next, messagesRef.current || []);
        return next;
      });
    } catch (e) {}
  });

  useSocketEvent("remove_subscriber_from_channel", (payload) => {
    try {
      const chatId = chatIdNum;
      const projectId = projectIdNum;
      if (!chatId) return;

      const pChatId =
        payload && payload.chatId !== undefined && payload.chatId !== null
          ? Number(payload.chatId)
          : 0;
      if (pChatId !== chatId) return;
      if (!payload || payload.action !== "remove") return;

      setTaskMeta((prev) => {
        const base = prev || {
          id: chatId,
          chatId: chatId,
          projectId: projectId,
          subscribers: [],
        };
        const prevSubs = Array.isArray(base.subscribers)
          ? base.subscribers
          : [];
        const exists = prevSubs.some(function (s) {
          return String(s.userId) === String(payload.userId);
        });

        const nextSubs = prevSubs.filter(function (s) {
          return String(s.userId) !== String(payload.userId);
        });

        const next = { ...base, subscribers: nextSubs };
        writeChatCache(chatId, next, messagesRef.current || []);
        return next;
      });
    } catch (e) {}
  });

  useSocketEvent("new_message", (payload) => {
    try {
      const chatId = chatIdNum;
      const projectId = projectIdNum;
      if (!chatId) return;

      const pChatId = payload && payload.chatId ? Number(payload.chatId) : 0;
      if (pChatId !== chatId) return;

      const incoming =
        payload && typeof payload === "object" ? { ...payload } : null;
      if (!incoming) return;

      if (incoming.threadId || deletedMessageIdsRef.current.has(Number(incoming.id || 0))) return;
      const existing = (messagesRef.current || []).find((m) => m && Number(m.id || 0) === Number(incoming.id || 0));
      if (existing && (existing.deleted || existing.updateFlag)) return;

      setMessages((prev) => {
        const next = applyReadTicks(upsertMessage(prev, incoming));
        if (next !== prev) writeChatCache(chatId, taskMetaRef.current, next);
        return next;
      });
      scheduleMarkChatRead([...(messagesRef.current || []), incoming]);

      // Звук только когда вкладка скрыта: если человек смотрит в чат, тишина.
      if (
        !isDocumentVisible() &&
        currentUser &&
        (incoming.agentName || String(incoming.userId) !== String(currentUser.id))
      ) {
        playSound("receive");
      }

      const activityPayload = {
        chatId,
        taskId: taskIdNum,
        projectId,
        message: incoming.message,
        author:
          incoming.author ||
          incoming.userName ||
          incoming.user ||
          incoming.name ||
          null,
        messageId: incoming.id,
        createdAt: incoming.createdAt,
      };
      if (messageActivityRef.current) {
        messageActivityRef.current(activityPayload);
      }

      if (incoming.clientId) {
        const unsync = readUnsync();
        const filtered = (unsync.messages || []).filter(function (m) {
          return String(m.clientId || "") !== String(incoming.clientId);
        });
        writeUnsync(filtered);
      }
    } catch (e) {}
  });

  useSocketEvent("message_read", (payload) => {
    try {
      if (!payload || Number(payload.chatId) !== chatIdNum) return;
      const readerId = Number(payload.userId);
      const lastReadMessageId = Number(payload.lastReadMessageId);
      if (!readerId || !Number.isFinite(lastReadMessageId) || readerId === Number(currentUser?.id)) return;
      lastReadMessageIdByUserRef.current.set(readerId, Math.max(0, lastReadMessageId));
      setMessages((prev) => {
        const next = applyReadTicks(prev);
        writeChatCache(chatIdNum, taskMetaRef.current, next);
        return next;
      });
    } catch (e) {}
  });

  useSocketEvent("edit_message", (payload) => {
    try {
      const chatId = chatIdNum;
      if (!chatId) return;
      const pChatId = payload && payload.chatId ? Number(payload.chatId) : 0;
      if (pChatId !== chatId) return;

      const mid = payload && payload.id ? Number(payload.id) : 0;
      if (!mid) return;

      const newText =
        payload && typeof payload.message === "string" ? payload.message : null;
      // Правка обесценивает прежние переводы: сервер присылает новые pending
      // (или null, если переводить больше некому) — подменяем, а не склеиваем.
      const patch = { message: newText, updateFlag: true };
      if (payload && Object.prototype.hasOwnProperty.call(payload, "translations")) {
        patch.translations = payload.translations || null;
      }

      setMessages((prev) => {
        const next = patchMessageById(prev, mid, patch);
        writeChatCache(chatId, taskMetaRef.current, next);
        return next;
      });
    } catch (e) {}
  });

  // Перевод готов: сервер шлёт его только пользователям с этим языком.
  useSocketEvent("message_translated", (payload) => {
    try {
      const chatId = chatIdNum;
      if (!chatId || !payload || Number(payload.chatId) !== chatId) return;
      const mid = Number(payload.id) || 0;
      const lang = payload.lang ? String(payload.lang) : "";
      if (!mid || !lang) return;
      const incoming = {
        [lang]: { status: payload.status, message: payload.message || undefined },
      };
      setMessages((prev) => {
        const target = prev.find((m) => m && Number(m.id) === mid);
        if (!target) return prev;
        const next = patchMessageById(prev, mid, {
          translations: mergeTranslations(target.translations, incoming),
        });
        writeChatCache(chatId, taskMetaRef.current, next);
        return next;
      });
    } catch (e) {}
  });

  // Язык чтения сменили в другой вкладке/на другом устройстве.
  useSocketEvent("chat_translation_changed", (payload) => {
    try {
      if (!payload || Number(payload.chatId) !== chatIdNum) return;
      const lang = payload.translateTo || null;
      setTaskMeta((prev) =>
        prev
          ? {
              ...prev,
              translateTo: lang,
              translateFrom: payload.translateFrom || null,
              translateWrite: payload.translateWrite !== false,
            }
          : prev,
      );
    } catch (e) {}
  });

  useSocketEvent("delete_message", (payload) => {
    try {
      const chatId = chatIdNum;
      if (!chatId) return;
      const pChatId = payload && payload.chatId ? Number(payload.chatId) : 0;
      if (pChatId !== chatId) return;

      const mid = payload && payload.id ? Number(payload.id) : 0;
      if (!mid) return;
      deletedMessageIdsRef.current.add(mid);

      setMessages((prev) => {
        const next = markDeletedById(prev, mid);
        writeChatCache(chatId, taskMetaRef.current, next);
        return next;
      });
    } catch (e) {}
  });


  // WidgetsUpdaterKafka: в каком сообщении какую карточку и чем обновить.
  useSocketEvent("update_message_files_meta", (payload) => {
    if (!chatIdNum || !payload || Number(payload.chatId) !== chatIdNum) return;
    applyCardUpdates([payload]);
  });

  useSocketEvent("update_emojies_in_task", (payload) => {
    try {
      const chatId = chatIdNum;
      if (!chatId) return;
      const pChatId = payload && payload.chatId ? Number(payload.chatId) : 0;
      if (pChatId !== chatId) return;

      const mid = payload && payload.messageId ? Number(payload.messageId) : 0;
      const emojies =
        payload && payload.emojies_data ? payload.emojies_data : null;
      if (!mid || !emojies) return;

      setMessages((prev) => {
        const next = replaceEmojiesById(prev, mid, emojies);
        writeChatCache(chatId, taskMetaRef.current, next);
        return next;
      });
    } catch (e) {}
  });

  // Catch up only after a real reconnect. The initial REST load already gives
  // us the current tail, so syncing on the first connected render is redundant.
  useEffect(() => {
    if (!socketCtx || !socketCtx.connected) return;
    if (!chatIdNum) return;
    const socketId = socketCtx.socketId || "connected";
    const previous = socketSyncRef.current;
    if (previous.chatId !== chatIdNum) {
      socketSyncRef.current = { chatId: chatIdNum, socketId: socketId };
      return;
    }
    if (previous.socketId === socketId) return;
    socketSyncRef.current = { chatId: chatIdNum, socketId: socketId };
    syncLatest("socketCtx");
  }, [socketCtx && socketCtx.connected, socketCtx && socketCtx.socketId, chatIdNum]);

  // A resume may retain the same Socket.IO id (the transport survived) while
  // the browser missed application events. SocketProvider advances this epoch
  // only after the channel was probed or rebuilt, so REST remains the source
  // of truth for the active chat.
  useEffect(() => {
    const recoveryEpoch = Number((socketCtx && socketCtx.recoveryEpoch) || 0);
    if (!chatIdNum || recoveryEpoch < 1) return;
    if (resumeSyncEpochRef.current === recoveryEpoch) return;
    resumeSyncEpochRef.current = recoveryEpoch;
    syncLatest("socket_resume");
    if (scheduleMarkChatReadRef.current) {
      scheduleMarkChatReadRef.current(messagesRef.current || []);
    }
  }, [chatIdNum, socketCtx && socketCtx.recoveryEpoch]);

  // extra catch-up when tab becomes visible (in case socket events were missed)
  useEffect(() => {
    if (!chatIdNum) return;

    function onVis() {
      if (typeof document === "undefined") return;
      if (document.visibilityState === "visible") {
        syncLatest("visibility");
        // syncLatest идёт ДЕЛЬТОЙ (after=maxLoadedId), и на пустой дельте не
        // дошлёт ничего: сообщение, доехавшее по сокету при скрытой вкладке,
        // уже лежит в списке. Поэтому курсор досылаем явно, по всему списку.
        if (scheduleMarkChatReadRef.current) {
          scheduleMarkChatReadRef.current(messagesRef.current || []);
        }
      }
    }

    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", onVis);
    }
    return () => {
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVis);
      }
    };
  }, [chatIdNum]);

  // Phase 3b: the 15s polling interval was removed. Catch-up is now event-driven
  // — socket reconnect (socketCtx effect) and tab-visibility both fire a delta
  // syncLatest, which covers the rare missed socket delivery without polling.

  // --------------------------
  // RESEND UNSYNC on open (task-specific)
  // --------------------------
  useEffect(() => {
    if (!socket) return;
    if (!chatIdNum) return;
    if (!currentUser) return;

    const chatId = chatIdNum;

    const unsync = readUnsync();
    const list = unsync && unsync.messages ? unsync.messages : [];
    if (!list || list.length === 0) return;

    const toResend = list.filter(function (m) {
      return Number(m.chatId) === chatId;
    });

    if (toResend.length === 0) return;

    toResend.forEach(function (item) {
      setMessages(function (prev) {
        const next = upsertMessage(prev, item);
        writeChatCache(chatId, taskMetaRef.current, next);
        return next;
      });

      const payloadToSend = {
        ...item,
        clientSocketId: socket && socket.id ? socket.id : null,
      };
      rest
        .post("/add_message", payloadToSend)
        .then(function (resp) {
          const response = resp && resp.data ? resp.data : null;
          if (response && response.status === "ok" && response.id) {
            const realId = Number(response.id);

            setMessages(function (prev) {
              const next = upsertMessage(prev, {
                clientId: item.clientId,
                id: realId,
                delivered: true,
                createdAt:
                  response.createdAt ||
                  item.createdAt ||
                  buildLocalMessageCreatedAt(Date.now()),
                ...(Array.isArray(response.filesMeta)
                  ? { filesMeta: response.filesMeta }
                  : {}),
              });
              writeChatCache(chatId, taskMetaRef.current, next);
              return next;
            });

            const current = readUnsync();
            const filtered = (current.messages || []).filter(function (m) {
              return String(m.clientId || "") !== String(item.clientId);
            });
            writeUnsync(filtered);
          }
        })
        .catch(function () {});
    });
  }, [socket, chatIdNum, currentUser]);

  // --------------------------
  // ACTIONS (send/edit/delete/typing)
  // --------------------------
  function isBrowserFile(v) {
    if (typeof File === "undefined") return false;
    return v instanceof File;
  }

  function attachmentFileOf(v) {
    if (isBrowserFile(v)) return v;
    return v && isBrowserFile(v.file) ? v.file : null;
  }

  function attachmentImageMetaOf(v) {
    const imageWidth = Number(v && v.imageWidth);
    const imageHeight = Number(v && v.imageHeight);
    return imageWidth > 0 && imageHeight > 0
      ? { imageWidth: imageWidth, imageHeight: imageHeight }
      : null;
  }

  // Явный вид вложения, если отправитель его знает (сейчас это только
  // голосовое). Остальное классифицирует сервер при записи сообщения —
  // services/attachment_kinds.py.
  function attachmentKindOf(file) {
    return file && typeof file.attachmentKind === "string" ? file.attachmentKind : "";
  }

  function buildUploadingFilesMeta(fileList, clientId) {
    const urlsToRevoke = [];
    const meta = (fileList || []).map(function (f, idx) {
      const file = attachmentFileOf(f);
      const name = file && typeof file.name === "string" ? file.name : "file";
      const mime = file && typeof file.type === "string" ? file.type : "";
      const size = file && typeof file.size === "number" ? file.size : null;
      const kind = attachmentKindOf(f);
      const localId = String(clientId) + "_f" + String(idx);

      let localUrl = null;
      try {
        if (typeof URL !== "undefined" && URL.createObjectURL) {
          localUrl = URL.createObjectURL(file);
          urlsToRevoke.push(localUrl);
        }
      } catch (e) {
        localUrl = null;
      }

      const entry = {
        id: 0,
        name: name,
        size: size,
        mime: mime,
        filePath: localUrl,
        thumbPath: localUrl,
        localId: localId,
        uploading: true,
        uploadError: false,
      };
      if (kind) entry.kind = kind;
      const imageMeta = attachmentImageMetaOf(f);
      if (imageMeta) entry.meta = imageMeta;
      return entry;
    });

    return { meta, urlsToRevoke };
  }

  async function uploadAttachedFiles(fileList, projectId, taskId, chatId) {
    const list = Array.isArray(fileList) ? fileList : [];
    const out = [];

    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      const fd = new FormData();
      fd.append("uploadFile", f, f.name);
      fd.append("source", "chat");
      fd.append("sourceId", String(chatId));

      const resp = await rest.post("/add_file", fd, {
        onUploadProgress: function () {},
      });
      const rsp = resp && resp.data ? resp.data : {};

      const meta = {
        id: rsp.fileId,
        name: rsp.fileName,
        size: f && typeof f.size === "number" ? f.size : null,
        mime: f && typeof f.type === "string" ? f.type : "",
        meta: rsp && typeof rsp.meta === "object" && rsp.meta ? rsp.meta : {},
      };
      // Голосовое сообщение сервер по файлу от обычного аудио не отличит —
      // метку ставит отправитель (см. useVoiceRecorder.js).
      const kind = attachmentKindOf(f);
      if (kind) meta.kind = kind;
      out.push(meta);
    }

    return out;
  }

  function sendMessage(newText, helperProps, attachedFilesOrMeta, ctxOverride) {
    // ctxOverride lets a draft send target the freshly created chat before the
    // parent has switched activeChat to it (chatIdNum is still 0 at that point).
    const ctx =
      ctxOverride && typeof ctxOverride === "object" ? ctxOverride : null;
    const chatId = ctx ? Number(ctx.chatId || 0) : chatIdNum;
    if (!chatId) return false;
    if (!currentUser) return false;

    const taskId = ctx ? Number(ctx.taskId || 0) : taskIdNum;
    const projectId = ctx ? Number(ctx.projectId || 0) : projectIdNum;

    // Sending may finish after switching chats or after creating a draft chat.
    // Read that chat's latest localStorage snapshot when it is no longer shown.
    function setMessages(updater) {
      if (mountedRef.current && activeChatIdRef.current === chatId) {
        const prev = messageStateRef.current.chatId === chatId
          ? messageStateRef.current.items
          : EMPTY_MESSAGES;
        const next = updater(prev);
        const snapshot = { chatId, items: next };
        messageStateRef.current = snapshot;
        messagesRef.current = next;
        setMessageState(snapshot);
        return next;
      }
      const cached = readChatCache(chatId);
      return updater(cached ? cached.messages : EMPTY_MESSAGES);
    }

    function sendTaskMeta() {
      if (mountedRef.current && activeChatIdRef.current === chatId) {
        return taskMetaRef.current;
      }
      const cached = readChatCache(chatId);
      return cached ? cached.task : { chatId, taskId, projectId };
    }

    trackGaEvent("send_message", { chat_type: taskId ? "task" : "chat" });

    const tempDate = new Date();
    const clientId = makeClientId();
    const optimisticCreatedAt = buildLocalMessageCreatedAt(tempDate);

    // Исходящий перевод включён: пузырь показывает «Переводится…», пока сервер не вернёт текст.
    const willTranslateOut =
      Boolean(translateTo && translateFrom && translateWrite && translateFrom !== translateTo) &&
      /\p{L}/u.test(String(newText || "").replace(/<[^>]+>/g, " ")) &&
      !String(newText || "").replace(/<[^>]+>/g, " ").trim().startsWith("/");

    // Ответ сервера: если сообщение переведено при отправке, заменяем текст пузыря.
    function sendResultPatch(response) {
      return typeof response.message === "string"
        ? { message: response.message, originalText: newText, outTranslating: false }
        : { outTranslating: false };
    }

    // Перевод не удался: сообщение не отправлено, пользователь выберет «повторить» или «как есть».
    function handleSendError(err) {
      const data = err && err.response && err.response.data;
      if (!data || data.message !== "translation_failed") return;
      setMessages(function (prev) {
        const next = upsertMessage(prev, {
          clientId: clientId,
          outTranslating: false,
          outTranslationFailed: true,
        });
        writeChatCache(chatId, sendTaskMeta(), next);
        return next;
      });
      const current = readUnsync();
      writeUnsync(
        (current.messages || []).filter(function (m) {
          return String(m.clientId || "") !== String(clientId);
        }),
      );
    }

    clearNeedsAnswerLocal();

    const arr = Array.isArray(attachedFilesOrMeta) ? attachedFilesOrMeta : [];
    const attachmentDrafts = arr.filter(attachmentFileOf);
    const attachedFiles = attachmentDrafts
      .map(attachmentFileOf)
      .filter(Boolean);
    const alreadyMeta = arr.filter(function (x) {
      return !attachmentFileOf(x);
    });

    const uploadingBuilt =
      attachedFiles.length > 0
        ? buildUploadingFilesMeta(attachmentDrafts, clientId)
        : null;
    const initialFilesMeta =
      uploadingBuilt && uploadingBuilt.meta ? uploadingBuilt.meta : alreadyMeta;

    const hasSticker = alreadyMeta.some(function (m) {
      return m && m.kind === "sticker";
    });
    const previewText =
      !String(newText || "").trim() && hasSticker ? "Стикер" : newText;

    const answerFlag = helperProps && helperProps.action === "answer";
    const answerId = answerFlag ? Number(helperProps.quoteId || 0) : null;
    const answerText = answerFlag ? String(helperProps.quoteText || "") : "";
    const answerName = answerFlag ? String(helperProps.quoteName || "") : "";

    const payload = {
      clientId: clientId,
      id: null,

      userId: currentUser.id,
      userName: currentUserDisplayName,
      userPic: currentUser.userPic,

      message: newText,
      chatId: chatId,
      taskId: taskId,
      projectId: projectId,
      filesMeta: Array.isArray(initialFilesMeta) ? initialFilesMeta : [],

      answerFlag: answerFlag,
      answerId: answerId,
      // For immediate quote rendering (before server enrich):
      answerMessage: answerText,
      answerUserName: answerName,
      // keep legacy helper fields (may be used elsewhere)
      answerText: answerText,
      answerName: answerName,

      delivered: false,
      deleted: false,

      createdAt: optimisticCreatedAt,
    };

    setMessages(function (prev) {
      const next = upsertMessage(prev, willTranslateOut ? { ...payload, outTranslating: true } : payload);
      writeChatCache(chatId, sendTaskMeta(), next);
      return next;
    });

    // Outgoing message from the OPEN chat -> "send" sound.
    playSound("send");

    // Optimistically fan out to the chat list (sidebar / messages list preview)
    // so the last-message preview updates instantly on send, without waiting for
    // the server's "new_message" socket echo (which may be delayed/gated). The
    // later echo will reconcile message id/timestamp harmlessly.
    if (messageActivityRef.current) {
      messageActivityRef.current({
        chatId,
        taskId,
        projectId,
        message: previewText,
        author: currentUserDisplayName,
        messageId: null,
        createdAt: optimisticCreatedAt,
      });
    }

    // If we have local File objects: upload first, keep the message visible with loaders.
    if (attachedFiles.length > 0) {
      (async function () {
        try {
          const uploadedMeta = await uploadAttachedFiles(
            attachedFiles,
            projectId,
            taskId,
            chatId,
          );

          // cleanup object urls
          if (uploadingBuilt && uploadingBuilt.urlsToRevoke) {
            uploadingBuilt.urlsToRevoke.forEach(function (u) {
              try {
                if (typeof URL !== "undefined" && URL.revokeObjectURL) {
                  URL.revokeObjectURL(u);
                }
              } catch (e) {}
            });
          }

          // patch local message to real file meta
          setMessages(function (prev) {
            const next = upsertMessage(prev, {
              clientId: clientId,
              filesMeta: uploadedMeta,
            });
            writeChatCache(chatId, sendTaskMeta(), next);
            return next;
          });

          const payloadToSend = { ...payload, filesMeta: uploadedMeta };

          const unsync = readUnsync();
          const nextUnsync = (unsync.messages || []).slice();
          nextUnsync.push(payloadToSend);
          writeUnsync(nextUnsync);

          const payloadToSendWithSocket = {
            ...payloadToSend,
            clientSocketId: socket && socket.id ? socket.id : null,
          };
          rest
            .post("/add_message", payloadToSendWithSocket)
            .then(function (resp) {
              const response = resp && resp.data ? resp.data : null;
              if (response && response.status === "ok" && response.id) {
                const realId = Number(response.id);

                setMessages(function (prev) {
                  const next = upsertMessage(prev, {
                    clientId: clientId,
                    id: realId,
                    delivered: true,
                    createdAt: response.createdAt || optimisticCreatedAt,
                    ...sendResultPatch(response),
                    ...(Array.isArray(response.filesMeta)
                      ? { filesMeta: response.filesMeta }
                      : {}),
                  });
                  writeChatCache(chatId, sendTaskMeta(), next);
                  return next;
                });

                const current = readUnsync();
                const filtered = (current.messages || []).filter(function (m) {
                  return String(m.clientId || "") !== String(clientId);
                });
                writeUnsync(filtered);
              }
            })
            .catch(handleSendError);
        } catch (e) {
          // cleanup object urls (still)
          if (uploadingBuilt && uploadingBuilt.urlsToRevoke) {
            uploadingBuilt.urlsToRevoke.forEach(function (u) {
              try {
                if (typeof URL !== "undefined" && URL.revokeObjectURL) {
                  URL.revokeObjectURL(u);
                }
              } catch (e2) {}
            });
          }

          // mark attachments as failed (keep preview src if any)
          setMessages(function (prev) {
            const failedMeta = (initialFilesMeta || []).map(function (m) {
              if (!m || typeof m !== "object") return m;
              return { ...m, uploading: false, uploadError: true };
            });
            const next = upsertMessage(prev, {
              clientId: clientId,
              filesMeta: failedMeta,
            });
            writeChatCache(chatId, sendTaskMeta(), next);
            return next;
          });
        }
      })();

      return true;
    }

    // No local files: keep existing behavior
    const unsync = readUnsync();
    const nextUnsync = (unsync.messages || []).slice();
    nextUnsync.push(payload);
    writeUnsync(nextUnsync);

    const payloadWithSocket = {
      ...payload,
      clientSocketId: socket && socket.id ? socket.id : null,
    };
    rest
      .post("/add_message", payloadWithSocket)
      .then(function (resp) {
        const response = resp && resp.data ? resp.data : null;
        if (response && response.status === "ok" && response.id) {
          const realId = Number(response.id);

          setMessages(function (prev) {
            const next = upsertMessage(prev, {
              clientId: clientId,
              id: realId,
              delivered: true,
              createdAt: response.createdAt || optimisticCreatedAt,
              ...sendResultPatch(response),
              ...(Array.isArray(response.filesMeta)
                ? { filesMeta: response.filesMeta }
                : {}),
            });
            writeChatCache(chatId, sendTaskMeta(), next);
            return next;
          });

          const current = readUnsync();
          const filtered = (current.messages || []).filter(function (m) {
            return String(m.clientId || "") !== String(clientId);
          });
          writeUnsync(filtered);
        }
      })
      .catch(handleSendError);

    return true;
  }

  // «Повторить» / «Отправить как есть» для сообщения, которое не удалось перевести.
  function retryOutgoingMessage(item, asIs) {
    if (!item || !item.clientId || !chatIdNum) return;
    const chatId = chatIdNum;
    function patch(fields) {
      setMessages(function (prev) {
        const next = upsertMessage(prev, { clientId: item.clientId, ...fields });
        writeChatCache(chatId, taskMetaRef.current, next);
        return next;
      });
    }
    patch({ outTranslationFailed: false, outTranslating: !asIs });
    rest
      .post("/add_message", {
        clientId: item.clientId,
        chatId: chatId,
        taskId: taskIdNum,
        message: item.message,
        filesMeta: Array.isArray(item.filesMeta) ? item.filesMeta : [],
        answerFlag: Boolean(item.answerId),
        answerId: item.answerId || null,
        skipTranslation: Boolean(asIs),
        clientSocketId: socket && socket.id ? socket.id : null,
      })
      .then(function (resp) {
        const response = resp && resp.data ? resp.data : null;
        if (response && response.status === "ok" && response.id) {
          patch({
            id: Number(response.id),
            delivered: true,
            createdAt: response.createdAt || item.createdAt,
            outTranslating: false,
            ...(typeof response.message === "string"
              ? { message: response.message, originalText: item.message }
              : {}),
          });
        }
      })
      .catch(function (err) {
        const data = err && err.response && err.response.data;
        patch({
          outTranslating: false,
          outTranslationFailed: Boolean(data && data.message === "translation_failed"),
        });
      });
  }

  // Entry point used by the composer. For a normal chat it sends directly; for a
  // draft it first creates the real chat, then sends the message against it and
  // navigates to the chat route (the parent's routeChatId effect activates it).
  function handleSendMessage(newText, helperProps, attachedFilesOrMeta) {
    if (!isDraft) {
      return sendMessage(newText, helperProps, attachedFilesOrMeta);
    }

    if (draftSendingRef.current) return false;
    if (!currentUser) return false;
    if (typeof onCreateDraftChat !== "function") return false;

    const counterpartUserId =
      activeChat && activeChat.counterpartUserId
        ? Number(activeChat.counterpartUserId)
        : 0;
    if (!counterpartUserId) return false;

    draftSendingRef.current = true;
    return Promise.resolve(onCreateDraftChat(counterpartUserId))
      .then(function (createdChat) {
        if (!createdChat || !createdChat.chatId) return false;

        // Send against the real chat id. The optimistic message is written to
        // the new chat's cache, so when the parent switches activeChat to it the
        // load effect restores it from cache instantly (no flicker).
        const accepted = sendMessage(newText, helperProps, attachedFilesOrMeta, {
          chatId: Number(createdChat.chatId),
          taskId: createdChat.taskId ? Number(createdChat.taskId) : 0,
          projectId: createdChat.projectId ? Number(createdChat.projectId) : 0,
        });

        if (accepted === false) return false;

        // Всплывающее окно остаётся на месте, мессенджер переходит на адрес чата.
        if (onDraftChatCreated) onDraftChatCreated(createdChat);
        else navigate(`/web_app/messages/chat/${createdChat.chatId}`, {
          replace: true,
        });
        return accepted;
      })
      .catch(function () {
        return false;
      })
      .finally(function () {
        draftSendingRef.current = false;
      });
  }

  // Перевод одного сообщения по запросу: старое (написано до включения
  // переводчика) или «повторить» после сбоя. Готовый текст придёт событием
  // message_translated; ответ HTTP может сразу содержать готовый перевод.
  function requestTranslation(item) {
    const mid = item && item.id ? Number(item.id) : 0;
    const lang = translateTo;
    if (!mid || !lang || !chatIdNum) return;
    const chatId = chatIdNum;
    function setEntry(entry) {
      setMessages(function (prev) {
        const cur = prev.find(function (m) {
          return m && Number(m.id) === mid;
        });
        if (!cur) return prev;
        const next = patchMessageById(prev, mid, {
          translations: { ...(cur.translations || {}), [lang]: entry },
        });
        writeChatCache(chatId, taskMetaRef.current, next);
        return next;
      });
    }
    setEntry({ status: "pending" });
    rest
      .post("/message/translate", { id: mid })
      .then(function (rsp) {
        const translations = rsp && rsp.data ? rsp.data.translations : null;
        // pending в ответе значит «воркер запущен» — итог придёт сокетом.
        // Пусто — переводить нечего (например, только эмодзи).
        setEntry(translations && translations[lang] ? translations[lang] : { status: "same" });
      })
      .catch(function () {
        setEntry({ status: "failed" });
      });
  }

  // Перевод пачки сообщений, загруженных на экране: чужие, с текстом, без
  // готового перевода. Сервер сам пропускает уже переведённое; итог приходит
  // событиями message_translated.
  function translateLoadedMessages() {
    const lang = translateTo;
    const chatId = chatIdNum;
    const me = currentUser && Number(currentUser.id);
    if (!lang || !chatId || !me) return;
    const ids = (messagesRef.current || [])
      .filter(function (m) {
        if (!m || !m.id || Number(m.id) <= 0 || m.deleted || m.kind === "system_card") return false;
        if (Number(m.userId) === me || !m.message) return false;
        const entry = m.translations ? m.translations[lang] : null;
        return !entry || entry.status === "failed";
      })
      .slice(-20)
      .map(function (m) {
        return Number(m.id);
      });
    if (!ids.length) return;
    rest
      .post("/message/translate_batch", {
        chatId: chatId,
        ids: ids,
      })
      .then(function (rsp) {
        const map = (rsp && rsp.data && rsp.data.translations) || {};
        setMessages(function (prev) {
          let next = prev;
          ids.forEach(function (mid) {
            const cur = next.find(function (m) {
              return m && Number(m.id) === mid;
            });
            if (!cur || !(String(mid) in map)) return;
            const view = map[String(mid)];
            const entry = view && view[lang] ? view[lang] : { status: "same" };
            // Готовый перевод не откатываем назад в pending.
            next = patchMessageById(next, mid, {
              translations: mergeTranslations(cur.translations, { [lang]: entry }),
            });
          });
          return next;
        });
      })
      .catch(function () {});
  }
  const translateLoadedRef = useRef({});
  translateLoadedRef.current = { run: translateLoadedMessages, reload: function () { loadMessagesPage(1, true); } };

  useEffect(function () {
    function onSaved(e) {
      if (e && e.detail && Number(e.detail.chatId) === chatIdNum) {
        // История на новом языке (что уже переведено) + перевод видимых сообщений.
        if (chatLoadedRef.current) translateLoadedRef.current.reload();
        translateLoadedRef.current.run();
      }
    }
    window.addEventListener(TRANSLATION_SAVED_EVENT, onSaved);
    return function () {
      window.removeEventListener(TRANSLATION_SAVED_EVENT, onSaved);
    };
  }, [chatIdNum]);

  useEffect(function () {
    setTranslationWidgetOpen(false);
  }, [chatIdNum]);

  function saveTranslation(patch) {
    if (translationBusy || !chatIdNum) return;
    setTranslationBusy(true);
    changeChatTranslation(chatIdNum, patch, {
      translateTo: translateTo,
      translateFrom: translateFrom,
      translateWrite: translateWrite,
    })
      .catch(function () {
        if (typeof showSnackbar === "function") {
          showSnackbar(
            t(
              "project.task.messages.translation.saveError",
              "Unable to change the translation language",
            ),
            "error",
          );
        }
      })
      .finally(function () {
        setTranslationBusy(false);
      });
  }

  function changeTranslateFrom(lang) {
    if (lang === translateFrom) return;
    saveTranslation({ from: lang });
  }

  function changeTranslateTo(lang) {
    if (lang === translateTo) return;
    saveTranslation({ language: lang });
  }

  function changeTranslateWrite(value) {
    saveTranslation({ write: Boolean(value) });
  }

  // Кнопка «Переводчик»: сразу включаем перевод на язык приложения, а язык собеседника
  // сервер определяет сам; обе стороны можно заменить в виджете.
  function enableTranslation() {
    setTranslationWidgetOpen(true);
    if (!translateTo) saveTranslation({ language: appTranslationLanguage(i18n.language) });
  }

  function closeTranslationWidget() {
    setTranslationWidgetOpen(false);
    if (translateTo) changeTranslateTo(null);
  }

  function editMessage(id, newText) {
    if (!chatIdNum) return;

    const chatId = chatIdNum;
    const taskId = taskIdNum;
    const messageId = id ? Number(id) : 0;
    if (!messageId) return;

    const before = (messagesRef.current || []).find(function (m) {
      return m && Number(m.id) === messageId;
    });
    const wasTranslated = Boolean(before && before.originalText);

    setMessages(function (prev) {
      // Правка обесценивает прежние переводы (новые сервер разошлёт сам).
      const next = patchMessageById(prev, messageId, {
        message: newText,
        updateFlag: true,
        translations: null,
        ...(wasTranslated ? { originalText: newText, outTranslating: true } : {}),
      });
      writeChatCache(chatId, taskMetaRef.current, next);
      return next;
    });

    rest
      .post("/edit_message", {
        id: messageId,
        message: newText,
        chatId: chatId,
        taskId: taskId,
        clientSocketId: socket && socket.id ? socket.id : null,
      })
      .then(function (resp) {
        if (!wasTranslated) return;
        const translated = resp && resp.data ? resp.data.message : null;
        setMessages(function (prev) {
          const next = patchMessageById(prev, messageId, {
            outTranslating: false,
            ...(typeof translated === "string" ? { message: translated } : {}),
          });
          writeChatCache(chatId, taskMetaRef.current, next);
          return next;
        });
      })
      .catch(function (err) {
        const data = err && err.response && err.response.data;
        if (!wasTranslated || !data || data.message !== "translation_failed") return;
        // Не перевелось: возвращаем прежний текст и оригинал.
        setMessages(function (prev) {
          const next = patchMessageById(prev, messageId, {
            message: before.message,
            originalText: before.originalText,
            outTranslating: false,
          });
          writeChatCache(chatId, taskMetaRef.current, next);
          return next;
        });
        if (typeof showSnackbar === "function") {
          showSnackbar(t("project.task.messages.translation.outFailed", "Couldn't translate"), "error");
        }
      });
  }

  function deleteMessage(id) {
    if (!chatIdNum) return;

    const chatId = chatIdNum;
    const taskId = taskIdNum;
    const messageId = id ? Number(id) : 0;
    if (!messageId) return;
    deletedMessageIdsRef.current.add(messageId);

    setMessages(function (prev) {
      const next = markDeletedById(prev, messageId);
      writeChatCache(chatId, taskMetaRef.current, next);
      return next;
    });

    rest
      .post("/delete_message", {
        id: messageId,
        chatId: chatId,
        taskId: taskId,
        clientSocketId: socket && socket.id ? socket.id : null,
      })
      .catch(function () {});
  }

  function deleteOptimisticMessage(clientId) {
    if (!clientId) return;
    setMessages(function (prev) {
      const next = prev.filter(
        (m) => String(m.clientId || "") !== String(clientId),
      );
      writeChatCache(chatIdNum, taskMetaRef.current, next);
      return next;
    });
  }

  function sendTyping() {
    if (!socket) return;
    if (!chatIdNum) return;
    if (!currentUser) return;

    emitSafe(
      "typing_message",
      {
        userId: currentUser.id,
        name: currentUserDisplayName,
        firstName: formatUserFirstName(currentUser, currentUser?.name),
        chatId: chatIdNum,
        taskId: taskIdNum,
      },
      { requireConnection: false },
    );
  }

  // --------------------------
  // UI helpers
  // --------------------------
  if (!activeChat) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center">
        <div className="max-w-md">
          <div className="text-lg font-semibold text-gray-900 dark:text-slate-200">
            {t("messages.chooseChat", "Choose a chat to start messaging")}
          </div>
        </div>
      </div>
    );
  }

  const hasMatchingTaskMeta =
    taskMeta &&
    Number(
      (taskMeta.chatId != null ? taskMeta.chatId : taskMeta.id) || 0,
    ) === Number(chatIdNum || 0);
  const headerTaskName =
    hasMatchingTaskMeta && taskMeta && taskMeta.name
      ? taskMeta.name
      : activeChat.taskName
        ? activeChat.taskName
        : t("messages.emptyTaskName", "Untitled");
  const headerChatType =
    activeChat && typeof activeChat.chatType === "string"
      ? activeChat.chatType
      : "task";
  const headerChannelType =
    hasMatchingTaskMeta && taskMeta && typeof taskMeta.clientChannelType === "string"
      ? taskMeta.clientChannelType
      : activeChat && typeof activeChat.channelType === "string"
        ? activeChat.channelType
        : "";
  const headerDisplayName =
    headerChatType === "direct"
      ? formatUserDisplayName(
          (activeChat && activeChat.counterpart) || activeChat,
          headerTaskName,
        )
      : headerTaskName;
  const headerAvatarSrc = getChatImage({
    ...(activeChat || {}),
    ...(hasMatchingTaskMeta && taskMeta ? taskMeta : {}),
    chatType: headerChatType,
  });
  const headerAvatarFallback = getInitials(
    headerTaskName,
    headerChatType === "direct" ? "?" : "#",
  );
  const headerTaskId = Number(
    (hasMatchingTaskMeta && taskMeta && taskMeta.taskId != null
      ? taskMeta.taskId
      : activeChat.taskId) || 0,
  );
  const canOpenTask = Boolean(
    headerChatType === "task" &&
    headerTaskId > 0,
  );

  const taskSubscribersRaw =
    taskMeta && Array.isArray(taskMeta.subscribers) ? taskMeta.subscribers : [];

  const activeSubscribers = taskSubscribersRaw.filter(function (s) {
    if (!s) return false;
    if (typeof s.active === "boolean") return s.active;
    if (typeof s.active === "string") return !!s.active;
    return true;
  });

  function openTask() {
    if (!canOpenTask) return;
    openTaskCard(headerTaskId);
  }

  function toggleChatMenu() {
    if (chatMenuAnchor) {
      setChatMenuAnchor(null);
      return;
    }
    const node = chatMenuButtonRef.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    // Якорим по левому нижнему углу кнопки: ContextMenu сам выберет сторону,
    // если снизу или справа не хватает места (см. ProjectMenu.jsx).
    setChatMenuAnchor({ x: rect.left, y: rect.bottom });
  }

  function closeChatMenu() {
    setChatMenuAnchor(null);
  }

  const widgetVisible = !isDraft && (translationWidgetOpen || Boolean(translateTo));
  const chatMenuItems = [];
  if (typeof onOpenChatMessageSearch === "function") {
    chatMenuItems.push({
      id: "search",
      label: t("messages.chatMessageSearch.title", { defaultValue: "Поиск по переписке" }),
      icon: <MagnifyingGlassIcon className="h-4 w-4" aria-hidden="true" />,
      onClick: onOpenChatMessageSearch,
    });
  }
  if (chatIdNum > 0 && !isDraft) {
    chatMenuItems.push({
      id: "translate",
      label: translateTo
        ? t("project.task.messages.translation.menuOn", {
            defaultValue: "Translation: {{language}}",
            language: translationLanguageName(translateTo),
          })
        : t("project.task.messages.translation.title", "Translate messages"),
      icon: <LanguageIcon className="h-4 w-4" aria-hidden="true" />,
      onClick: enableTranslation,
    });
  }
  if (typeof onOpenChatSettings === "function") {
    chatMenuItems.push({
      id: "info",
      label: t("messages.chatSettings.menu.info", { defaultValue: "Инфо" }),
      icon: <InformationCircleIcon className="h-4 w-4" aria-hidden="true" />,
      onClick: onOpenChatSettings,
    });
  }

  const canOpenChatMenu = chatMenuItems.length > 0;

  function renderChatMenuButton(className) {
    if (!canOpenChatMenu) return null;

    return (
      <button
        ref={chatMenuButtonRef}
        type="button"
        onClick={toggleChatMenu}
        title={t("messages.chatSettings.menu.openTitle", { defaultValue: "Меню чата" })}
        aria-label={t("messages.chatSettings.menu.openTitle", { defaultValue: "Меню чата" })}
        aria-haspopup="menu"
        aria-expanded={chatMenuAnchor ? "true" : "false"}
        className={[
          "inline-flex items-center justify-center rounded-md p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer transition-colors duration-200",
          "dark:text-slate-300 dark:hover:bg-slate-800",
          className || "",
        ].join(" ")}
      >
        <EllipsisVerticalIcon className="h-5 w-5" aria-hidden="true" />
      </button>
    );
  }

  function renderChatTab(tab) {
    const isActive = activeChatTab === tab.id;
    const isTeamTab = tab.id === "internal";
    const tabSubscribers = isTeamTab
      ? activeChatTab === "internal"
        ? activeSubscribers
        : taskSubscribersForTabs
      : [];
    const shouldShowMembers = isTeamTab && tabSubscribers.length > 0;

    return (
      <button
        key={tab.id}
        type="button"
        onClick={function () { onChatTabChange && onChatTabChange(tab.id); }}
        className={[
          "flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors duration-150 cursor-pointer",
          isActive
            ? "bg-[#1f293e] text-white dark:bg-[#1f293e] dark:text-white"
            : "text-gray-500 hover:bg-gray-100 hover:text-gray-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white",
        ].join(" ")}
      >
        {tab.icon ? <tab.icon className="h-4 w-4 shrink-0" /> : null}
        <div className={shouldShowMembers ? "min-w-0 text-left leading-tight" : "min-w-0"}>
          <span className="block truncate">{tab.label}</span>
          {shouldShowMembers ? (
            <ChatMembersBar subscribers={tabSubscribers} presenceMap={headerPresenceMap} />
          ) : null}
        </div>
      </button>
    );
  }

  return (
    <div data-chat-pane className="flex h-full flex-col relative overflow-hidden">
      {!showHeader && showMembersBar ? (
        <div className="flex h-14 shrink-0 items-center border-b border-gray-200 px-4 dark:border-gray-800">
          {chatTabs && chatTabs.length > 0 ? (
            <>
              <div className="flex flex-1 min-w-0 gap-1">
                {chatTabs.map(renderChatTab)}
              </div>
              <div className="shrink-0 flex items-center gap-1 ml-2">
                {renderChatMenuButton()}
              </div>
            </>
          ) : (
            <>
              <div className="flex flex-1 items-center">
                {onToggleSidebar ? (
                  <button
                    type="button"
                    onClick={onToggleSidebar}
                    title="Список каналов"
                    className="relative cursor-pointer rounded-md p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white transition-colors duration-200"
                  >
                    <Bars3Icon className="h-5 w-5" />
                    {sidebarUnread > 0 ? (
                      <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-indigo-500 px-1 text-[10px] font-semibold leading-none text-white">
                        {sidebarUnread > 99 ? "99+" : sidebarUnread}
                      </span>
                    ) : null}
                  </button>
                ) : null}
              </div>
              <div className="flex justify-center">
                {activeSubscribers.length > 0 ? (
                  <ChatMembersBar subscribers={activeSubscribers} presenceMap={headerPresenceMap} />
                ) : null}
              </div>
              <div className="flex flex-1 items-center justify-end gap-0.5">
                {renderChatMenuButton()}
              </div>
            </>
          )}
          <ContextMenu
            isOpen={!!chatMenuAnchor}
            anchorPoint={chatMenuAnchor}
            items={chatMenuItems}
            onClose={closeChatMenu}
          />
        </div>
      ) : null}
      {showHeader ? (
        <div className="m-2 h-14 shrink-0 rounded-2xl bg-white px-3 shadow-sm dark:border-b dark:border-gray-800 dark:bg-transparent">
          <div className="flex h-full items-center">

            {isMobile && !compactTaskSheetHeader ? (
              <button
                type="button"
                onClick={onCloseMobile}
                className="cursor-pointer rounded-md p-2 text-gray-600 hover:bg-gray-100 hover:text-gray-900 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white focus:outline-2 focus:outline-offset-2 focus:outline-indigo-500 transition"
                aria-label={t("messages.back", "Back")}
                title={t("messages.back", "Back")}
              >
                <ArrowLeftIcon className="h-6 w-6" />
              </button>
            ) : null}

            {compactTaskSheetHeader ? (
              <div className="min-w-0 flex-1 px-2">
                {chatTabs && chatTabs.length > 0 ? (
                  <div className="flex gap-1">
                    {chatTabs.map(renderChatTab)}
                  </div>
                ) : headerChatType !== "direct" && activeSubscribers.length > 0 ? (
                  <ChatMembersBar subscribers={activeSubscribers} presenceMap={headerPresenceMap} />
                ) : (
                  <div className="truncate text-sm font-medium text-gray-700 dark:text-slate-300">
                    {headerTaskName}
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={function () {
                  if (typeof onOpenChatSettings === "function") {
                    onOpenChatSettings();
                  }
                }}
                title={t("messages.chatSettings.openTitle", {
                  defaultValue: "Открыть настройки чата",
                })}
                className="group min-w-0 flex-1 rounded-xl p-2 mr-2 text-left transition-colors duration-200 hover:bg-gray-100/80 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:hover:bg-slate-800/80 dark:focus-visible:ring-indigo-400 dark:focus-visible:ring-offset-gray-900 "
              >
                <div className="flex items-center gap-3">
                  <div className="shrink-0">
                    <HeaderChatLead
                      chatType={headerChatType}
                      channelType={headerChannelType}
                      image={headerAvatarSrc}
                      title={headerDisplayName}
                      fallback={headerAvatarFallback}
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <h2 className="truncate break-words text-xl font-semibold text-gray-900 transition-colors duration-200 group-hover:text-sky-700 dark:text-slate-300 dark:group-hover:text-sky-300">
                      {headerDisplayName}
                    </h2>

                    {headerChatType === "direct" ? (
                      counterpartOnline ? (
                        <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                          <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
                          <span>Онлайн</span>
                        </div>
                      ) : null
                    ) : activeSubscribers.length > 0 ? (
                      <div className="mt-1">
                        <ChatMembersBar subscribers={activeSubscribers} presenceMap={headerPresenceMap} />
                      </div>
                    ) : null}
                  </div>
                </div>
              </button>
            )}
            {!compactTaskSheetHeader && canOpenTask ? (
              <Button
                type="button"
                onClick={openTask}
                title={t("messages.openTask", "Open task")}
                variant="secondary"
                size="sm"
                rounded="full"
              >
                <span className="inline-flex items-center gap-1.5">
                  <ArrowTopRightOnSquareIcon className="h-5 w-5" />
                  <span className="hidden sm:inline">
                    {t("messages.task", { defaultValue: "Задача" })}
                  </span>
                </span>
              </Button>
            ) : null}

            {!compactTaskSheetHeader && typeof onOpenChatMessageSearch === "function" ? (
              <Button
                type="button"
                onClick={onOpenChatMessageSearch}
                title={t("messages.chatMessageSearch.openTitle", { defaultValue: "Поиск по переписке" })}
                variant="secondary"
                size="icon-lg"
                rounded="full"
                className="mr-3"
              >
                <MagnifyingGlassIcon className="h-5 w-5" />
              </Button>
            ) : null}

            {!compactTaskSheetHeader ? renderChatMenuButton("ml-2") : null}

            <ContextMenu
              isOpen={!!chatMenuAnchor}
              anchorPoint={chatMenuAnchor}
              items={chatMenuItems}
              onClose={closeChatMenu}
            />

            {compactTaskSheetHeader && isMobile ? renderChatMenuButton() : null}

            {compactTaskSheetHeader && isMobile ? (
              <button
                type="button"
                onClick={onCloseMobile}
                className="cursor-pointer rounded-md p-2 text-gray-600 hover:bg-gray-100 hover:text-gray-900 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white focus:outline-2 focus:outline-offset-2 focus:outline-indigo-500 transition"
                aria-label={t("common.close", "Close")}
                title={t("common.close", "Close")}
              >
                <XMarkIcon className="h-6 w-6" />
              </button>
            ) : null}

          </div>
        </div>
      ) : null}

      {/* Body */}
      <div className="relative flex-1 overflow-hidden">
        {widgetVisible ? (
          <ChatTranslationWidget
            fromLanguage={translateFrom}
            toLanguage={translateTo}
            writeEnabled={translateWrite}
            busy={translationBusy}
            onChangeFrom={changeTranslateFrom}
            onChangeTo={changeTranslateTo}
            onChangeWrite={changeTranslateWrite}
            onClose={closeTranslationWidget}
          />
        ) : null}
        {(!chatLoaded || messageState.chatId !== chatIdNum) && !isDraft ? (
          <div className="flex h-full items-center justify-center p-4 text-sm text-slate-500 dark:text-slate-400">
            {t("messages.loading_chats", "Loading chats")}
          </div>
        ) : (
          <ChatPanel
            chatId={chatIdNum}
            draftKey={composerDraftKey}
            chatType={
              activeChat && activeChat.chatType ? activeChat.chatType : "task"
            }
            taskId={activeChat.taskId}
            projectId={projectIdNum}
            isMobile={isMobile}
            taskMeta={taskMeta}
            messages={isDraft ? [] : messages}
            socket={socket}
            currentUser={currentUser}
            onPressAvatar={onOpenUserProfile}
            onSend={handleSendMessage}
            onEdit={editMessage}
            onDelete={deleteMessage}
            onDeleteOptimistic={deleteOptimisticMessage}
            onTyping={sendTyping}
            onToggleNeedsAnswer={updateNeedsAnswer}
            isArchived={Boolean(activeChat && activeChat.isArchived)}
            onRequestOlder={() => {
              if (initialLoadingRef.current || loadingOlderRef.current || !hasMore) return false;
              return loadMessagesPage(pageRef.current + 1, false);
            }}
            hasMoreOlder={hasMore}
            loadingOlder={loadingOlder}
            translateTo={translateTo}
            onRetryTranslation={requestTranslation}
            onRetryOutgoing={retryOutgoingMessage}
            ref={chatPanelRef}
          />
        )}
      </div>
    </div>
  );
});

export default ChatView;
