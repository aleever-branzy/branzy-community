import React, {
  useMemo,
  useEffect,
  useState,
  useCallback,
  useContext,
  useRef,
  lazy,
  Suspense,
} from "react";
import {
  Routes,
  Route,
  Outlet,
  Navigate,
  useLocation,
  useNavigate,
  useParams,
} from "react-router-dom";
import { useTranslation } from "react-i18next";

import rest from "./http/axios";
import LeftMenu from "./LeftMenu";
import Snackbar from "./Components/SnackBar";

import BasicContext from "./Context/BasicContext";
import AppContext from "./Context/AppContext";
import { SocketProvider, SocketContext } from "./socket/SocketProvider";
import useSocketEvent from "./socket/useSocketEvent";
import PresenceBridge from "./presence/PresenceBridge";
import {
  getChats,
  hydrateChatListFromCache,
  refreshChatList,
  setChats,
  setUnreadTotal,
  useUnreadTotal,
  setWorkUnread,
  useWorkUnread,
} from "./Messenger/store/chatListStore";

import { HOST } from "./AppConfig";
import { isChatEngaged } from "./Messenger/notifications/soundManager";
import { setTitleBadge } from "./Messenger/notifications/titleBadge";
import NotificationFeed from "./notifications/NotificationFeed";
import ChatPopupHost from "./Messenger/popup/ChatPopupHost";
import OwlPatrol from "./Owls/OwlPatrol";
import {
  clearInvitations,
  refreshInvitations,
  removeInvitation,
  upsertInvitation,
} from "./ProjectList/invitationsStore";
import { hasMobileBottomNav, leftMenuHasPanel, leftMenuSection } from "./utils/navRoutes";
import {
  clearCompanyInvitations,
  refreshCompanyInvitations,
  removeCompanyInvitation,
  upsertCompanyInvitation,
} from "./People/companyInvitationsStore";
import { clearTeams, refreshTeams } from "./People/teamsStore";
import { ProjectContext } from "./Project/ProjectContext";
import useJoinProjectRoom from "./socket/useJoinProjectRoom";

const TasksPage = lazy(() => import("./Project/TasksPage.jsx"));
const ProjectsPage = lazy(() => import("./ProjectList/ProjectsPage.jsx"));
const PeoplePage = lazy(() => import("./People/PeoplePage.jsx"));
const RequestsPage = lazy(() => import("./Requests/RequestsPage.jsx"));
const MyTasksPage = lazy(() => import("./MyTasks/MyTasksPage.jsx"));
const ApprovalsPage = lazy(() => import("./Approvals/ApprovalsPage.jsx"));
const McpPage = lazy(() => import("./Mcp/McpPage.jsx"));
const VideoCallsPage = lazy(() => import("./Calls/VideoCallsPage.jsx"));
const CallDeepLinkRoute = lazy(() => import("./Calls/CallDeepLinkRoute.jsx"));
const ProjectSettingsPage = lazy(
  () => import("./Project/ProjectSettingsPage.jsx"),
);
const MessengerView = lazy(() => import("./Messenger/MessengerView"));
const SettingsView = lazy(() => import("./GlobalSettings/SettingsView"));
const DeleteAccountPage = lazy(() => import("./GlobalSettings/DeleteAccountPage"));
const SubscriptionPurchasePage = lazy(
  () => import("./GlobalSettings/Payment/SubscriptionPurchasePage"),
);
const SubscriptionCompanyPage = lazy(
  () => import("./GlobalSettings/Payment/SubscriptionCompanyPage"),
);
const SubscriptionModificationPage = lazy(
  () => import("./GlobalSettings/SubscriptionModificationPage"),
);
const SubscriptionPaymentHistoryPage = lazy(
  () => import("./GlobalSettings/SubscriptionPaymentHistoryPage"),
);
const AcceptProjectInvite = lazy(
  () => import("./ProjectList/AcceptProjectInvite"),
);
const SubscribeProjectWithLink = lazy(
  () => import("./Project/SubscribeProjectWithLink"),
);
import { CallProvider } from "./Calls/CallContext";
import GlobalCallOverlay from "./Calls/GlobalCallOverlay";
import { GlobalSearchProvider } from "./Search/GlobalSearchContext";
import GlobalSearchOverlay from "./Search/GlobalSearchOverlay";
import TaskWindows from "./Project/Task/TaskWindows";
import { readProjectMetaCache, removeProjectCache, writeProjectMetaCache } from "./Project/Board/viewCache";

function lazyElement(Component, props) {
  return (
    <Suspense fallback={null}>
      <Component {...props} />
    </Suspense>
  );
}
const LEFT_MENU_COLLAPSED_STORAGE_KEY = "branzy.left.menu.collapsed";
const SIDEBAR_PROJECT_LIST_STORAGE_KEY = "cacheSidebarProjectList";
const ACTIVE_PROJECT_ID_STORAGE_KEY = "branzy.active.project.id";

const PROJECT_PATHS = [
  "/web_app/tasks",
  "/web_app/analytics",
  "/web_app/project-settings",
];

const NARROW_CHATS_QUERY = "(max-width: 1099px)";

