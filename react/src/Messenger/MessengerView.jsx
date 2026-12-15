import React, {
  useRef,
  useState,
  useEffect,
  useMemo,
  useContext,
} from "react";
import axios from "axios";
import { createPortal } from "react-dom";
import TopMenu from "../Components/Layout/TopMenu.jsx";
import rest from "../http/axios";
import Linkify from "react-linkify";
import { useTranslation } from "react-i18next";
import ChatView from "./ChatView";
import ChatListItem from "./ChatListItem";
import usePresence from "../presence/usePresence";
import { SplitPane, Pane } from "react-split-pane";
import BasicContext from "../Context/BasicContext";
import ChatSettingsModal, { PrivateChatSettings } from "./settings/index.jsx";
import ChatMessageSearchPanel from "./ChatMessageSearchPanel.jsx";
import CreateGroup from "./create/CreateGroup.jsx";
import { getChatImage } from "./chatImage";
import Button from "../Components/Button.jsx";

import {
  FiFlag,
  FiLink,
  FiMessageCircle,
  FiSearch,
} from "react-icons/fi";
import { MdOutlineArchive, MdOutlineUnarchive } from "react-icons/md";
import {
  ArchiveBoxIcon,
  FolderIcon,
  ArrowLeftIcon,
  EllipsisVerticalIcon,
  PlusIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import useSocketEvent from "../socket/useSocketEvent";
import ContextMenu from "../Components/ContextMenu";
import LongPress from "../Components/LongPress";
import {
  MESSENGER_CHAT_LIST_MIN_WIDTH,
  MESSENGER_CHAT_LIST_MAX_WIDTH,
  readMessengerChatListWidth,
  writeMessengerChatListWidth,
} from "./messengerChatListWidthStorage";
import {
  getChats,
  loadNextChatListPage,
  refreshChatList,
  setChats,
  setUnreadTotal,
  useChatListMeta,
  useChats,
  useFolderUnread,
} from "./store/chatListStore";
import { writeChatCache } from "./store/messagesStore";
import { searchEntities } from "../http/searchService";
import { CHAT_PAGE_SIZE, loadChats } from "./chatService";
import { buildDraftChat } from "./draftChat";
import { formatUserDisplayName } from "./displayName";
import { isChatEngaged } from "./notifications/soundManager";

let openedMobileChatOverlaysCount = 0;

// Closed envelope with a dot: same glyph as the native selection header.
function MailUnreadIcon({ className }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M21 11V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h8" />
      <path d="m3 7 9 6 9-6" />
      <circle cx="19" cy="17" r="2.5" fill="currentColor" stroke="none" />
    </svg>
  );
}

function lockMobileChatBodyScroll() {
  if (typeof document === "undefined" || !document.body) return;
  openedMobileChatOverlaysCount += 1;
  if (openedMobileChatOverlaysCount === 1) {
    document.body.style.overflow = "hidden";
  }
}

function unlockMobileChatBodyScroll() {
  if (typeof document === "undefined" || !document.body) return;
  openedMobileChatOverlaysCount = Math.max(
    0,
    openedMobileChatOverlaysCount - 1,
  );
  if (openedMobileChatOverlaysCount === 0) {
    document.body.style.overflow = "";
  }
}