function normalizeProjectId(value) {
  var num = Number(value);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function normalizeFavouriteEditingMethod(value) {
  return value === "manual" ? "manual" : "auto";
}

const ProtectedRoute = ({ authorized, path, element, ...restProps }) => {
  if (!authorized) {
    return (
      <Route
        path={path}
        element={<Navigate to="/web_app/welcome" replace />}
        {...restProps}
      />
    );
  }
  return <Route path={path} element={element} {...restProps} />;
};

const ProtectedOutlet = ({ authorized }) => {
  if (!authorized) return <Navigate to="/web_app/welcome" replace />;
  return <Outlet />;
};

// Раздел «Результаты» стал вкладкой проекта: старые ссылки ведут туда.
function AnalyticsRedirect() {
  const { search } = useLocation();
  const params = new URLSearchParams(search);
  params.set("view", "results");
  return <Navigate to={"/web_app/tasks?" + params.toString()} replace />;
}

function LegacyProjectRedirect() {
  const { projectId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const projectContext = useContext(ProjectContext) || {};
  const setProjectId =
    typeof projectContext.setProjectId === "function"
      ? projectContext.setProjectId
      : function () {};

  useEffect(
    function () {
      var normalizedProjectId = normalizeProjectId(projectId);
      if (normalizedProjectId) {
        setProjectId(normalizedProjectId);
      }

      var pathname = location && location.pathname ? location.pathname : "";
      var search = location && location.search ? location.search : "";
      var nextUrl = "/web_app/tasks" + search;
      var legacyProject = normalizeProjectId(projectId);
      var withProject = function (url) {
        if (!legacyProject) return url;
        return url + (url.indexOf("?") >= 0 ? "&" : "?") + "project=" + legacyProject;
      };

      if (
        /\/project\/[^/]+\/analytics/.test(pathname) ||
        /\/project\/[^/]+\/reports/.test(pathname)
      ) {
        nextUrl = "/web_app/tasks?view=results";
      } else if (/\/project\/[^/]+\/settings/.test(pathname)) {
        nextUrl = "/web_app/project-settings" + search;
      } else if (/\/project\/[^/]+\/channels/.test(pathname)) {
        nextUrl = "/web_app/messages" + search;
      } else if (/\/project\/[^/]+\/gantt/.test(pathname)) {
        nextUrl = "/web_app/tasks?view=board";
      } else if (/\/project\/[^/]+\/board/.test(pathname)) {
        nextUrl = "/web_app/tasks?view=board";
      }

      navigate(withProject(nextUrl), { replace: true });
    },
    [projectId, location, navigate, setProjectId],
  );

  return null;
}

const PROJECT_VIEW_VALUES = ["board", "table", "gantt", "calendar", "list", "results"];

const EMPTY_PROJECT_META = {
  projectName: "",
  projectKind: "manual",
  projectPic: "",
  userRole: "viewer",
  permissions: {},
  settings: {},
  favouriteEditingMethod: "auto",
  boardView: "board",
  taskFilter: "",
  hasNewChanges: false,
  panelsSettings: {},
  columnsMeta: [],
};


function AppRouterSocketBridge(props) {
  const { authorized, snackbar, hideSnackBar, showSnackbar } = props;
  const { updateUserProfileEvent, logoutUserEvent } = useContext(AppContext);
  const location = useLocation();
  const navigate = useNavigate();

  var pathname = location && location.pathname ? location.pathname : "";
  var isSubscriptionPurchasePage =
    pathname === "/web_app/subscription/purchase" ||
    pathname === "/web_app/subscription/company";
  const socketCtx = useContext(SocketContext);
  // Phase 4: socket + emitSafe are no longer re-exposed via BasicContext.
  // Consumers read them directly from SocketContext through the useSocket hook.

  const handleSocketDisconnect =
    socketCtx && typeof socketCtx.handleSocketDisconnect === "function"
      ? socketCtx.handleSocketDisconnect
      : function () {};
  const socketConnected = Boolean(socketCtx && socketCtx.connected);
  const socketRecoveryEpoch = Number(
    (socketCtx && socketCtx.recoveryEpoch) || 0,
  );

  const [messageNtfc, setMessageNtfc] = useState(0);
  const [changeNtfc, setChangeNtfc] = useState(0);
  const [projectNotifications, setProjectNotifications] = useState({});
  const unreadTotal = useUnreadTotal();
  const workUnread = useWorkUnread();
  const [sidebarProjects, setSidebarProjects] = useState(function () {
    if (typeof window === "undefined") return [];
    try {
      var raw = window.localStorage.getItem(SIDEBAR_PROJECT_LIST_STORAGE_KEY);
      if (!raw) return [];
      var parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  });
  const [isLeftMenuCollapsed, setIsLeftMenuCollapsed] = useState(function () {
    if (typeof window === "undefined") return false;
    try {
      return (
        window.localStorage.getItem(LEFT_MENU_COLLAPSED_STORAGE_KEY) === "1"
      );
    } catch (e) {
      return false;
    }
  });
  const [activeProjectId, setActiveProjectId] = useState(function () {
    if (typeof window === "undefined") return null;
    try {
      return normalizeProjectId(
        window.localStorage.getItem(ACTIVE_PROJECT_ID_STORAGE_KEY),
      );
    } catch (e) {
      return null;
    }
  });
  const [projectMeta, setProjectMeta] = useState(EMPTY_PROJECT_META);
  const [projectActiveSessions, setProjectActiveSessions] = useState([]);
  const [projectMetaLoading, setProjectMetaLoading] = useState(false);
  const [projectMetaReady, setProjectMetaReady] = useState(false);
  // Какому проекту принадлежат загруженные метаданные: после смены проекта
  // один рендер держатся данные предыдущего, и готовыми их считать нельзя.
  const [projectMetaFor, setProjectMetaFor] = useState(null);
  const [projectMetaError, setProjectMetaError] = useState("");
  const [projectActiveColumnId, setProjectActiveColumnId] = useState(null);
  const [projectActiveColumnIds, setProjectActiveColumnIds] = useState([]);
  const [deniedProjectId, setDeniedProjectId] = useState(null);
  const failedProjectIdsRef = useRef(new Set());
  const personalChatsRefreshTimerRef = useRef(null);
  const activeProjectIdRef = useRef(activeProjectId);
  const activeProject = Array.isArray(sidebarProjects)
    ? sidebarProjects.find(function (item) {
        return Number(item && item.id) === Number(activeProjectId || 0);
      }) || null
    : null;
  const normalizedFavouriteEditingMethod = normalizeFavouriteEditingMethod(
    projectMeta && projectMeta.favouriteEditingMethod,
  );

  useJoinProjectRoom(activeProjectId ? Number(activeProjectId) : 0);

  useEffect(
    function () {
      var total = Number(unreadTotal || 0);
      setMessageNtfc(Number.isNaN(total) ? 0 : total);
    },
    [unreadTotal],
  );

  // Dot before the browser-tab title while there are unread messages — pure
  // derivation of the authoritative unread total, so it self-clears on read.
  useEffect(
    function () {
      setTitleBadge(Number(messageNtfc || 0) + workUnread > 0);
    },
    [messageNtfc, workUnread],
  );

  // На узком окне переписке не хватает места, поэтому колонка «Чаты» свёрнута,
  // пока её не развернут сами. Сохранённый выбор это не меняет.
  const [isNarrowWindow, setIsNarrowWindow] = useState(function () {
    return window.matchMedia(NARROW_CHATS_QUERY).matches;
  });
  const [narrowPanelOpened, setNarrowPanelOpened] = useState(false);
  useEffect(function () {
    const media = window.matchMedia(NARROW_CHATS_QUERY);
    function change() { setIsNarrowWindow(media.matches); }
    media.addEventListener("change", change);
    return function () { media.removeEventListener("change", change); };
  }, []);
  const foldsForChats = isNarrowWindow && leftMenuSection(pathname) === "chats";
  const leftMenuCollapsed = foldsForChats ? !narrowPanelOpened : isLeftMenuCollapsed;
  const toggleLeftMenuCollapse = useCallback(function () {
    if (foldsForChats) {
      setNarrowPanelOpened(function (prev) { return !prev; });
      return;
    }
    setIsLeftMenuCollapsed(function (prev) {
      return !prev;
    });
  }, [foldsForChats]);

  useEffect(
    function () {
      activeProjectIdRef.current = activeProjectId;
    },
    [activeProjectId],
  );

  // Фильтр или вид, изменённые, пока метаданные ещё грузятся, ответ сервера не должен откатить.
  const localMetaEditsRef = useRef({});

  useEffect(
    function () {
      if (projectMeta && projectMeta.cacheFor) {
        writeProjectMetaCache(projectMeta.cacheFor, projectMeta);
      }
    },
    [projectMeta],
  );

  const refreshProjectMeta = useCallback(
    function (targetProjectId) {
      var resolvedProjectId = normalizeProjectId(targetProjectId);
      if (!resolvedProjectId) {
        setProjectMeta(EMPTY_PROJECT_META);
        setProjectActiveSessions([]);
        setProjectMetaLoading(false);
        setProjectMetaReady(true);
        setProjectMetaError("");
        setProjectActiveColumnId(null);
        setProjectActiveColumnIds([]);
        return Promise.resolve(null);
      }

      var controller = new AbortController();
      setProjectMetaLoading(true);
      setProjectMetaError("");
      localMetaEditsRef.current = {};

      // Сохранённые метаданные открывают проект сразу, сервер уточняет их следом.
      var cached = readProjectMetaCache(resolvedProjectId);
      if (cached) {
        var cachedIds = Array.isArray(cached.activeColumnIds) ? cached.activeColumnIds : [];
        setProjectMeta(Object.assign({}, EMPTY_PROJECT_META, cached, { cacheFor: resolvedProjectId }));
        setProjectActiveSessions([]);
        setProjectActiveColumnIds(cachedIds);
        setProjectActiveColumnId(cachedIds.length ? cachedIds[0] : null);
        setProjectMetaFor(resolvedProjectId);
      }
      setProjectMetaReady(Boolean(cached));
      setDeniedProjectId(null);

      var request = rest
        .get("/load_project_meta/" + resolvedProjectId, {
          signal: controller.signal,
        })
        .then(function (response) {
          var rsp = response && response.data ? response.data : {};
          var nextFavouriteEditingMethod = normalizeFavouriteEditingMethod(
            rsp && rsp.favouriteEditingMethod,
          );

          failedProjectIdsRef.current.delete(resolvedProjectId);

          setProjectMeta(
            Object.assign({}, EMPTY_PROJECT_META, rsp, {
              favouriteEditingMethod: nextFavouriteEditingMethod,
              cacheFor: resolvedProjectId,
            }, localMetaEditsRef.current),
          );

          setProjectActiveSessions(
            Array.isArray(rsp.activeSessions) ? rsp.activeSessions : [],
          );

          var nextIds =
            Array.isArray(rsp.activeColumnIds) && rsp.activeColumnIds.length
              ? rsp.activeColumnIds
              : [];

          if (!nextIds.length && rsp.activeColumnId != null) {
            nextIds = [rsp.activeColumnId];
          }

          setProjectActiveColumnIds(nextIds);
          setProjectActiveColumnId(nextIds.length ? nextIds[0] : null);
          return rsp;
        })
        .catch(function (err) {
          if (err && err.name === "CanceledError") {
            return null;
          }

          // Только явный отказ сервера: при недоступном бэке (сеть, 5xx) проект не меняем.
          var status = err && err.response ? err.response.status : 0;
          var denied = status === 400 || status === 403 || status === 404;
          if (denied) {
            removeProjectCache(resolvedProjectId);
            setDeniedProjectId(resolvedProjectId);
          } else if (cached) {
            return null;
          }
          setProjectMeta(EMPTY_PROJECT_META);
          setProjectActiveSessions([]);
          setProjectMetaError("Нет доступа к проекту или ошибка загрузки.");
          setProjectActiveColumnId(null);
          setProjectActiveColumnIds([]);
          return null;
        })
        .finally(function () {
          setProjectMetaLoading(false);
          setProjectMetaReady(true);
          setProjectMetaFor(resolvedProjectId);
        });

      request.cancel = function () {
        controller.abort();
      };

      return request;
    },
    [],
  );

  useEffect(
    function () {
      var request = refreshProjectMeta(activeProjectId);
      return function cleanup() {
        if (request && typeof request.cancel === "function") {
          request.cancel();
        }
      };
    },
    [activeProjectId, refreshProjectMeta],
  );

  useEffect(
    function () {
      var currentId = normalizeProjectId(activeProjectId);
      // Отказ привязан к id: ошибка прошлого проекта не должна браковать следующий.
      if (!currentId || deniedProjectId !== currentId) return;

      failedProjectIdsRef.current.add(currentId);

      var candidates = Array.isArray(sidebarProjects) ? sidebarProjects : [];
      var next = candidates.find(function (item) {
        var id = normalizeProjectId(item && item.id);
        return id && !failedProjectIdsRef.current.has(id);
      });

      if (next) {
        setActiveProjectId(normalizeProjectId(next.id));
      }
    },
    [deniedProjectId, activeProjectId, sidebarProjects],
  );

  // Приглашение прилетает в персональную комнату user_{id}. Обновление после
  // реконнекта обязательно: пока сокет лежал, события просто не доходили.
  useEffect(
    function () {
      if (authorized !== true || !socketConnected) return;
      refreshInvitations();
      refreshCompanyInvitations();
    },
    [authorized, socketConnected],
  );

  useSocketEvent("project_kind_updated", function (payload) {
    if (Number(payload?.projectId) === Number(activeProjectId)) {
      setProjectMeta(prev => ({ ...prev, projectKind: payload.projectKind }));
    }
  });

  useSocketEvent("project_invitation", function (payload) {
    if (!payload || payload.id == null) return;

    if (payload.action === "revoked") {
      removeInvitation(payload.id);
      return;
    }

    upsertInvitation(payload);
  });

  // Команда, привязанная к проекту, добавила или убрала меня.
  useSocketEvent("project_membership", function () {
    refreshSidebarProjects();
  });

  useSocketEvent("company_invitation", function (payload) {
    if (!payload || payload.id == null) return;

    if (payload.action === "revoked") {
      removeCompanyInvitation(payload.id);
      return;
    }

    upsertCompanyInvitation(payload);
  });

  useSocketEvent("team", function () {
    refreshTeams();
  });

  useSocketEvent("update_list_of_project_active_users", function (payload) {
    if (!payload || !payload.user) return;
    const action = payload.action;
    const user = payload.user;
    const userId = user.userId != null ? Number(user.userId) : null;
    if (userId == null) return;

    setProjectActiveSessions(function (prev) {
      const list = Array.isArray(prev) ? prev : [];
      if (action === "remove") {
        return list.filter(function (item) {
          return Number(item.userId) !== userId;
        });
      }
      if (action === "add") {
        if (
          list.some(function (item) {
            return Number(item.userId) === userId;
          })
        ) {
          return list;
        }
        return list.concat([
          {
            userId: userId,
            userName: user.userName || "",
            userPic: user.userPic || "",
            userSessionId: user.userSessionId || "",
          },
        ]);
      }
      return list;
    });
  });

  const setFavouriteEditingMethod = useCallback(
    function (nextMethod) {
      if (!activeProjectId) {
        return Promise.resolve(normalizedFavouriteEditingMethod);
      }

      var normalizedMethod = normalizeFavouriteEditingMethod(nextMethod);
      var previousMethod = normalizeFavouriteEditingMethod(
        projectMeta && projectMeta.favouriteEditingMethod,
      );

      setProjectMeta(function (prev) {
        if (!prev) return prev;
        return Object.assign({}, prev, {
          favouriteEditingMethod: normalizedMethod,
        });
      });

      return rest
        .post("/update_project_settings", {
          projectId: Number(activeProjectId),
          attr: "favouriteEditingMethod",
          val: normalizedMethod,
        })
        .then(function (response) {
          var rsp = response && response.data ? response.data : {};
          var savedMethod = normalizeFavouriteEditingMethod(
            rsp && rsp.favouriteEditingMethod,
          );

          setProjectMeta(function (prev) {
            if (!prev) return prev;
            return Object.assign({}, prev, {
              favouriteEditingMethod: savedMethod,
            });
          });

          return savedMethod;
        })
        .catch(function (error) {
          setProjectMeta(function (prev) {
            if (!prev) return prev;
            return Object.assign({}, prev, {
              favouriteEditingMethod: previousMethod,
            });
          });

          if (typeof showSnackbar === "function") {
            showSnackbar("Не удалось сохранить режим редактора", "error");
          }

          throw error;
        });
    },
    [activeProjectId, normalizedFavouriteEditingMethod, projectMeta, showSnackbar],
  );

  // Личный режим проекта: "board" — полный (доска и полная задача), "list" — простой (лента по срокам).
  const boardView =
    projectMeta && projectMeta.boardView === "list" ? "list" : "board";
  const setBoardView = useCallback(
    function (nextView) {
      if (!activeProjectId) return Promise.resolve(boardView);
      var next = PROJECT_VIEW_VALUES.indexOf(nextView) >= 0 ? nextView : "board";
      var previous = boardView;
      localMetaEditsRef.current.boardView = next;
      setProjectMeta(function (prev) {
        return prev ? Object.assign({}, prev, { boardView: next }) : prev;
      });
      return rest
        .post("/update_project_settings", {
          projectId: Number(activeProjectId),
          attr: "boardView",
          val: next,
        })
        .then(function () {
          return next;
        })
        .catch(function (error) {
          setProjectMeta(function (prev) {
            return prev ? Object.assign({}, prev, { boardView: previous }) : prev;
          });
          throw error;
        });
    },
    [activeProjectId, boardView],
  );

  // Персональный фильтр задач проекта: хранится на сервере, одинаков на всех устройствах и для всех видов.
  const taskFilter = projectMeta && typeof projectMeta.taskFilter === "string" ? projectMeta.taskFilter : "";
  const setTaskFilter = useCallback(
    function (nextFilter) {
      if (!activeProjectId) return;
      var next = String(nextFilter || "");
      localMetaEditsRef.current.taskFilter = next;
      setProjectMeta(function (prev) {
        return prev ? Object.assign({}, prev, { taskFilter: next }) : prev;
      });
      rest
        .post("/update_project_settings", {
          projectId: Number(activeProjectId),
          attr: "taskFilter",
          val: next,
        })
        .catch(function (error) {
          console.error("taskFilter save error", error);
        });
    },
    [activeProjectId],
  );

  const projectContextValue = useMemo(
    function () {
      return {
        projectId: activeProjectId,
        project: activeProject,
        projectKind: projectMeta?.projectKind === "track" ? "track" : "manual",
        isMyTasks: !!projectMeta?.isMyTasks,
        setProjectId: setActiveProjectId,
        userRole: projectMeta && projectMeta.userRole ? projectMeta.userRole : "viewer",
        permissions: projectMeta && projectMeta.permissions ? projectMeta.permissions : {},
        activeTab: "",
        columnsMeta: projectMeta && projectMeta.columnsMeta ? projectMeta.columnsMeta : [],
        // Новый статус из таблицы/Ганта: дописываем без перезагрузки метаданных проекта.
        addColumnMeta: function (column) {
          setProjectMeta(function (prev) {
            if (!prev) return prev;
            return Object.assign({}, prev, { columnsMeta: (prev.columnsMeta || []).concat([column]) });
          });
        },
        updateColumnMeta: function (columnId, patch) {
          setProjectMeta(function (prev) {
            if (!prev) return prev;
            return Object.assign({}, prev, { columnsMeta: (prev.columnsMeta || []).map(function (column) {
              return Number(column.id) === Number(columnId) ? Object.assign({}, column, patch) : column;
            }) });
          });
        },
        removeColumnMeta: function (columnId) {
          setProjectMeta(function (prev) {
            if (!prev) return prev;
            return Object.assign({}, prev, { columnsMeta: (prev.columnsMeta || []).filter(function (column) {
              return Number(column.id) !== Number(columnId);
            }) });
          });
        },
        activeColumnId: projectActiveColumnId,
        activeColumnIds: projectActiveColumnIds,
        settings: projectMeta && projectMeta.settings ? projectMeta.settings : {},
        favouriteEditingMethod: normalizedFavouriteEditingMethod,
        boardView: boardView,
        savedView: projectMeta && projectMeta.boardView,
        enabledViews: projectMeta && projectMeta.enabledViews,
        taskFilter: taskFilter,
        setTaskFilter: setTaskFilter,
        setBoardView: setBoardView,
        setActiveColumnId: setProjectActiveColumnId,
        setActiveColumnIds: setProjectActiveColumnIds,
        setFavouriteEditingMethod: setFavouriteEditingMethod,
        channelsSidebarOpen: projectMeta
          ? !!(
              projectMeta.panelsSettings &&
              projectMeta.panelsSettings.channelsSidebarOpen
            )
          : false,
        loading: projectMetaLoading,
        metaReady: projectMetaReady && normalizeProjectId(projectMetaFor) === normalizeProjectId(activeProjectId),
        error: projectMetaError,
        refreshProject: function () {
          return refreshProjectMeta(activeProjectId);
        },
        projectName: projectMeta && projectMeta.projectName ? projectMeta.projectName : "",
        projectPic: projectMeta && projectMeta.projectPic ? projectMeta.projectPic : "",
        activeSessions: projectActiveSessions,
        hasNewChanges: !!(projectMeta && projectMeta.hasNewChanges),
        clearHasNewChanges: function () {
          setProjectMeta(function (prev) {
            if (!prev) return prev;
            return Object.assign({}, prev, { hasNewChanges: false });
          });
        },
      };
    },
    [
      activeProjectId,
      activeProject,
      projectMeta,
      projectActiveColumnId,
      projectActiveColumnIds,
      normalizedFavouriteEditingMethod,
      setFavouriteEditingMethod,
      boardView,
      taskFilter,
      setTaskFilter,
      setBoardView,
      projectMetaLoading,
      projectMetaReady,
      projectMetaFor,
      projectMetaError,
      refreshProjectMeta,
      projectActiveSessions,
    ],
  );

  const refreshSidebarProjects = useCallback(
    function () {
      if (!authorized) {
        setSidebarProjects([]);
        return Promise.resolve([]);
      }

      return rest
        .get("/load_project_list", {
          params: {
            accepted_only: true,
          },
        })
        .then(function (response) {
          var items =
            response && Array.isArray(response.data) ? response.data : [];
          setSidebarProjects(items);
          var allowedIds = items
            .map(function (item) {
              return normalizeProjectId(item && item.id);
            })
            .filter(Boolean);

          setActiveProjectId(function (prev) {
            var normalizedPrev = normalizeProjectId(prev);
            if (normalizedPrev && allowedIds.indexOf(normalizedPrev) >= 0) {
              return normalizedPrev;
            }
            return allowedIds.length > 0 ? allowedIds[0] : null;
          });
          if (typeof window !== "undefined") {
            try {
              window.localStorage.setItem(
                SIDEBAR_PROJECT_LIST_STORAGE_KEY,
                JSON.stringify(items),
              );
            } catch (e) {}
          }
          return items;
        })
        .catch(function () {
          return [];
        });
    },
    [authorized],
  );

  useEffect(
    function () {
      if (authorized !== true) return;

      // Rehydrate after auth becomes available. This also handles the app
      // being mounted once while authorization is still being resolved.
      hydrateChatListFromCache();
      refreshChatList();
    },
    [authorized],
  );

  useEffect(
    function () {
      if (authorized !== true || typeof window === "undefined") return;

      function handleOnline() {
        refreshChatList();
      }

      window.addEventListener("online", handleOnline);
      return function () {
        window.removeEventListener("online", handleOnline);
      };
    },
    [authorized],
  );

  const scheduleRefreshChatList = useCallback(
    function () {
      if (personalChatsRefreshTimerRef.current) return;
      personalChatsRefreshTimerRef.current = window.setTimeout(function () {
        personalChatsRefreshTimerRef.current = null;
        refreshChatList();
      }, 250);
    },
    [],
  );

  function loadNotificationSnapshot() {
    rest
      .get("/load_notifications_for_project_list")
      .then(function (response) {
        var notifications =
          response && response.data && response.data.allNotifications
            ? response.data.allNotifications
            : {};

        setProjectNotifications(notifications);

        var totals = Object.values(notifications || {}).reduce(
          function (acc, item) {
            if (!item) return acc;
            var m = item.messageNtfc ? Number(item.messageNtfc) : 0;
            var c = item.changeNtfc ? Number(item.changeNtfc) : 0;
            acc.message += Number.isNaN(m) ? 0 : m;
            acc.change += Number.isNaN(c) ? 0 : c;
            return acc;
          },
          { message: 0, change: 0 },
        );

        setChangeNtfc(totals.change);
        // Message unread state is owned by the chat-list response and socket
        // updates. This snapshot remains responsible only for change badges.
      })
      .catch(function () {
        // ignore snapshot errors
      });
  }

  useEffect(
    function () {
      if (authorized === true) {
        loadNotificationSnapshot();
        refreshInvitations();
        return;
      }
      clearInvitations();
      clearCompanyInvitations();
      clearTeams();
      setSidebarProjects([]);
      setActiveProjectId(null);
      setChats([], { recomputeUnread: false, persist: false });
      setUnreadTotal(0);
      setWorkUnread(0);
    },
    [
      authorized,
    ],
  );

  useEffect(
    function () {
      if (authorized !== true) {
        setSidebarProjects([]);
        return;
      }
      failedProjectIdsRef.current.clear();
      refreshSidebarProjects();
    },
    [authorized, refreshSidebarProjects],
  );

  // SocketProvider owns all browser-resume probes. Once it has verified or
  // restored the channel, REST catches up data that is not durably replayed by
  // Socket.IO (notifications, chat-list and invitations).
  useEffect(
    function () {
      if (authorized !== true || socketRecoveryEpoch < 1) return;
      loadNotificationSnapshot();
      refreshChatList();
      refreshSidebarProjects();
      refreshInvitations();
    },
    [authorized, socketRecoveryEpoch],
  );

  useEffect(
    function () {
      return function () {
        if (personalChatsRefreshTimerRef.current) {
          window.clearTimeout(personalChatsRefreshTimerRef.current);
          personalChatsRefreshTimerRef.current = null;
        }
      };
    },
    [],
  );

  useEffect(
    function () {
      if (typeof window === "undefined") return;
      try {
        window.localStorage.setItem(
          LEFT_MENU_COLLAPSED_STORAGE_KEY,
          isLeftMenuCollapsed ? "1" : "0",
        );
      } catch (e) {}
    },
    [isLeftMenuCollapsed],
  );

  useEffect(
    function () {
      if (typeof window === "undefined") return;
      try {
        if (activeProjectId) {
          window.localStorage.setItem(
            ACTIVE_PROJECT_ID_STORAGE_KEY,
            String(activeProjectId),
          );
        } else {
          window.localStorage.removeItem(ACTIVE_PROJECT_ID_STORAGE_KEY);
        }
      } catch (e) {}
    },
    [activeProjectId],
  );

  // Адресная строка — источник правды о проекте: /web_app/tasks?project=12&view=table&task=5.
  // URL → состояние: заход по ссылке / «назад» переключает активный проект.
  // Состояние → URL: выбор проекта в списке дописывает ?project= (и сбрасывает view прошлого проекта).
  var urlProjectId = normalizeProjectId(
    new URLSearchParams(location.search || "").get("project"),
  );
  var isProjectPath = PROJECT_PATHS.indexOf(pathname) >= 0;
  var syncedProjectRef = useRef({ url: null, active: activeProjectId });

  // Один эффект на оба направления: за проход пишем только в одну сторону. Два
  // встречных эффекта при расхождении менялись значениями без конца.
  useEffect(
    function () {
      var synced = syncedProjectRef.current;
      if (!isProjectPath) {
        synced.url = null;
        return;
      }
      var current = normalizeProjectId(activeProjectId);
      var urlChanged = synced.url !== urlProjectId;
      synced.url = urlProjectId;

      if (urlProjectId && urlChanged) {
        synced.active = urlProjectId;
        if (current !== urlProjectId) setActiveProjectId(urlProjectId);
        return;
      }

      if (authorized !== true || !current) return;
      var activeChanged = synced.active !== activeProjectId;
      synced.active = activeProjectId;
      if (urlProjectId === current) return;
      if (urlProjectId && !activeChanged) return;

      var next = new URLSearchParams(location.search || "");
      next.set("project", String(current));
      if (urlProjectId) {
        next.delete("view");
        next.delete("task");
      }
      navigate(
        { pathname: pathname, search: "?" + next.toString(), hash: location.hash },
        { replace: true, state: next.has("task") ? location.state : null },
      );
    },
    [authorized, isProjectPath, activeProjectId, urlProjectId, pathname, location.search, location.hash, location.state, navigate],
  );

  useSocketEvent("account_deleted", function () {
    logoutUserEvent();
    navigate("/web_app/welcome", { replace: true });
  });

  useSocketEvent("unread_messages", function (payload) {
    // Входящее в чат, который человек прямо сейчас видит, непрочитанным не
    // становится: ChatView отправит /chat/read, и сервер пришлёт "read" с
    // верными счётчиками. Применять «increment» до этого — мигание бейджа.
    if (
      payload &&
      (payload.action === "increment" || payload.action === "update" || !payload.action) &&
      isChatEngaged(payload.chatId)
    ) {
      return;
    }

    var projectId =
      payload && payload.projectId ? Number(payload.projectId) : 0;
    var projectMessageNtfc =
      payload && payload.projectMessageNtfc != null
        ? Number(payload.projectMessageNtfc)
        : null;
    var unreadTotal =
      payload && payload.unreadPersonal != null
        ? Number(payload.unreadPersonal)
        : null;

    if (unreadTotal !== null && !Number.isNaN(unreadTotal)) {
      setUnreadTotal(unreadTotal);
    }
    if (payload && payload.unreadProject != null) setWorkUnread(payload.unreadProject);

    setProjectNotifications(function (prev) {
      var next = prev;

      if (projectId) {
        next = Object.assign({}, prev);
        var existing = next[projectId] || {};
        next[projectId] = Object.assign({}, existing, {
          messageNtfc:
            projectMessageNtfc !== null
              ? projectMessageNtfc
              : existing.messageNtfc || 0,
          changeNtfc: existing.changeNtfc || 0,
        });
      }

      return next;
    });

    // A read receipt already includes authoritative counters. Patch the
    // shared list here so the sidebar also updates outside MessengerView.
    var readChatId = Number(payload && payload.chatId);
    var readCount = payload && payload.messageNtfc != null
      ? Number(payload.messageNtfc)
      : NaN;
    if (
      payload && payload.action === "read" &&
      readChatId > 0 && Number.isFinite(readCount) && readCount >= 0 &&
      getChats().some(function (chat) { return Number(chat.chatId) === readChatId; })
    ) {
      setChats(function (chats) {
        var changed = false;
        var next = chats.map(function (chat) {
          if (Number(chat.chatId) !== readChatId) return chat;
          var active = readCount > 0 ? "active" : "";
          if (Number(chat.messageNtfc || 0) === readCount && chat.active === active && chat.showEmoji === false) return chat;
          changed = true;
          return { ...chat, messageNtfc: readCount, active: active, showEmoji: false };
        });
        return changed ? next : chats;
      }, { recomputeUnread: false });
      return;
    }

    scheduleRefreshChatList();
  });

  return (
    <GlobalSearchProvider>
    <CallProvider>
    <ProjectContext.Provider value={projectContextValue}>
      <BasicContext.Provider
        value={{
          changeNtfc: changeNtfc,
          projectNotifications: projectNotifications,
          sidebarProjects: sidebarProjects,
          refreshSidebarProjects: refreshSidebarProjects,
          showSnackbar: showSnackbar,
          handleSocketDisconnect: handleSocketDisconnect,
          isLeftMenuCollapsed: leftMenuCollapsed,
        }}
      >
        <div className="app-router-root flex h-full min-h-0 flex-col bg-slate-50 text-gray-900 dark:bg-gray-900 dark:text-slate-300 transition-colors duration-300">
        {isSubscriptionPurchasePage ? null : (
          <LeftMenu
            messageNtfc={messageNtfc}
            workUnread={workUnread}
            projects={sidebarProjects}
            onReorderProjects={setSidebarProjects}
            collapsed={leftMenuCollapsed}
            onToggleCollapse={toggleLeftMenuCollapse}
          />
        )}

        <Snackbar
          open={snackbar.status}
          onClose={hideSnackBar}
          message={snackbar.message}
          severity={snackbar.severity}
          autoHideDuration={4000}
          anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        />
        {authorized && <NotificationFeed />}
        {authorized && <ChatPopupHost />}
        {authorized && <OwlPatrol />}

        <main
          className={
            "app-router-main flex flex-col flex-1 min-h-0 pb-0 md:pb-0 transition-colors duration-300 " +
            (isSubscriptionPurchasePage
              ? ""
              : !leftMenuCollapsed && leftMenuHasPanel(pathname)
                ? "md:pl-80"
                : "md:pl-20")
          }
        >
          <div
            className={
              "app-shell-scroll" +
              (hasMobileBottomNav(pathname) &&
              pathname !== "/web_app/tasks" &&
              !pathname.startsWith("/web_app/records")
                ? " has-mobile-nav"
                : "")
            }
          >
            <Routes>
              <Route index element={<Navigate to="tasks" replace />} />
              <Route path="home" element={<Navigate to="tasks" replace />} />
              {ProtectedRoute({
                path: "subscription/purchase",
                element: lazyElement(SubscriptionPurchasePage),
                authorized: authorized,
              })}
              <Route path="company/:companyId" element={<Navigate to="/web_app/people" replace />} />
              {ProtectedRoute({
                path: "subscription/company",
                element: lazyElement(SubscriptionCompanyPage),
                authorized: authorized,
              })}
              {ProtectedRoute({
                path: "subscription/:licenseId/modify",
                element: lazyElement(SubscriptionModificationPage),
                authorized: authorized,
              })}
              {ProtectedRoute({
                path: "subscription/:licenseId/payments",
                element: lazyElement(SubscriptionPaymentHistoryPage),
                authorized: authorized,
              })}
              {/* Ссылка на комнату: открывает pre-join и уводит на задачи */}

              {ProtectedRoute({
                path: "tasks",
                element: lazyElement(TasksPage),
                authorized: authorized,
              })}

              {ProtectedRoute({
                path: "requests",
                element: lazyElement(RequestsPage),
                authorized: authorized,
              })}

              {ProtectedRoute({
                path: "people",
                element: lazyElement(PeoplePage),
                authorized: authorized,
              })}

              {ProtectedRoute({
                path: "today",
                element: lazyElement(MyTasksPage),
                authorized: authorized,
              })}
              <Route path="my-tasks" element={<Navigate to="/web_app/today" replace />} />

              {ProtectedRoute({
                path: "approvals",
                element: lazyElement(ApprovalsPage),
                authorized: authorized,
              })}

              {ProtectedRoute({
                path: "projects",
                element: lazyElement(ProjectsPage),
                authorized: authorized,
              })}

              <Route element={<ProtectedOutlet authorized={authorized} />}>
                <Route path="ai" element={lazyElement(McpPage)} />
                {/* Страницы агента больше нет: подключение живёт в окне персонажа. */}
                <Route path="ai/agent" element={<Navigate to="/web_app/ai" replace />} />
                <Route path="agents" element={<Navigate to="/web_app/ai" replace />} />
                <Route path="mcp" element={<Navigate to="/web_app/ai" replace />} />
              </Route>

              {ProtectedRoute({
                path: "analytics",
                element: <AnalyticsRedirect />,
                authorized: authorized,
              })}

              {ProtectedRoute({
                path: "project-settings",
                element: lazyElement(ProjectSettingsPage),
                authorized: authorized,
              })}


              <Route path="records/:recordId?" element={<Navigate to="/web_app/tasks" replace />} />
              <Route path="meetings" element={<Navigate to="/web_app/tasks" replace />} />

              {/* ===== Protected section ===== */}
              <Route element={<ProtectedOutlet authorized={authorized} />}>
                <Route path="project/:projectId/*" element={<LegacyProjectRedirect />} />
              </Route>

              {ProtectedRoute({
                path: "accept_project_invite/:token",
                element: lazyElement(AcceptProjectInvite),
                authorized: authorized,
              })}

              {ProtectedRoute({
                path: "public_access/:accessType/:key",
                element: lazyElement(SubscribeProjectWithLink),
                authorized: authorized,
              })}

              {ProtectedRoute({
                path: "profile",
                element: lazyElement(SettingsView),
                authorized: authorized,
              })}

              {ProtectedRoute({
                path: "profile/delete-account",
                element: lazyElement(DeleteAccountPage),
                authorized: authorized,
              })}

              <Route path="profile/subscription" element={<Navigate to="/web_app/people?section=subscription" replace />} />

              {ProtectedRoute({
                path: "profile/:tab",
                element: lazyElement(SettingsView),
                authorized: authorized,
              })}

              <Route path="integrations_shop" element={<Navigate to="/web_app/profile" replace />} />

              <Route element={<ProtectedOutlet authorized={authorized} />}>
                <Route path="messages" element={lazyElement(MessengerView)}>
                  <Route index element={null} />
                  <Route path="id/:taskId" element={null} />
                  <Route path="chat/:chatId" element={null} />
                </Route>
                <Route path="calls" element={lazyElement(VideoCallsPage)} />
                <Route path="call/:roomKey" element={lazyElement(CallDeepLinkRoute)} />
              </Route>




            </Routes>
          </div>
        </main>
        </div>
        <TaskWindows />
        <GlobalSearchOverlay />
        <GlobalCallOverlay />
      </BasicContext.Provider>
    </ProjectContext.Provider>
    </CallProvider>
    </GlobalSearchProvider>
  );
}

const AppRouter = (props) => {
  const { authorized } = props;
  const { t } = useTranslation();

  const [snackbar, setSnackbar] = useState({
    status: false,
    message: "",
    severity: "success",
  });

  const showSnackbar = useCallback(function (message, severity) {
    var sev = severity || "success";
    setSnackbar({ status: true, message: message, severity: sev });
  }, []);

  const hideSnackBar = useCallback(function () {
    setSnackbar(function (s) {
      return Object.assign({}, s, { status: false, message: "" });
    });
  }, []);

  return (
    <SocketProvider host={HOST} showSnackbar={showSnackbar} t={t}>
      <PresenceBridge />
      <AppRouterSocketBridge
        authorized={authorized}
        snackbar={snackbar}
        hideSnackBar={hideSnackBar}
        showSnackbar={showSnackbar}
      />
    </SocketProvider>
  );
};

export default AppRouter;