export default function MessengerView() {
  const { t } = useTranslation();
  const basicContext = useContext(BasicContext) || {};
  const showSnackbar =
    typeof basicContext.showSnackbar === "function"
      ? basicContext.showSnackbar
      : function () {};
  const chatListMeta = useChatListMeta();
  const chatListReady = Boolean(chatListMeta.ready);
  const chatListHasMore = Boolean(chatListMeta.hasMore);
  const navigate = useNavigate();
  const location = useLocation();
  const { taskId: routeTaskIdParam, chatId: routeChatIdParam } = useParams();
  const routeTaskId = routeTaskIdParam ? Number(routeTaskIdParam) : null;
  const routeChatId = routeChatIdParam ? Number(routeChatIdParam) : null;

  const [activeChat, setActiveChat] = useState(null);
  const [chatSettingsOpen, setChatSettingsOpen] = useState(false);
  const [profileUser, setProfileUser] = useState(null);
  const [chatMessageSearchOpen, setChatMessageSearchOpen] = useState(false);
  const chatViewRef = useRef(null);

  // mobile
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.innerWidth < 640; // tailwind sm breakpoint
  });

  // search
  const [search, setSearch] = useState("");
  const [isSearchMode, setIsSearchMode] = useState(false);
  // На вкладке мессенджера ищем только людей и группы.
  const searchType = "contacts";
  const [searchResults, setSearchResults] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchLoadingMore, setSearchLoadingMore] = useState(false);
  const [searchHasMore, setSearchHasMore] = useState(false);
  const searchPageRef = useRef(1);
  const searchRequestRef = useRef(0);
  const searchLoadingMoreRef = useRef(false);
  const searchCancelRef = useRef(null);
  const searchInputRef = useRef(null);

  const listContainerRef = useRef(null);
  const suppressChatClickRef = useRef(false);

  const [isChatMenuOpen, setIsChatMenuOpen] = useState(false);
  const [chatMenuAnchor, setChatMenuAnchor] = useState(null);
  const [contextChat, setContextChat] = useState(null);
  // Группа — диалоговый чат без привязки к проекту. Состояние формы живёт
  // внутри CreateGroup.jsx — здесь только флаг видимости. Один мастер на личный чат
  // и группу: выбран один человек — личный чат, несколько — группа.
  const [isGroupModalOpen, setIsGroupModalOpen] = useState(false);
  // null — основной список; "archived" или source_type потока
  // (telegram_bot / gmail / ...) — открытая папка.
  const [openFolder, setOpenFolder] = useState(null);
  const isFolderOpen = openFolder !== null;
  const isArchivedChatsOpen = openFolder === "archived";
  const folderUnread = useFolderUnread();
  const [archivedChats, setArchivedChats] = useState([]);
  const [archiveListMeta, setArchiveListMeta] = useState({
    currentPage: 1,
    hasMore: true,
    ready: false,
    loading: false,
  });
  const archiveLoadingRef = useRef(false);
  const directChatActionKeyRef = useRef("");
  const savedDesktopChatListWidth = useMemo(function () {
    return readMessengerChatListWidth();
  }, []);
  const messages = useChats();
  const contentLoaded = isFolderOpen
    ? archiveListMeta.ready
    : messages.length > 0 || chatListReady;
  const hasPendingDirectChatAction = useMemo(
    function () {
      const searchParams = new URLSearchParams(location.search || "");
      const action = String(searchParams.get("action") || "")
        .trim()
        .toLowerCase();
      const userId = Number(searchParams.get("userId") || 0);
      return action === "start_direct_chat" && userId > 0;
    },
    [location.search],
  );
  useEffect(() => {
    const cached = getChats();
    if (
      cached.length > 0 &&
      !routeTaskId &&
      !routeChatId &&
      !hasPendingDirectChatAction &&
      typeof window !== "undefined" &&
      window.innerWidth >= 640
    ) {
      setActiveChat(function (prev) {
        return prev || cached[0];
      });
    }

  }, [chatListReady, routeTaskId, routeChatId, hasPendingDirectChatAction]);

  useEffect(() => {
    function updateViewport() {
      if (typeof window === "undefined") return;
      setIsMobileViewport(window.innerWidth < 640); // tailwind sm breakpoint
    }
    updateViewport();
    window.addEventListener("resize", updateViewport);
    return () => window.removeEventListener("resize", updateViewport);
  }, []);

  useEffect(() => {
    if (!isMobileViewport || !mobileChatOpen) return;
    lockMobileChatBodyScroll();
    return () => unlockMobileChatBodyScroll();
  }, [isMobileViewport, mobileChatOpen]);

  // composerOpen — признак "занят ли слот мастером создания чата".
  const composerOpen = isGroupModalOpen;

  useEffect(() => {
    if (!isMobileViewport || !composerOpen) return;
    lockMobileChatBodyScroll();
    return () => unlockMobileChatBodyScroll();
  }, [isMobileViewport, composerOpen]);

  useEffect(
    function () {
      if (!activeChat) {
        setChatSettingsOpen(false);
        setChatMessageSearchOpen(false);
      }
    },
    [activeChat],
  );

  function openChatSettings() {
    if (!activeChat) return;
    setIsGroupModalOpen(false);
    setChatMessageSearchOpen(false);
    setChatSettingsOpen(true);
    setProfileUser(null);
  }

  function closeChatSettings() {
    setChatSettingsOpen(false);
    setProfileUser(null);
  }

  function openUserProfile(user) {
    if (!user || !user.userId) return;
    const userId = Number(user.userId);
    const userName = user.userName || user.name || user.fullName || user.email || "";
    setIsGroupModalOpen(false);
    setChatMessageSearchOpen(false);
    setProfileUser({ userId, userName, userPic: user.userPic || "", email: user.email || user.userEmail || "", aboutMe: user.aboutMe || user.about_me || "" });
    setChatSettingsOpen(true);
  }

  function openChatMessageSearch() {
    if (!activeChat) return;
    setChatSettingsOpen(false);
    setProfileUser(null);
    setChatMessageSearchOpen(true);
  }

  function closeChatMessageSearch() {
    setChatMessageSearchOpen(false);
  }

  function handleSelectSearchedMessage(messageId) {
    setChatMessageSearchOpen(false);
    chatViewRef.current?.jumpToMessage(messageId);
  }

  function handleChatSettingsLeft(leftChatId) {
    setChatSettingsOpen(false);
    var nextChats = removeChatFromLists(leftChatId);
    setMobileChatOpen(false);
    navigate("/web_app/messages", { replace: true });
    if (!isMobileViewport && nextChats.length > 0) {
      setActiveChat(nextChats[0]);
    }
    refreshChatList();
  }

  function renderChatSettingsPanel() {
    if (!chatSettingsOpen || !activeChat) return null;
    if (profileUser) {
      const profileChat = {
        ...activeChat,
        chatType: "direct",
        profileUser: true,
        title: profileUser.userName,
        userPic: profileUser.userPic,
        counterpartUserId: profileUser.userId,
        counterpart: profileUser,
      };
      return (
        <PrivateChatSettings
          activeChat={profileChat}
          onClose={closeChatSettings}
        />
      );
    }
    return (
      <ChatSettingsModal
        activeChat={activeChat}
        onChatUpdated={handleChatSettingsUpdated}
        onChatLeft={handleChatSettingsLeft}
        onClose={closeChatSettings}
      />
    );
  }

  function renderChatMessageSearchPanel() {
    if (!chatMessageSearchOpen || !activeChat) return null;
    return (
      <ChatMessageSearchPanel
        chatId={Number(activeChat.chatId || 0)}
        onClose={closeChatMessageSearch}
        onSelectMessage={handleSelectSearchedMessage}
      />
    );
  }

  const mobileChatLayer = (
    <div
      className="fixed top-0 bottom-0 w-screen h-dvh ios-safe-area bg-white dark:bg-gray-900 text-gray-900 dark:text-slate-300 z-[70] transition-[left] duration-300 ease-[cubic-bezier(.2,.8,.2,1)]"
      style={{
        left: mobileChatOpen ? "0%" : "100%",
        pointerEvents: mobileChatOpen ? "auto" : "none",
      }}
    >
      <div className="relative h-full min-h-0">
        <ChatView
          ref={chatViewRef}
          activeChat={activeChat}
          isMobile={true}
          onCloseMobile={closeMobileChat}
          onMessageActivity={handleChatActivity}
          onChatFlagsUpdate={handleChatFlagsUpdate}
          onCreateDraftChat={createDirectChatForDraft}
          onOpenChatSettings={openChatSettings}
          onOpenUserProfile={openUserProfile}
          onOpenChatMessageSearch={openChatMessageSearch}
        />
        {chatSettingsOpen && activeChat ? (
          <div className="absolute inset-0 z-20 bg-white dark:bg-gray-900">
            {renderChatSettingsPanel()}
          </div>
        ) : null}
        {chatMessageSearchOpen && activeChat ? (
          <div className="absolute inset-0 z-20 bg-white dark:bg-gray-900">
            {renderChatMessageSearchPanel()}
          </div>
        ) : null}
      </div>
    </div>
  );

  const mobileChatPortal =
    isMobileViewport && typeof document !== "undefined"
      ? createPortal(mobileChatLayer, document.body)
      : null;

  // Мастер создания чата рендерится в одном и том же
  // полноэкранном слайд-слое, что и у ChatView, — только один активен за раз.
  function renderComposerPanel(isMobileFlag) {
    if (isGroupModalOpen) {
      return (
        <CreateGroup
          isMobile={isMobileFlag}
          onClose={closeGroupModal}
          onCreated={handleGroupCreated}
          onSelectUser={handleDirectChatUserSelected}
        />
      );
    }
    return null;
  }

  const mobileComposerLayer = (
    <div
      className="fixed top-0 bottom-0 w-screen h-dvh ios-safe-area bg-white dark:bg-gray-900 text-gray-900 dark:text-slate-300 z-[70] transition-[left] duration-300 ease-[cubic-bezier(.2,.8,.2,1)]"
      style={{
        left: composerOpen ? "0%" : "100%",
        pointerEvents: composerOpen ? "auto" : "none",
      }}
    >
      {composerOpen ? renderComposerPanel(true) : null}
    </div>
  );

  const mobileComposerPortal =
    isMobileViewport && typeof document !== "undefined"
      ? createPortal(mobileComposerLayer, document.body)
      : null;

  function loadArchivedChatsPage(reset) {
    if (archiveLoadingRef.current) return Promise.resolve();

    const page = reset ? 1 : archiveListMeta.currentPage;
    if (!reset && (!archiveListMeta.ready || !archiveListMeta.hasMore)) {
      return Promise.resolve();
    }

    archiveLoadingRef.current = true;
    setArchiveListMeta(function (prev) {
      return { ...prev, loading: true };
    });

    return loadChats({
      page: page,
      limit: CHAT_PAGE_SIZE,
      scope: isArchivedChatsOpen ? "archived" : "folder_" + openFolder,
    })
      .then(function (result) {
        const incoming = Array.isArray(result && result.chats)
          ? result.chats.map(function (chat) {
              return isArchivedChatsOpen ? { ...chat, archived: true } : chat;
            })
          : [];

        setArchivedChats(function (current) {
          if (reset) return incoming;

          const known = new Set(
            current.map(function (chat) {
              return Number(chat && chat.chatId) || 0;
            }),
          );
          return current.concat(
            incoming.filter(function (chat) {
              const chatId = Number(chat && chat.chatId) || 0;
              if (chatId && known.has(chatId)) return false;
              if (chatId) known.add(chatId);
              return true;
            }),
          );
        });
        setArchiveListMeta({
          currentPage: page + 1,
          hasMore: Boolean(result && result.hasMore),
          ready: true,
          loading: false,
        });
      })
      .catch(function () {
        setArchiveListMeta(function (prev) {
          return { ...prev, ready: true, hasMore: false, loading: false };
        });
      })
      .finally(function () {
        archiveLoadingRef.current = false;
      });
  }

  useEffect(
    function () {
      if (isFolderOpen && !archiveListMeta.ready) {
        loadArchivedChatsPage(true);
      }
    },
    [openFolder, archiveListMeta.ready],
  );

  function openChatFolder(folder) {
    closeSearch();
    setArchivedChats([]);
    setArchiveListMeta({ currentPage: 1, hasMore: true, ready: false, loading: false });
    setOpenFolder(folder);
    if (listContainerRef.current) listContainerRef.current.scrollTop = 0;
  }

  function openArchivedChats() {
    openChatFolder("archived");
  }

  function closeArchivedChats() {
    closeSearch();
    setOpenFolder(null);
    if (listContainerRef.current) listContainerRef.current.scrollTop = 0;
  }

  function folderTitle(folder) {
    if (folder === "archived") return t("messages.archivedChats", "Archived chats");
    return t("messages.archivedChats", "Archived chats");
  }

  function handleScroll() {
    if (isSearchMode) {
      loadMoreSearchResults();
      return;
    }
    const node = listContainerRef.current;
    if (!node) return;

    const scrollTop = node.scrollTop;
    const clientHeight = node.clientHeight;
    const scrollHeight = node.scrollHeight;

    if (scrollTop + clientHeight + 200 <= scrollHeight) return;

    if (isFolderOpen) {
      loadArchivedChatsPage(false);
      return;
    }

    if (chatListReady && chatListHasMore) {
      loadNextChatListPage();
    }
  }

  function findLoadedChat(predicate) {
    return getChats().find(predicate) || null;
  }

  function updateChatList(updater) {
    const prevChats = getChats();
    const nextChats = setChats(
      function (current) {
        return updater(Array.isArray(current) ? current : []);
      },
      { recomputeUnread: false },
    );

    return nextChats === prevChats ? null : nextChats;
  }

  function navigateToChatItem(item, options) {
    const nextOptions = options && typeof options === "object" ? options : {};
    const shouldReplace = !!nextOptions.replace;
    const shouldMarkRead = nextOptions.markRead !== false;

    setActiveChat(item);
    setMobileChatOpen(true);
    if (shouldMarkRead) {
      markChatRead(item);
    }
    if (item && item.chatId) {
      navigate(`/web_app/messages/chat/${item.chatId}`, {
        replace: shouldReplace,
      });
    } else if (item && item.taskId) {
      navigate(`/web_app/messages/id/${item.taskId}`, {
        replace: shouldReplace,
      });
    }
  }

  function openChat(item) {
    // Выбор чата из списка слева закрывает открытый мастер создания.
    setIsGroupModalOpen(false);
    setChatSettingsOpen(false);
    navigateToChatItem(item);
  }

  function upsertChatInList(chat) {
    const incomingChat = chat && typeof chat === "object" ? chat : null;
    if (!incomingChat || !incomingChat.chatId) {
      return incomingChat;
    }
    const currentList = getChats().slice();
    const idx = currentList.findIndex(function (item) {
      return Number(item && item.chatId) === Number(incomingChat.chatId);
    });

    let next = [];
    let normalizedChat = incomingChat;
    if (idx >= 0) {
      normalizedChat = { ...currentList[idx], ...incomingChat };
      next = currentList.slice();
      next.splice(idx, 1);
      next.unshift(normalizedChat);
    } else {
      next = [incomingChat].concat(currentList);
    }

    updateChatList(function () {
      return next;
    });
    return normalizedChat;
  }

  // Creates the real direct chat at the moment the first message is sent from a
  // draft. Returns the upserted chat item (with chatId) so ChatView can send the
  // message against it and navigate to its route. Does NOT switch active chat or
  // navigate here — ChatView navigates to /chat/:chatId after the send, and the
  // routeChatId effect picks up the freshly upserted item.
  function createDirectChatForDraft(counterpartUserId) {
    const targetId = Number(counterpartUserId || 0);
    if (!targetId) return Promise.resolve(null);

    return rest
      .post("/open_or_create_direct_chat", {
        targetUserId: targetId,
      })
      .then(function (response) {
        const data = response && response.data ? response.data : {};
        const chat = data && data.chat ? data.chat : null;
        if (!chat || !chat.chatId) return null;

        const nextChat = upsertChatInList(chat);
        return nextChat || chat;
      })
      .catch(function () {
        showSnackbar(t("messages.directChat.startError", "Failed to open the chat"), "error");
        return null;
      });
  }

  function closeMobileChat() {
    setMobileChatOpen(false);
    setChatSettingsOpen(false);
    setActiveChat(null);
    navigate("/web_app/messages", { replace: true });
  }

  function openChatContextMenu(pt, item) {
    if (!item) return;
    const x = pt && typeof pt.clientX === "number" ? pt.clientX : 0;
    const y = pt && typeof pt.clientY === "number" ? pt.clientY : 0;
    setContextChat(item);
    setChatMenuAnchor({ x, y });
    setIsChatMenuOpen(true);
  }

  function closeChatContextMenu() {
    setIsChatMenuOpen(false);
    setChatMenuAnchor(null);
    setContextChat(null);
    suppressChatClickRef.current = false;
  }

  function patchChatItem(chatId, patch, moveToTop) {
    if (!chatId) return;
    updateChatList(function (prev) {
      if (!prev || prev.length === 0) return prev;

      const idx = prev.findIndex(
        (item) => Number(item.chatId || 0) === Number(chatId),
      );
      if (idx < 0) return prev;

      const cur = prev[idx];
      const patched = { ...cur, ...(patch || {}) };
      const next = prev.slice();

      if (moveToTop) {
        next.splice(idx, 1);
        next.unshift(patched);
      } else {
        next[idx] = patched;
      }

      return next;
    });

    setArchivedChats(function (prev) {
      const idx = prev.findIndex(
        (item) => Number(item.chatId || 0) === Number(chatId),
      );
      if (idx < 0) return prev;

      const patched = { ...prev[idx], ...(patch || {}) };
      const next = prev.slice();
      if (moveToTop) {
        next.splice(idx, 1);
        next.unshift(patched);
      } else {
        next[idx] = patched;
      }
      return next;
    });

    setActiveChat((prev) => {
      if (prev && Number(prev.chatId || 0) === Number(chatId)) {
        return { ...prev, ...(patch || {}) };
      }
      return prev;
    });
  }

  function handleChatFlagsUpdate(payload) {
    if (!payload) return;
    const chatId = payload.chatId ? Number(payload.chatId) : 0;
    if (!chatId) return;

    const patch = {};
    if (typeof payload.needsAnswer === "boolean") {
      patch.needsAnswer = payload.needsAnswer;
    }

    patchChatItem(chatId, patch, false);
  }

  function handleChatSettingsUpdated(patch) {
    if (!patch || !patch.chatId) return;
    patchChatItem(Number(patch.chatId), patch, false);
  }

  function toggleNeedsAnswer(item, nextValue) {
    if (!item || !item.chatId) return;
    const chatId = Number(item.chatId);

    rest
      .post("/chat/needs_answer", {
        chatId: chatId,
        taskId: item.taskId || null,
        needsAnswer: Boolean(nextValue),
      })
      .then((rsp) => {
        const data = rsp && rsp.data ? rsp.data : {};
        const updated =
          typeof data.needsAnswer === "boolean"
            ? data.needsAnswer
            : Boolean(nextValue);

        patchChatItem(chatId, { needsAnswer: updated }, false);
      })
      .catch(() => {});
  }

  function markChatUnread(item) {
    if (!item || !item.chatId) return;
    const chatId = Number(item.chatId);

    rest
      .post("/chat/mark_unread", {
        chatId: chatId,
        taskId: item.taskId || null,
      })
      .then((rsp) => {
        const data = rsp && rsp.data ? rsp.data : {};
        const nextNtfc =
          typeof data.messageNtfc === "number" ? Number(data.messageNtfc) : 1;

        patchChatItem(
          chatId,
          {
            active: nextNtfc > 0 ? "active" : "",
            messageNtfc: nextNtfc,
          },
          true,
        );
      })
      .catch(() => {});
  }

  function removeChatFromLists(chatId) {
    const nextChats =
      updateChatList(function (prev) {
        if (!Array.isArray(prev) || prev.length === 0) return prev;
        const next = prev.filter(function (item) {
          return Number(item && item.chatId) !== Number(chatId);
        });
        return next.length === prev.length ? prev : next;
      }) || [];

    setArchivedChats(function (prev) {
      const next = prev.filter(function (item) {
        return Number(item && item.chatId) !== Number(chatId);
      });
      return next.length === prev.length ? prev : next;
    });

    setActiveChat(function (prev) {
      if (prev && Number(prev.chatId || 0) === Number(chatId)) {
        return null;
      }
      return prev;
    });

    return nextChats;
  }

  function setChatArchived(item, archived) {
    if (!item || !item.chatId) return;
    const chatId = Number(item.chatId);
    const archivedItem = { ...item, archived: true };
    const regularItem = { ...item, archived: false };

    rest
      .post("/chat/archive", { chatIds: [chatId], archived: Boolean(archived) })
      .then(function () {
        if (archived) {
          updateChatList(function (prev) {
            return prev.filter(function (chat) {
              return Number(chat && chat.chatId) !== chatId;
            });
          });
          setArchivedChats(function (prev) {
            if (!isArchivedChatsOpen) {
              return prev.filter(function (chat) {
                return Number(chat && chat.chatId) !== chatId;
              });
            }
            return [archivedItem].concat(
              prev.filter(function (chat) {
                return Number(chat && chat.chatId) !== chatId;
              }),
            );
          });
        } else {
          setArchivedChats(function (prev) {
            return prev.filter(function (chat) {
              return Number(chat && chat.chatId) !== chatId;
            });
          });
          updateChatList(function (prev) {
            return [regularItem].concat(
              prev.filter(function (chat) {
                return Number(chat && chat.chatId) !== chatId;
              }),
            );
          });
        }

        setActiveChat(function (prev) {
          if (prev && Number(prev.chatId || 0) === chatId) {
            return { ...prev, archived: Boolean(archived) };
          }
          return prev;
        });
        closeChatContextMenu();
        showSnackbar(
          archived
            ? t("messages.archiveChatSuccess", "Chat archived")
            : t("messages.unarchiveChatSuccess", "Chat moved to chats"),
          "success",
        );
      })
      .catch(function () {
        closeChatContextMenu();
        showSnackbar(
          t("messages.archiveChatError", "Failed to update archive"),
          "error",
        );
      });
  }

  // Sync mobile overlay state with URL:
  // `/web_app/messages/id/:taskId` => chat open, `/web_app/messages` => chat closed.
  useEffect(() => {
    if (!isMobileViewport) return;
    setMobileChatOpen(!!routeTaskId || !!routeChatId);
    if (!routeTaskId && !routeChatId) setActiveChat(null);
  }, [isMobileViewport, routeTaskId, routeChatId]);

  function isSelected(item) {
    if (!activeChat || !item) return false;
    return Number(activeChat.chatId || 0) === Number(item.chatId || 0);
  }

  function handleChatActivity(activity) {
    const chatId = activity && activity.chatId ? Number(activity.chatId) : 0;
    if (!chatId) return;

    let updatedChat = null;
    let updatedArchivedChat = null;

    function buildActivityChat(base) {
      return {
        ...base,
        message:
          activity && typeof activity.message !== "undefined"
            ? activity.message
            : base.message,
        author:
          activity && typeof activity.author !== "undefined"
            ? activity.author
            : base.author,
        messageId:
          activity && typeof activity.messageId !== "undefined"
            ? activity.messageId
            : base.messageId,
        lastMessageDatetime:
          activity && typeof activity.createdAt !== "undefined"
            ? activity.createdAt
            : base.lastMessageDatetime,
        needsAnswer: false,
      };
    }

    updateChatList(function (prev) {
      if (!prev || prev.length === 0) return prev;

      const idx = prev.findIndex((item) => Number(item.chatId || 0) === chatId);
      if (idx < 0) return prev;

      const base = prev[idx] || {};
      updatedChat = buildActivityChat(base);

      const next = prev.slice();
      next.splice(idx, 1);
      next.unshift(updatedChat);
      return next;
    });

    setArchivedChats(function (prev) {
      const idx = prev.findIndex((item) => Number(item.chatId || 0) === chatId);
      if (idx < 0) return prev;

      updatedArchivedChat = buildActivityChat(prev[idx] || {});
      const next = prev.slice();
      next.splice(idx, 1);
      next.unshift(updatedArchivedChat);
      return next;
    });

    if (updatedChat || updatedArchivedChat) {
      setActiveChat((prev) => {
        if (prev && Number(prev.chatId || 0) === chatId) {
          return { ...prev, ...(updatedChat || updatedArchivedChat) };
        }
        return prev;
      });
    }
  }

  const chatContextMenuItems = useMemo(() => {
    if (!contextChat) return [];

    const needsAnswer = Boolean(contextChat.needsAnswer);
    const archived = Boolean(contextChat.archived);

    return [
      {
        id: "needsAnswer",
        icon: <FiFlag className="h-4 w-4" aria-hidden="true" />,
        label: needsAnswer
          ? t("messages.needsAnswerClear", "Clear needs reply")
          : t("messages.needsAnswerMark", "Mark as needs reply"),
        onClick: function () {
          closeChatContextMenu();
          toggleNeedsAnswer(contextChat, !needsAnswer);
        },
      },
      {
        id: "markUnread",
        icon: <MailUnreadIcon className="h-4 w-4" />,
        label: t("messages.markUnread", "Mark as unread"),
        onClick: function () {
          closeChatContextMenu();
          markChatUnread(contextChat);
        },
      },
      {
        id: archived ? "unarchiveChat" : "archiveChat",
        icon: archived ? (
          <MdOutlineUnarchive className="h-4 w-4" aria-hidden="true" />
        ) : (
          <MdOutlineArchive className="h-4 w-4" aria-hidden="true" />
        ),
        label: archived
          ? t("messages.unarchiveChat", "Unarchive")
          : t("messages.archiveChat", "Archive"),
        onClick: function () {
          setChatArchived(contextChat, !archived);
        },
      },
    ];
  }, [contextChat, t, toggleNeedsAnswer, markChatUnread, setChatArchived]);

  // ---- Socket: unread counters / unread chat highlight ----
  // AppRouter listens to "unread_messages" for top counters.
  // Here we also want to mark the corresponding chat as unread and move it up.
  useSocketEvent("chat_pic_updated", function (payload) {
    const chatId = payload && payload.chatId ? Number(payload.chatId) : 0;
    if (!chatId) return;
    patchChatItem(
      chatId,
      {
        chatPic: typeof payload.chatPic === "string" ? payload.chatPic : "",
        chatPicOverride:
          typeof payload.chatPicOverride === "string"
            ? payload.chatPicOverride
            : "",
      },
      false,
    );
  });

  useSocketEvent("unread_messages", function (payload) {
    const action =
      payload && payload.action ? String(payload.action) : "update";
    const chatId =
      payload && payload.chatId != null ? Number(payload.chatId) : 0;
    const messageId =
      payload && payload.messageId != null ? Number(payload.messageId) : 0;
    const message =
      payload && typeof payload.message === "string"
        ? payload.message
        : undefined;
    const author =
      payload && typeof payload.author === "string"
        ? payload.author
        : undefined;
    const createdAt =
      payload && typeof payload.createdAt === "string"
        ? payload.createdAt
        : undefined;
    const needsAnswer =
      payload && typeof payload.needsAnswer === "boolean"
        ? payload.needsAnswer
        : undefined;
    // Phase 3a: server sends the authoritative per-chat unread (recomputed from
    // the read-cursor). When present we apply it directly instead of guessing.
    const authoritativeNtfc =
      payload && typeof payload.messageNtfc === "number"
        ? Number(payload.messageNtfc)
        : null;
    const unreadTotal =
      payload && payload.unreadPersonal != null
        ? Number(payload.unreadPersonal)
        : null;

    // Чат открыт и на экране — сообщение считается прочитанным, счётчики не трогаем.
    const viewingThisChat =
      Boolean(activeChat) &&
      Number(activeChat.chatId || 0) === chatId &&
      isChatEngaged(chatId);

    if (
      unreadTotal !== null && !Number.isNaN(unreadTotal) &&
      !(viewingThisChat && (action === "increment" || action === "update"))
    ) {
      setUnreadTotal(unreadTotal);
    }

    if (!chatId) {
      return;
    }

    if (action === "delete_chat") {
      const removedChats = removeChatFromLists(chatId);
      if (
        !isMobileViewport &&
        removedChats.length > 0 &&
        (!activeChat || Number(activeChat.chatId || 0) === Number(chatId))
      ) {
        setActiveChat(removedChats[0]);
      }
      return;
    }

    if (viewingThisChat) {
      markChatRead({ chatId });
      return;
    }

    const hasChat = getChats().some(function (item) {
      return Number(item && item.chatId) === Number(chatId);
    });

    if (!hasChat) {
      return;
    }

    updateChatList(function (prev) {
      if (!prev || prev.length === 0) return prev;

      const idx = prev.findIndex((item) => Number(item.chatId || 0) === chatId);
      if (idx < 0) return prev;

      const cur = prev[idx];
      const currentNtfc = Number(cur.messageNtfc || 0) || 0;

      const nextNtfc =
        authoritativeNtfc !== null && !Number.isNaN(authoritativeNtfc)
          ? authoritativeNtfc
          : action === "reset"
            ? 0
            : action === "mark_unread"
              ? 1
              : action === "increment"
                ? currentNtfc + 1
                : Math.max(currentNtfc, 1);

      const patched = {
        ...cur,
        active: nextNtfc > 0 ? "active" : "",
        messageNtfc: nextNtfc,
      };
      if (typeof message !== "undefined") {
        patched.message = message;
      }
      if (typeof author !== "undefined") {
        patched.author = author;
      }
      if (messageId) {
        patched.messageId = messageId;
      }
      if (typeof createdAt !== "undefined") {
        patched.lastMessageDatetime = createdAt;
      }
      if (typeof needsAnswer === "boolean") {
        patched.needsAnswer = needsAnswer;
      }

      const next = prev.slice();
      // Do not reorder on "reset" (common when user opens a chat and server confirms read state).
      // Otherwise clicking between chats can cause "random" resort due to async state updates.
      if (action === "reset" || nextNtfc === 0) {
        next[idx] = patched;
        return next;
      }

      next.splice(idx, 1);
      next.unshift(patched);
      return next;
    });
  });

  // ---- Socket: unread emoji (likes) ----
  useSocketEvent("unread_emoji", function (payload) {
    const chatId =
      payload && payload.chatId != null ? Number(payload.chatId) : 0;
    const showEmoji = payload ? Boolean(payload.showEmoji) : false;

    if (!chatId) return;
    if (!showEmoji) return;

    if (activeChat && Number(activeChat.chatId || 0) === chatId) {
      markChatRead({ chatId });
      return;
    }

    const hasChat = getChats().some(function (item) {
      return Number(item && item.chatId) === Number(chatId);
    });

    if (!hasChat) {
      return;
    }

    updateChatList(function (prev) {
      if (!prev || prev.length === 0) return prev;

      const idx = prev.findIndex((item) => Number(item.chatId || 0) === chatId);
      if (idx < 0) return prev;

      const cur = prev[idx];
      if (cur && cur.showEmoji === true) return prev;

      const next = prev.slice();
      next[idx] = { ...cur, showEmoji: true };
      return next;
    });

    setActiveChat((prev) => {
      if (prev && Number(prev.chatId || 0) === chatId) {
        if (prev.showEmoji === true) return prev;
        return { ...prev, showEmoji: true };
      }
      return prev;
    });
  });

  function markChatRead(payload) {
    const chatId = payload && payload.chatId ? Number(payload.chatId) : 0;
    if (!chatId) return;
    updateChatList(function (prev) {
      if (!prev || prev.length === 0) return prev;

      const idx = prev.findIndex((item) => Number(item.chatId || 0) === chatId);
      if (idx < 0) return prev;

      // ✅ если уже прочитан — не создаём новый массив
      const cur = prev[idx];
      const alreadyRead =
        !cur.active &&
        Number(cur.messageNtfc || 0) === 0 &&
        cur.showEmoji !== true;
      if (alreadyRead) return prev;

      const next = prev.slice();
      next[idx] = { ...cur, active: "", messageNtfc: 0, showEmoji: false };
      return next;
    });

    setArchivedChats(function (prev) {
      const idx = prev.findIndex((item) => Number(item.chatId || 0) === chatId);
      if (idx < 0) return prev;

      const cur = prev[idx];
      const alreadyRead =
        !cur.active &&
        Number(cur.messageNtfc || 0) === 0 &&
        cur.showEmoji !== true;
      if (alreadyRead) return prev;

      const next = prev.slice();
      next[idx] = { ...cur, active: "", messageNtfc: 0, showEmoji: false };
      return next;
    });

    setActiveChat((prev) => {
      if (prev && Number(prev.chatId || 0) === chatId) {
        const alreadyRead =
          !prev.active &&
          Number(prev.messageNtfc || 0) === 0 &&
          prev.showEmoji !== true;
        if (alreadyRead) return prev; // ✅ тоже защита
        return { ...prev, active: "", messageNtfc: 0, showEmoji: false };
      }
      return prev;
    });
  }

  const visibleChats = (isFolderOpen ? archivedChats : messages).filter(function (chat) {
    // Чаты задач живут внутри задач — в мессенджере только личные и групповые.
    return !chat || chat.chatType !== "task";
  });

  useEffect(
    function () {
      if (searchCancelRef.current) {
        searchCancelRef.current.cancel();
        searchCancelRef.current = null;
      }
      const requestId = searchRequestRef.current + 1;
      searchRequestRef.current = requestId;
      searchPageRef.current = 1;
      const query = search.trim();
      if (!isSearchMode || query.length < 2) {
        setSearchResults([]);
        setSearchLoading(false);
        setSearchLoadingMore(false);
        setSearchHasMore(false);
        searchLoadingMoreRef.current = false;
        return undefined;
      }

      let cancelled = false;
      setSearchLoading(true);
      setSearchLoadingMore(false);
      setSearchHasMore(false);
      searchLoadingMoreRef.current = false;
      const cancelSource = axios.CancelToken.source();
      searchCancelRef.current = cancelSource;
      const timer = window.setTimeout(function () {
        searchEntities(searchType, query, { page: 1, cancelToken: cancelSource.token })
          .then(function (result) {
            if (cancelled || searchRequestRef.current !== requestId) return;
            setSearchResults(result.items);
            setSearchHasMore(result.hasMore);
          })
          .catch(function (error) {
            if (!cancelled && !axios.isCancel(error)) setSearchResults([]);
          })
          .finally(function () {
            if (!cancelled) setSearchLoading(false);
          });
      }, 250);

      return function () {
        cancelled = true;
        window.clearTimeout(timer);
        cancelSource.cancel();
        if (searchCancelRef.current === cancelSource) searchCancelRef.current = null;
      };
    },
    [isSearchMode, search, searchType],
  );

  function loadMoreSearchResults() {
    const query = search.trim();
    if (
      !isSearchMode ||
      query.length < 2 ||
      !searchHasMore ||
      searchLoading ||
      searchLoadingMoreRef.current
    ) return;

    const requestId = searchRequestRef.current;
    const nextPage = searchPageRef.current + 1;
    searchLoadingMoreRef.current = true;
    setSearchLoadingMore(true);
    searchEntities(searchType, query, {
      page: nextPage,
      cancelToken: searchCancelRef.current ? searchCancelRef.current.token : undefined,
    })
      .then(function (result) {
        if (searchRequestRef.current !== requestId) return;
        setSearchResults(function (current) {
          return current.concat(result.items);
        });
        searchPageRef.current = nextPage;
        setSearchHasMore(result.hasMore);
      })
      .catch(function () {})
      .finally(function () {
        searchLoadingMoreRef.current = false;
        if (searchRequestRef.current === requestId) setSearchLoadingMore(false);
      });
  }

  function activateSearch() {
    setIsSearchMode(true);
  }

  function closeSearch() {
    if (searchInputRef.current) searchInputRef.current.blur();
    setSearch("");
    setSearchResults([]);
    setIsSearchMode(false);
  }

  function openSearchResult(item) {
    if (!item) return;
    if (searchType === "contacts") {
      // "contacts" merges people+groups; групповые результаты отличаются
      // по item.kind (см. _search_contacts на бэке).
      if (item.kind === "group" && item.chatId) {
        closeSearch();
        navigate("/web_app/messages/chat/" + String(item.chatId));
      } else if (item.id) {
        closeSearch();
        navigate("/web_app/messages?action=start_direct_chat&userId=" + String(item.id));
      }
      return;
    }
    if (searchType === "tasks" && item.taskId) {
      closeSearch();
      navigate("/web_app/messages/id/" + String(item.taskId));
    }
  }

  function searchResultInitials(title) {
    return String(title || "?")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map(function (part) { return part.slice(0, 1).toUpperCase(); })
      .join("") || "?";
  }

  function renderSearchResultRow(item, index) {
    const isContacts = searchType === "contacts";
    const isGroup = isContacts && item.kind === "group";
    const title =
      isContacts
        ? (isGroup ? item.title : formatUserDisplayName(item))
        : item.taskName;
    const subtitle =
      isContacts
        ? (isGroup ? t("messages.searchResultGroup", { defaultValue: "Group" }) : t("messages.searchResultDirect", { defaultValue: "Direct chat" }))
        : [item.projectName, item.columnName || item.column].filter(Boolean).join(" · ") || t("messages.searchResultTask", { defaultValue: "Task" });
    const image = isContacts ? (isGroup ? item.chatPic : item.userPic) : item.projectPic;
    const avatarTitle = searchType === "tasks" ? item.projectName || title : title;
    return (
      <button
        key={String(item.id || item.chatId || item.taskId) + "-" + String(index)}
        type="button"
        onClick={function () { openSearchResult(item); }}
        className="flex w-full items-center gap-3 border-b border-slate-200/80 px-3 py-3 text-left transition hover:bg-slate-50 dark:border-slate-700/80 dark:hover:bg-slate-800/60"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-200 text-xs font-semibold text-slate-700 dark:bg-slate-700 dark:text-slate-200">
          {image ? <img src={image} alt={avatarTitle || ""} className="h-full w-full object-cover" /> : searchResultInitials(avatarTitle)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{title || "—"}</span>
          <span className="mt-0.5 flex min-w-0 items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="min-w-0 truncate">{subtitle}</span>
          </span>
        </span>
      </button>
    );
  }

  function renderSearchControl(inputClassName) {
    return (
      <div
        className="relative min-w-0 flex-1"
        onClick={activateSearch}
      >
        <input
          ref={searchInputRef}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onFocus={activateSearch}
          placeholder={t("messages.searchPlaceholder", "Search messages...")}
          className={inputClassName + " pr-10"}
          aria-label={t("messages.searchPlaceholder", "Search messages...")}
        />
        <FiSearch className="absolute left-3 top-2.5 h-5 w-5 text-gray-400 dark:text-gray-300" />
        {isSearchMode || search ? <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={function (e) {
            e.stopPropagation();
            closeSearch();
          }}
          className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-gray-400 transition hover:bg-gray-200 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-white"
          aria-label={t("messages.closeSearch", { defaultValue: "Close search" })}
        >
          <XMarkIcon className="h-4 w-4" aria-hidden="true" />
        </button> : null}
      </div>
    );
  }

  function renderSearchResults() {
    return (
      <div>
        {searchLoading ? (
          <div className="mt-3 rounded-[20px] border border-slate-200/80 bg-white/60 px-4 py-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-white/5 dark:text-slate-400">{t("messages.loading", "Loading...")}</div>
        ) : searchResults.length > 0 ? (
          <div className="mt-3 overflow-hidden rounded-[20px] border border-slate-200/80 bg-white/70 dark:border-slate-700 dark:bg-white/5">
            {searchResults.map(renderSearchResultRow)}
            {searchLoadingMore ? (
              <div className="px-4 py-3 text-center text-xs text-slate-500 dark:text-slate-400">{t("messages.loading", "Loading...")}</div>
            ) : null}
          </div>
        ) : (
          <div className="mt-3 rounded-[20px] border border-dashed border-slate-300/90 bg-white/60 px-4 py-10 text-center dark:border-slate-700 dark:bg-white/5">
            <FiSearch className="mx-auto h-7 w-7 text-slate-400 dark:text-slate-500" aria-hidden="true" />
            <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-200">{search.trim() ? t("messages.searchNoResults", { defaultValue: "Nothing found" }) : t("messages.searchEnterQuery", { defaultValue: "Enter a query to search" })}</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{search.trim() ? t("messages.searchTryAgain", { defaultValue: "Try another query." }) : t("messages.searchResultsHint", { defaultValue: "Results will appear here." })}</p>
          </div>
        )}
      </div>
    );
  }

  function renderEmptyChatsPlaceholder() {
    return (
      <div className="flex min-h-[280px] flex-1 items-center justify-center px-6 py-14 text-center">
        <div className="max-w-md">
          <FiMessageCircle className="mx-auto h-8 w-8 text-slate-400 dark:text-slate-500" aria-hidden="true" />
          <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-200">
            {isArchivedChatsOpen
              ? t("messages.emptyArchivedList", "No archived chats")
              : isFolderOpen
                ? t("messages.emptyFolderList", "No messages yet")
                : t("messages.emptyList", "You don’t have any messages yet")}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {isArchivedChatsOpen
              ? t("messages.emptyArchivedListHint", "Archived chats will appear here.")
              : isFolderOpen
                ? t("messages.emptyFolderListHint", "Messages from this connection will appear here.")
                : t("messages.emptyListHint", { defaultValue: "Create a chat to start communicating with your team." })}
          </p>
        </div>
      </div>
    );
  }

  const directCounterpartIds = useMemo(
    function () {
      const ids = [];
      visibleChats.forEach(function (c) {
        if (c && c.chatType === "direct" && c.counterpartUserId) {
          ids.push(Number(c.counterpartUserId));
        }
      });
      return ids;
    },
    [visibleChats],
  );
  const presenceMap = usePresence(directCounterpartIds);

  function chatPresenceProp(item) {
    if (!item || item.chatType !== "direct" || !item.counterpartUserId) {
      return undefined;
    }
    const entry = presenceMap[Number(item.counterpartUserId)];
    return entry && entry.online ? "online" : undefined;
  }
  // Мастер создания чата занимает слот правой панели на десктопе и полноэкранный
  // слайд на мобильном, поэтому закрывает настройки и мобильный слой чата.
  function openNewChat() {
    setChatSettingsOpen(false);
    setMobileChatOpen(false);
    setIsGroupModalOpen(true);
  }

  function closeGroupModal() {
    setIsGroupModalOpen(false);
  }

  // Вызывается CreateGroup после успешного создания группы (сам POST
  // /create_group и сбор subscribers она делает внутри себя).
  function handleGroupCreated(group, extra) {
    const subscribers = extra && Array.isArray(extra.subscribers) ? extra.subscribers : [];
    const trimmedTitle = String(group.title || "").trim();

    const nextChat = upsertChatInList(
      {
        chatId: Number(group.chatId),
        chatType: "group",
        projectId: null,
        projectPic: "",
        chatPic: group.chatPic || "",
        chatPicOverride: group.chatPicOverride || "",
        taskId: null,
        taskName: group.title || trimmedTitle,
        title: group.title || trimmedTitle,
        subscribers: subscribers,
        counterpart: null,
        author: "",
        userPic: "",
        lastMessageDatetime: group.lastMessageDatetime || null,
        messageId: null,
        message: "",
        active: "",
        messageNtfc: 0,
        showEmoji: false,
        needsAnswer: false,
      },
    );

    navigateToChatItem(
      nextChat || {
        chatId: Number(group.chatId),
        chatType: "group",
        projectId: null,
        title: group.title || trimmedTitle,
        taskName: group.title || trimmedTitle,
      },
    );
    showSnackbar(
      t("messages.groupCreateSuccess", { defaultValue: "Группа создана" }),
      "success",
    );
  }

  const newChatButton = isFolderOpen ? null : (
    <button
      type="button"
      onClick={openNewChat}
      title={t("messages.addMessage", "Write a message")}
      aria-label={t("messages.addMessage", "Write a message")}
      className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:text-slate-300 dark:hover:bg-white/8 dark:hover:text-white"
    >
      <PlusIcon className="h-5 w-5" aria-hidden="true" />
    </button>
  );
  const archivedUnread = Number(folderUnread.archived) || 0;
  const headerActions = isFolderOpen ? null : (
    <div className="flex items-center gap-1">
      <button
        type="button"
        onClick={function () { openChatFolder("archived"); }}
        title={folderTitle("archived")}
        aria-label={folderTitle("archived")}
        className="relative inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:text-slate-300 dark:hover:bg-white/8 dark:hover:text-white"
      >
        <ArchiveBoxIcon className="h-5 w-5" aria-hidden="true" />
        {archivedUnread > 0 ? (
          <span className="absolute -right-0.5 -top-0.5 min-w-[1.1rem] rounded-full bg-indigo-600 px-1 text-[11px] font-semibold leading-[1.1rem] text-white">{archivedUnread > 99 ? "99+" : archivedUnread}</span>
        ) : null}
      </button>
      {newChatButton}
    </div>
  );

  // Вызывается CreateGroup при выборе пользователя (из списка или по
  // email-поиску): навигация на URL, а сам чат создаёт/открывает эффект ниже
  // через /open_or_permit_creation.
  function handleDirectChatUserSelected(user) {
    if (!user || !user.id) return;
    closeGroupModal();
    navigate(
      "/web_app/messages?action=start_direct_chat&userId=" + String(user.id),
    );
  }

  // «+ Создать → Чат» в LeftMenu приходит сюда параметром ?action=new_chat.
  useEffect(
    function () {
      const searchParams = new URLSearchParams(location.search || "");
      if (String(searchParams.get("action") || "").trim().toLowerCase() !== "new_chat") return;
      openNewChat();
      navigate("/web_app/messages", { replace: true });
    },
    [location.search],
  );

  useEffect(
    function () {
      if (routeTaskId || routeChatId) {
        directChatActionKeyRef.current = "";
        return;
      }

      const searchParams = new URLSearchParams(location.search || "");
      const action = String(searchParams.get("action") || "")
        .trim()
        .toLowerCase();
      const userId = Number(searchParams.get("userId") || 0);

      if (action !== "start_direct_chat" || !userId) {
        directChatActionKeyRef.current = "";
        return;
      }

      const actionKey = action + ":" + String(userId);
      if (directChatActionKeyRef.current === actionKey) {
        return;
      }
      directChatActionKeyRef.current = actionKey;

      rest
        .post("/open_or_permit_creation", {
          targetUserId: userId,
        })
        .then(function (response) {
          const data = response && response.data ? response.data : {};

          // Existing chat with history -> open it as usual.
          if (data && data.exists && data.chat && data.chat.chatId) {
            const nextChat = upsertChatInList(data.chat);
            navigateToChatItem(nextChat || data.chat, { replace: true });
            return;
          }

          // No chat yet -> show a draft. The real chat is created only when the
          // first message is sent (see createDirectChatForDraft). We keep the
          // ?action=start_direct_chat&userId= URL so the draft survives reload.
          const draft = data && data.draft ? data.draft : null;
          const draftChat = buildDraftChat(
            draft || { counterpartUserId: userId },
          );
          if (!draftChat.counterpartUserId) {
            navigate("/web_app/messages", { replace: true });
            return;
          }

          setActiveChat(draftChat);
          setMobileChatOpen(true);
        })
        .catch(function () {
          navigate("/web_app/messages", { replace: true });
          showSnackbar(t("messages.directChat.startError", "Failed to open the chat"), "error");
        })
        .finally(function () {
          directChatActionKeyRef.current = "";
        });
    },
    [location.search, navigate, routeChatId, routeTaskId, showSnackbar, t],
  );

  useEffect(() => {
    if (routeChatId) {
      const existingByChat = findLoadedChat(function (item) {
        return Number(item && item.chatId) === Number(routeChatId);
      });
      if (existingByChat) {
        setActiveChat(existingByChat);
        markChatRead(existingByChat);
        return;
      }

      let cancelledByChat = false;
      rest
        .get(`/load_chat_messages/${routeChatId}?page=1&by=chat`)
        .then((response) => {
          if (cancelledByChat) return;

          const data = response && response.data ? response.data : {};
          const chat = data && data.task ? data.task : null;
          if (!chat || !chat.chatId) return;

          const msgs = Array.isArray(data.messages) ? data.messages : [];
          const last = msgs.length > 0 ? msgs[msgs.length - 1] : null;

          const newChat = {
            chatId: chat.chatId,
            chatType: chat.chatType || "task",
            projectId: chat.projectId || null,
            projectPic: chat.projectPic || "",
            chatPic: chat.chatPic || "",
            chatPicOverride: chat.chatPicOverride || "",
            taskId: chat.taskId || null,
            taskName: chat.title || chat.name || "",
            title: chat.title || chat.name || "",
            subscribers: Array.isArray(chat.subscribers)
              ? chat.subscribers
              : [],
            counterpart: chat.counterpart || null,
            client: chat.client || null,
            author: last && last.userName ? last.userName : "",
            userPic:
              (chat.counterpart && chat.counterpart.userPic) ||
              (chat.client && chat.client.userPic) ||
              (last && last.userPic ? last.userPic : ""),
            lastMessageDatetime:
              chat.lastMessageDatetime || (last && last.createdAt) || null,
            messageId: last && last.id ? last.id : null,
            message: last && last.message ? last.message : "",
            active: "",
            messageNtfc: 0,
            showEmoji: false,
            needsAnswer: Boolean(chat.needsAnswer),
          };

          writeChatCache(chat.chatId, chat, msgs);

          updateChatList(function (prev) {
            const list = Array.isArray(prev) ? prev : [];
            const exists = list.some(
              (item) => Number(item && item.chatId) === Number(newChat.chatId),
            );
            if (exists) return prev;
            return [newChat].concat(list);
          });

          setActiveChat(newChat);
          markChatRead(newChat);
        })
        .catch(function (error) {
          console.log("load_chat_messages error", error);
        });

      return () => {
        cancelledByChat = true;
      };
    }

    if (!routeTaskId) return;

    const existing = findLoadedChat(function (item) {
      return Number(item && item.taskId) === Number(routeTaskId);
    });
    if (existing) {
      setActiveChat(existing);
      markChatRead(existing);
      return;
    }

    let cancelled = false;
    rest
      .get(`/load_chat_messages/${routeTaskId}?page=1`)
      .then((response) => {
        if (cancelled) return;

        const data = response && response.data ? response.data : {};
        const task = data && data.task ? data.task : null;
        if (!task || !task.chatId) return;

        const msgs = Array.isArray(data.messages) ? data.messages : [];
        const last = msgs.length > 0 ? msgs[msgs.length - 1] : null;

        const newChat = {
          chatId: task.chatId,
          chatType: task.chatType || "task",
          projectId: task.projectId,
          projectPic: task.projectPic || "",
          chatPic: task.chatPic || "",
          chatPicOverride: task.chatPicOverride || "",
          taskId: task.taskId || task.id,
          taskName: task.title || task.name || "",
          title: task.title || task.name || "",
          subscribers: Array.isArray(task.subscribers) ? task.subscribers : [],
          counterpart: task.counterpart || null,
          client: task.client || null,
          author: last && last.userName ? last.userName : "",
          userPic:
            (task.counterpart && task.counterpart.userPic) ||
            (task.client && task.client.userPic) ||
            (last && last.userPic ? last.userPic : ""),
          lastMessageDatetime:
            task.lastMessageDatetime || (last && last.createdAt) || null,
          messageId: last && last.id ? last.id : null,
          message: last && last.message ? last.message : "",
          active: "",
          messageNtfc: 0,
          showEmoji: false,
          needsAnswer: Boolean(task.needsAnswer),
        };

        writeChatCache(task.chatId, task, msgs);

        updateChatList(function (prev) {
          const list = Array.isArray(prev) ? prev : [];
          const exists = list.some(
            (item) => Number(item && item.chatId) === Number(newChat.chatId),
          );
          if (exists) return prev;
          return [newChat].concat(list);
        });

        setActiveChat(newChat);
        markChatRead(newChat);
      })
      .catch((error) => {
        console.log("load_chat_messages error", error);
      });

    return () => {
      cancelled = true;
    };
  }, [routeTaskId, routeChatId]);

  const mobileLayerClass = isMobileViewport
    ? mobileChatOpen
      ? "z-[60]"
      : "z-[40]"
    : "";

  return (
    <div
      className={
        "fixed inset-0 sm:static sm:inset-auto flex h-full w-full flex-col overflow-hidden primary-bg-surface text-gray-900 dark:bg-gray-900 dark:text-slate-300 transition-colors duration-200 " +
        mobileLayerClass
      }
    >
      <div className="min-h-0 flex-1 w-full sm:max-w-[1400px] sm:mx-auto pb-[env(safe-area-inset-bottom)]">
        <div className="relative h-full w-full overflow-hidden">
          {/* Desktop layout */}
          {!isMobileViewport ? (
            <SplitPane
              key="messenger-desktop-split"
              className="messenger-chat-list-split hidden sm:flex h-full w-full min-w-0"
              direction="horizontal"
              dividerSize={8}
              onResizeEnd={function (sizes) {
                if (!Array.isArray(sizes) || sizes.length < 2) return;
                writeMessengerChatListWidth(sizes[0]);
              }}
            >
              <Pane
                defaultSize={savedDesktopChatListWidth}
                minSize={MESSENGER_CHAT_LIST_MIN_WIDTH}
                maxSize={MESSENGER_CHAT_LIST_MAX_WIDTH}
              >
                <div className="relative m-2 flex h-[calc(100%-1rem)] w-[calc(100%-1rem)] min-h-0 flex-col overflow-hidden rounded-2xl shadow-sm dark:border dark:border-gray-800 bg-white dark:bg-gray-900/40">
                  <TopMenu
                    variant="glass"
                    title={isFolderOpen ? folderTitle(openFolder) : t("messages.title", "Chats")}
                    leadingAction={isFolderOpen ? {
                      icon: ArrowLeftIcon,
                      onClick: closeArchivedChats,
                      label: t("messages.allChats", "All chats"),
                    } : undefined}
                    rightContent={headerActions}
                    mobileInlineActions={headerActions}
                  />

                  <div
                    ref={listContainerRef}
                    onScroll={handleScroll}
                    className="min-h-0 flex-1 overflow-y-auto pb-6"
                  >
                    <Linkify
                      componentDecorator={(href, text, key) => (
                        <a
                          className="break-all text-blue-600 hover:underline dark:text-blue-400"
                          target="_blank"
                          rel="noreferrer"
                          href={href}
                          key={key}
                        >
                          {text}
                        </a>
                      )}
                    >
                      <div className="px-3 py-3">
                        {!isFolderOpen ? (
                          <div>
                            {renderSearchControl("w-full rounded-2xl border border-gray-300 bg-gray-50 px-4 py-2 pl-10 text-sm text-gray-800 placeholder-gray-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-slate-300 dark:placeholder-slate-500 dark:focus:border-indigo-400 dark:focus:ring-indigo-400 dark:focus:bg-slate-800 transition-colors duration-200")}
                          </div>
                        ) : null}

                        {isSearchMode ? renderSearchResults() : <div className="mt-3">
                        {visibleChats.map((item) => (
                          <LongPress
                            key={item.chatId || item.messageId}
                            onLongPress={function (pt) {
                              suppressChatClickRef.current = true;
                              openChatContextMenu(pt, item);
                            }}
                          >
                            <div
                              onContextMenu={function (e) {
                                e.preventDefault();
                                openChatContextMenu(e, item);
                              }}
                            >
                              <ChatListItem
                                item={item}
                                t={t}
                                presence={chatPresenceProp(item)}
                                isSelected={isSelected(item)}
                                onOpen={() => {
                                  if (suppressChatClickRef.current) {
                                    suppressChatClickRef.current = false;
                                    return;
                                  }
                                  openChat(item);
                                }}
                              />
                            </div>
                          </LongPress>
                        ))}
                        </div>}
                      </div>
                    </Linkify>

                    {!isSearchMode ? (contentLoaded ? (
                      visibleChats.length === 0 ? (
                        renderEmptyChatsPlaceholder()
                      ) : null
                    ) : (
                      <div className="p-4 text-sm text-gray-700 dark:text-slate-300">
                        {t("messages.loading", "Loading...")}
                      </div>
                    )) : null}
                  </div>

                </div>
              </Pane>

              <Pane minSize={420}>
                <div className="flex min-w-0 min-h-0 h-full overflow-hidden bg-white/40 dark:bg-gray-900/20">
                  <div className="min-w-0 min-h-0 flex-1 overflow-hidden">
                    {composerOpen ? (
                      renderComposerPanel(false)
                    ) : (
                      <div className="relative h-full min-h-0">
                        <ChatView
                          ref={chatViewRef}
                          activeChat={activeChat}
                          isMobile={false}
                          onCloseMobile={closeMobileChat}
                          onMessageActivity={handleChatActivity}
                          onChatFlagsUpdate={handleChatFlagsUpdate}
                          onCreateDraftChat={createDirectChatForDraft}
                          onOpenChatSettings={openChatSettings}
                          onOpenUserProfile={openUserProfile}
                          onOpenChatMessageSearch={openChatMessageSearch}
                        />
                        {chatSettingsOpen && activeChat ? (
                          <div className="absolute inset-0 z-20 bg-white dark:bg-gray-900">
                            {renderChatSettingsPanel()}
                          </div>
                        ) : null}
                        {chatMessageSearchOpen && activeChat ? (
                          <div className="absolute inset-0 z-20 bg-white dark:bg-gray-900">
                            {renderChatMessageSearchPanel()}
                          </div>
                        ) : null}
                      </div>
                    )}
                  </div>
                </div>
              </Pane>
            </SplitPane>
          ) : null}

          {/* Mobile layout */}
          {isMobileViewport ? (
            <div className="sm:hidden absolute inset-0">
              {/* list layer */}
              <div
                className={
                  "absolute inset-0 z-[40] transition-transform duration-300 ease-out " +
                  (mobileChatOpen ? "-translate-x-[20%]" : "translate-x-0")
                }
              >
                <div className="relative flex h-full w-full flex-col bg-white/60 dark:bg-gray-900/40">
                  <TopMenu
                    variant="glass"
                    title={isFolderOpen ? folderTitle(openFolder) : t("messages.title", "Chats")}
                    leadingAction={isFolderOpen ? {
                      icon: ArrowLeftIcon,
                      onClick: closeArchivedChats,
                      label: t("messages.allChats", "All chats"),
                    } : undefined}
                    rightContent={headerActions}
                    mobileInlineActions={headerActions}
                  />

                  <div
                    ref={listContainerRef}
                    onScroll={handleScroll}
                    className="min-h-0 flex-1 overflow-y-auto pb-6"
                  >
                    <div className="p-2 sm:p-4">
                      {!isFolderOpen ? (
                        <div className="rounded-[20px] border border-slate-200/80 bg-white/90 p-3 shadow-sm shadow-slate-200/60 dark:border-white/8 dark:bg-white/6 dark:shadow-slate-950/40">
                          {renderSearchControl("w-full rounded-2xl border border-gray-200 bg-white px-4 py-2 pl-10 text-sm text-gray-900 outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-400/30 dark:border-gray-700 dark:bg-gray-800 dark:text-slate-300")}
                        </div>
                      ) : null}

                      {isSearchMode ? renderSearchResults() : <div className="mt-3">
                      {visibleChats.map((item) => (
                        <LongPress
                          key={item.chatId || item.messageId}
                          onLongPress={function (pt) {
                            suppressChatClickRef.current = true;
                            openChatContextMenu(pt, item);
                          }}
                        >
                          <div
                            onContextMenu={function (e) {
                              e.preventDefault();
                              openChatContextMenu(e, item);
                            }}
                          >
                            <ChatListItem
                              item={item}
                              presence={chatPresenceProp(item)}
                              t={t}
                              isSelected={isSelected(item)}
                              onOpen={() => {
                                if (suppressChatClickRef.current) {
                                  suppressChatClickRef.current = false;
                                  return;
                                }
                                openChat(item);
                              }}
                            />
                          </div>
                        </LongPress>
                      ))}
                      </div>}
                    </div>

                    {!isSearchMode ? (contentLoaded ? (
                      visibleChats.length === 0 ? (
                        renderEmptyChatsPlaceholder()
                      ) : null
                    ) : (
                      <div className="p-4 text-sm text-gray-700 dark:text-slate-300">
                        {t("messages.loading", "Loading...")}
                      </div>
                    )) : null}
                  </div>

                </div>
              </div>

            </div>
          ) : null}

          {mobileChatPortal}
          {mobileComposerPortal}

          <ContextMenu
            isOpen={isChatMenuOpen}
            anchorPoint={chatMenuAnchor}
            items={chatContextMenuItems}
            onClose={closeChatContextMenu}
          />

        </div>
      </div>
    </div>
  );
}
