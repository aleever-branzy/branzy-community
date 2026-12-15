import React, { useContext, useEffect, useId, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  Cog6ToothIcon,
  SparklesIcon,
  UserCircleIcon,
} from "@heroicons/react/24/outline";
import { MdTaskAlt, MdFactCheck, MdHomeFilled, MdPeopleOutline, MdOutlineAssignment, MdWorkOutline, MdOutlineVideocam } from "react-icons/md";
import { IoFolderOutline, IoPaperPlaneOutline } from "react-icons/io5";
import { useTranslation } from "react-i18next";
import AppContext from "./Context/AppContext";
import BasicContext from "./Context/BasicContext";
import AgentDock from "./Agents/AgentDock";
import { useProject } from "./Project/ProjectContext";
import Avatar from "./Components/Avatar";
import useSelfConnectionStatus from "./presence/useSelfConnectionStatus";
import { hasMobileBottomNav, leftMenuHasPanel, leftMenuSection } from "./utils/navRoutes";
import ProjectListDrawer from "./Project/ProjectList/ProjectListDrawer.jsx";
import AddProject from "./ProjectList/AddProject.jsx";
import {
  acceptInvitation,
  declineInvitation,
  usePendingInvitations,
} from "./ProjectList/invitationsStore";
import rest from "./http/axios";
import { useApprovalList } from "./Project/Task/Approval/approvalData";
import useIncomingAssignments from "./Approvals/useIncomingAssignments";
import { useCompanyInvitations } from "./People/companyInvitationsStore";
import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  closestCenter,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

function classNames() {
  var classes = Array.prototype.slice.call(arguments);
  return classes.filter(Boolean).join(" ");
}

function SortableProjectItem(props) {
  var sortable = useSortable({ id: String(props.id) });
  var style = {
    transform: CSS.Transform.toString(sortable.transform),
    transition: sortable.transition,
    opacity: sortable.isDragging ? 0.6 : 1,
    position: "relative",
    zIndex: sortable.isDragging ? 10 : undefined,
  };
  return (
    <li ref={sortable.setNodeRef} style={style} {...sortable.attributes} {...sortable.listeners}>
      {props.children}
    </li>
  );
}

function normalizePath(pathname) {
  return typeof pathname === "string" ? pathname : "";
}

function getProjectInitial(name) {
  var normalized = String(name || "").trim();
  if (!normalized) return "P";
  return normalized.slice(0, 1).toUpperCase();
}

function SettingsMenu({ desktop = false, currentUser, selfStatus, profileActive, subscriptionPath }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef(null);
  const panelId = useId();
  const userPic = currentUser && currentUser.userPic;
  const userName = (currentUser && (currentUser.fullName || currentUser.name)) ||
    t("navigation.leftMenu.accessibility.profile", "Your profile");
  const profilePath = "/web_app/profile";
  const linkClass = "flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-gray-700 transition-colors hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-gray-900";

  function closeMenu() {
    setOpen(false);
  }

  return (
    <li
      className={classNames("relative", desktop && "w-full")}
      onBlur={function (event) {
        if (!event.currentTarget.contains(event.relatedTarget)) closeMenu();
      }}
      onKeyDown={function (event) {
        if (open && event.key === "Escape") {
          event.stopPropagation();
          closeMenu();
          triggerRef.current?.focus();
        }
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        onClick={function () { setOpen(function (value) { return !value; }); }}
        className={classNames(
          "flex w-full cursor-pointer flex-col items-center gap-1 font-medium transition-colors",
          desktop ? "rounded-xl px-1 py-2 text-[11px]" : "justify-center py-2.5 text-xs",
          desktop
            ? open || profileActive
              ? "bg-indigo-100/70 text-indigo-700 dark:bg-white/10 dark:text-white"
              : "text-slate-500 hover:bg-slate-900/[0.04] dark:text-gray-400 dark:hover:bg-white/5"
            : open
              ? "text-indigo-500 dark:text-indigo-400"
              : "text-gray-600 hover:text-black dark:text-gray-400 dark:hover:text-white",
        )}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
      >
        <Cog6ToothIcon className="h-6 w-6" aria-hidden="true" />
        <span className="w-full truncate text-center">
          {t("globalSettings.settingsView.navigation.title", "Settings")}
        </span>
      </button>

      {open ? (
        <>
          <div className="fixed inset-0 z-40" onClick={closeMenu} aria-hidden="true" />
          <div
            id={panelId}
            className={classNames(
              "absolute z-50 w-64 overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-xl dark:border-gray-800 dark:bg-gray-950",
              desktop ? "bottom-0 left-full ml-3" : "bottom-full right-0 mb-2",
            )}
          >
            <Link
              to={profilePath}
              onClick={closeMenu}
              className="flex items-center gap-3 border-b border-gray-100 px-4 py-3.5 transition-colors hover:bg-slate-50 focus-visible:outline focus-visible:-outline-offset-2 focus-visible:outline-indigo-500 dark:border-gray-800 dark:hover:bg-gray-900"
            >
              <Avatar src={userPic} size={36} selfStatus={selfStatus} />
              <div className="min-w-0 flex-1 truncate text-sm font-semibold text-gray-900 dark:text-gray-100">{userName}</div>
            </Link>
            <div className="flex flex-col gap-1 p-2">
              <NavLink end to={profilePath} onClick={closeMenu} className={linkClass}>
                <UserCircleIcon className="h-5 w-5 shrink-0 text-gray-400" aria-hidden="true" />
                {t("navigation.leftMenu.profile.title", "My profile")}
              </NavLink>
              <Link to={subscriptionPath} onClick={closeMenu} className={linkClass}>
                <SparklesIcon className="h-5 w-5 shrink-0 text-gray-400" aria-hidden="true" />
                {t("navigation.leftMenu.subscription.title", "Subscription")}
              </Link>
            </div>
          </div>
        </>
      ) : null}
    </li>
  );
}

export default function LeftMenu(props) {
  const { messageNtfc, workUnread = 0, projects = [], collapsed, onToggleCollapse, onReorderProjects } = props;
  const location = useLocation();
  const navigate = useNavigate();
  const { currentUser } = useContext(AppContext);
  const basicContext = useContext(BasicContext) || {};
  const projectContextValue = useProject();
  const projectContext = projectContextValue || {};
  const { refreshSidebarProjects, showSnackbar } = basicContext;
  const setProjectId =
    typeof projectContext.setProjectId === "function"
      ? projectContext.setProjectId
      : function () {};
  const selfStatus = useSelfConnectionStatus();
  const pendingApprovals = useApprovalList("pending").items?.length || 0;
  // Число на «Работе» — сумма чисел внутри раздела: «Главная» + «Согласования».
  // На «Главной» — непрочитанное в задачах и поручения, ждущие принятия.
  const homeBadge = workUnread + useIncomingAssignments().items.length;
  const workBadge = homeBadge + pendingApprovals;
  const { t } = useTranslation();
  const [projectListOpen, setProjectListOpen] = useState(false);
  const [isCreatingProject, setIsCreatingProject] = useState(false);
  const [showSubscriptionPurchase, setShowSubscriptionPurchase] = useState(false);
  const pendingInvitations = usePendingInvitations();
  const companyInvitations = useCompanyInvitations();

  function toggleProjectList() {
    setProjectListOpen(function (prev) {
      return !prev;
    });
  }

  const pathname = normalizePath(location.pathname);
  const subscriptionPath = showSubscriptionPurchase
    ? "/web_app/subscription/purchase"
    : "/web_app/people?section=subscription";
  useEffect(
    function () {
      var cancelled = false;
      var userId = currentUser && currentUser.id;
      setShowSubscriptionPurchase(false);
      if (!userId) return undefined;

      rest
        .get("/licenses/mine")
        .then(function (response) {
          if (cancelled) return;
          var data = response && response.data ? response.data : {};
          var owned = Array.isArray(data.owned) ? data.owned : [];
          var assigned = Array.isArray(data.assigned) ? data.assigned : [];
          var hasSubscription = owned.concat(assigned).some(function (license) {
            return license && ["active", "cancel_at_period_end", "pending"].includes(license.status);
          });
          setShowSubscriptionPurchase(!hasSubscription);
        })
        .catch(function () {
          if (!cancelled) setShowSubscriptionPurchase(false);
        });

      return function () { cancelled = true; };
    },
    [currentUser && currentUser.id],
  );

  const navigationItems = [
    {
      id: "my-tasks",
      badge: workBadge,
      name: t("myTasks.title", "Today"),
      bottomLabel: t("myTasks.title", "Today"),
      to: "/web_app/today",
      icon: MdTaskAlt,
      isActive: pathname === "/web_app/today",
    },
    {
      id: "tasks",
      name: t("projectsPage.title", "Projects"),
      bottomLabel: t("projectsPage.title", "Projects"),
      to: "/web_app/projects",
      icon: IoFolderOutline,
      isActive: pathname === "/web_app/projects",
    },
    {
      id: "messages",
      name: t("navigation.leftMenu.navigation.chats", "Chats"),
      bottomLabel: t("navigation.leftMenu.navigation.chats", "Chats"),
      to: "/web_app/messages",
      icon: IoPaperPlaneOutline,
      badge: messageNtfc > 0 ? messageNtfc : 0,
      isActive:
        pathname === "/web_app/messages" ||
        pathname.startsWith("/web_app/messages/"),
    },
    {
      id: "requests",
      name: t("requestForms.title", "Requests"),
      bottomLabel: t("requestForms.title", "Requests"),
      to: "/web_app/requests",
      icon: MdOutlineAssignment,
      isActive: pathname === "/web_app/requests",
    },
  ];

  const mobileNavigation = navigationItems;

  const section = leftMenuSection(pathname);
  const railItems = [
    { id: "work", label: t("navigation.leftMenu.sections.work", "Work"), to: "/web_app/today", icon: MdWorkOutline, badge: workBadge },
    {
      id: "chats",
      label: t("navigation.leftMenu.navigation.chats", "Chats"),
      to: "/web_app/messages",
      icon: IoPaperPlaneOutline,
      badge: messageNtfc > 0 ? messageNtfc : 0,
    },
    { id: "requests", label: t("requestForms.title", "Requests"), to: "/web_app/requests", icon: MdOutlineAssignment },
    { id: "people", label: t("navigation.leftMenu.sections.company", "Company"), to: "/web_app/people", icon: MdPeopleOutline, badge: companyInvitations.length > 0 ? companyInvitations.length : 0 },
  ];
  const inWork = section === "work";
  const inChats = section === "chats";
  const hasPanel = leftMenuHasPanel(pathname);
  const showPanel = hasPanel && !collapsed;
  // «Мои задачи» — личный проект пользователя: те же доска, таблица, гант, календарь и чат.
  const personalProject = projects.find(function (item) { return item && item.isMyTasks; });
  const projectsWithoutPersonal = projects.filter(function (item) { return !(item && item.isMyTasks); });
  const personalActive =
    pathname === "/web_app/tasks" &&
    !!personalProject &&
    String(projectContext.projectId) === String(personalProject.id);

  async function openPersonalProject() {
    var id = personalProject && personalProject.id;
    if (!id) {
      try {
        var response = await rest.get("/my_tasks_project");
        id = response && response.data && response.data.projectId;
        if (typeof refreshSidebarProjects === "function") refreshSidebarProjects();
      } catch (error) {
        if (typeof showSnackbar === "function") {
          showSnackbar(t("navigation.leftMenu.work.personalError", "Could not open My tasks."), "error");
        }
        return;
      }
    }
    if (!id) return;
    setProjectId(id);
    navigate("/web_app/tasks?project=" + encodeURIComponent(id));
  }
  const workItems = [
    { id: "home", label: t("navigation.leftMenu.work.home", "Home"), to: "/web_app/today", icon: MdHomeFilled, isActive: pathname === "/web_app/today", badge: homeBadge },
    { id: "personal", label: t("navigation.leftMenu.work.myTasks", "My tasks"), icon: MdTaskAlt, isActive: personalActive, onClick: openPersonalProject },
    { id: "approvals", label: t("approvals.list.title", "Approvals"), to: "/web_app/approvals", icon: MdFactCheck, isActive: pathname === "/web_app/approvals", badge: pendingApprovals },
    { id: "projects", label: t("projectsPage.title", "Projects"), to: "/web_app/projects", icon: IoFolderOutline, isActive: pathname === "/web_app/projects" },
  ];

  const chatItems = [
    {
      id: "chats",
      label: t("navigation.leftMenu.navigation.chats", "Chats"),
      to: "/web_app/messages",
      icon: IoPaperPlaneOutline,
      isActive: pathname === "/web_app/messages" || pathname.startsWith("/web_app/messages/"),
    },
    {
      id: "calls",
      label: t("videoCalls.title", "Video calls"),
      to: "/web_app/calls",
      icon: MdOutlineVideocam,
      isActive: pathname === "/web_app/calls",
    },
  ];
  const panelItems = inChats ? chatItems : workItems;
  const panelTitles = {
    chats: t("navigation.leftMenu.navigation.chats", "Chats"),
    work: t("navigation.leftMenu.sections.work", "Work"),
  };

  function handleAcceptInvite(invitation) {
    acceptInvitation(invitation.id)
      .then(function (projectId) {
        if (typeof refreshSidebarProjects === "function") {
          refreshSidebarProjects();
        }
        if (projectId) {
          setProjectId(projectId);
          navigate("/web_app/tasks");
        }
      })
      .catch(function () {
        if (typeof showSnackbar === "function") {
          showSnackbar("Не удалось принять приглашение", "error");
        }
      });
  }

  function handleDeclineInvite(invitation) {
    declineInvitation(invitation.id).catch(function () {
      if (typeof showSnackbar === "function") {
        showSnackbar("Не удалось отклонить приглашение", "error");
      }
    });
  }

  // Развёрнутое меню показывает первое приглашение целиком: принять или
  // отказаться можно не уходя с текущего экрана. Остальные — счётчиком,
  // который открывает drawer со всем списком.
  function renderInvitationCard() {
    if (!pendingInvitations.length) return null;

    var invitation = pendingInvitations[0];
    var restCount = pendingInvitations.length - 1;

    return (
      <div className="mt-3 border-t border-slate-200 pt-3 dark:border-white/10">
        <p className="text-xs font-medium text-indigo-600 dark:text-indigo-300">
          Приглашение в проект
        </p>
        <p className="mt-1 truncate text-sm font-medium text-slate-900 dark:text-white">
          {invitation.projectName}
        </p>
        {invitation.inviterName ? (
          <p className="truncate text-xs text-slate-500 dark:text-gray-400">
            Пригласил {invitation.inviterName}
          </p>
        ) : null}

        <div className="mt-2.5 flex gap-2">
          <button
            type="button"
            onClick={function () {
              handleDeclineInvite(invitation);
            }}
            className="flex-1 cursor-pointer rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 dark:border-white/15 dark:bg-white/5 dark:text-gray-300 dark:hover:bg-white/10 dark:hover:text-white"
          >
            Отказаться
          </button>
          <button
            type="button"
            onClick={function () {
              handleAcceptInvite(invitation);
            }}
            className="flex-1 cursor-pointer rounded-lg bg-indigo-600 px-2 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-500"
          >
            Принять
          </button>
        </div>

        {restCount > 0 ? (
          <button
            type="button"
            onClick={toggleProjectList}
            className="mt-2 w-full cursor-pointer text-xs text-indigo-600 underline-offset-2 transition hover:text-indigo-500 dark:text-indigo-300 dark:hover:text-indigo-200 hover:underline"
          >
            {"Ещё приглашений: " + restCount}
          </button>
        ) : null}
      </div>
    );
  }

  async function createProject(payload) {
    if (isCreatingProject) return;
    setIsCreatingProject(true);
    try {
      const response = await rest.post("/add_project", payload);
      const projectId = response && response.data && response.data.id;
      if (typeof refreshSidebarProjects === "function") {
        await refreshSidebarProjects();
      }
      if (projectId) {
        setProjectId(projectId);
        navigate("/web_app/tasks");
      }
    } catch (error) {
      if (typeof showSnackbar === "function") {
        showSnackbar(t("projectList.errors.create", "Error creating project. Try again later."), "error");
      }
      throw error;
    } finally {
      setIsCreatingProject(false);
    }
  }

  // Порядок проектов задаёт пользователь: тянем элемент в левой колонке.
  // distance:6 — чтобы обычный клик по проекту не превращался в drag.
  var projectSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function handleProjectDragEnd(event) {
    var active = event.active;
    var over = event.over;
    if (!over || active.id === over.id) return;
    var ids = projects.map(function (item) { return String(item.id); });
    var from = ids.indexOf(String(active.id));
    var to = ids.indexOf(String(over.id));
    if (from < 0 || to < 0) return;
    var next = arrayMove(projects, from, to);
    if (typeof onReorderProjects === "function") onReorderProjects(next);
    rest
      .post("/reorder_projects", {
        projectIds: next.map(function (item) { return item.id; }),
      })
      .catch(function () {
        if (typeof refreshSidebarProjects === "function") refreshSidebarProjects();
        if (typeof showSnackbar === "function") {
          showSnackbar(t("navigation.leftMenu.projects.reorderError", "Could not save project order."), "error");
        }
      });
  }

  function renderProjects() {
    return (
      <li className="flex min-h-0 flex-col">
        <div className={classNames("mb-3 flex items-center px-1", collapsed ? "justify-center" : "justify-between")}>
          {!collapsed ? (
            <span className="text-xs font-medium text-slate-500 dark:text-slate-500">
              {t("navigation.leftMenu.work.myProjects", "Projects")}
            </span>
          ) : null}
          <AddProject variant="icon" createProjectEvent={createProject} isLoading={isCreatingProject} />
        </div>
        <DndContext sensors={projectSensors} collisionDetection={closestCenter} onDragEnd={handleProjectDragEnd}>
        <SortableContext items={projectsWithoutPersonal.map(function (item) { return String(item.id); })} strategy={verticalListSortingStrategy}>
        <ul role="list" className="-mx-1 min-h-0 flex-1 space-y-1 overflow-y-auto">
          {projectsWithoutPersonal.map(function (item) {
            var title = String(item.name || "").trim() || t("navigation.leftMenu.projects.unnamed", "Untitled project");
            var active = pathname === "/web_app/tasks" && String(projectContext.projectId) === String(item.id);
            return (
              <SortableProjectItem key={item.id} id={item.id}>
                <button type="button" onClick={function () {
                    setProjectId(item.id);
                    navigate("/web_app/tasks");
                  }}
                  title={collapsed ? title : undefined} aria-current={active ? "true" : undefined}
                  className={classNames(
                    "flex w-full items-center rounded-xl text-left text-sm font-semibold transition",
                    active ? "bg-indigo-100/70 text-indigo-700 dark:bg-white/10 dark:text-white" : "text-slate-700 hover:bg-slate-900/[0.04] dark:text-gray-300 dark:hover:bg-white/5",
                    collapsed ? "justify-center p-2" : "gap-3 px-2 py-2",
                  )}>
                  <Avatar src={item.imgUrl} alt={title} fallback={getProjectInitial(title)} size={32} />
                  {!collapsed ? <span className="min-w-0 flex-1 truncate">{title}</span> : null}
                </button>
              </SortableProjectItem>
            );
          })}
        </ul>
        </SortableContext>
        </DndContext>
      </li>
    );
  }

  return (
    <>
      {hasMobileBottomNav(pathname) ? (
        <nav
          className={classNames(
            "fixed left-1/2 -translate-x-1/2 z-50 md:hidden",
            "w-[calc(100%-20px)] rounded-2xl border",
            "dark:border-white/10 dark:bg-gray-900",
            "border-black/10 bg-white",
          )}
          style={{ bottom: "max(1rem, env(safe-area-inset-bottom, 1rem))" }}
          role="navigation"
          aria-label={t(
            "navigation.leftMenu.accessibility.bottomNavigation",
            "Bottom navigation",
          )}
        >
          <ul
            className="grid gap-x-2"
            style={{
              gridTemplateColumns: `repeat(${mobileNavigation.length + 1}, minmax(0, 1fr))`,
            }}
          >
            {mobileNavigation.map(function (item) {
              return (
                <li key={item.id}>
                  <NavLink
                    to={item.to}
                    className={function () {
                      return classNames(
                        "flex flex-col items-center justify-center py-2.5 gap-1 relative text-xs font-medium",
                        item.isActive
                          ? "text-indigo-500 dark:text-indigo-400"
                          : "text-gray-600 hover:text-black dark:text-gray-400 dark:hover:text-white",
                      );
                    }}
                  >
                    <span className="relative inline-flex">
                      <item.icon aria-hidden="true" className="h-6 w-6" />
                      {item.badge ? (
                        <span className="absolute -right-2 -top-1 inline-flex min-w-4 items-center justify-center rounded-full bg-indigo-500 px-1 text-[10px] leading-4 text-white">
                          {item.badge}
                        </span>
                      ) : null}
                    </span>
                    <span className="truncate">
                      {item.bottomLabel || item.name}
                    </span>
                  </NavLink>
                </li>
              );
            })}

            <SettingsMenu
              currentUser={currentUser}
              selfStatus={selfStatus}
              subscriptionPath={subscriptionPath}
            />
          </ul>
        </nav>
      ) : null}

      <div className="hidden md:fixed md:inset-y-0 md:z-50 md:flex">
        <aside
          className="relative flex w-20 flex-col items-center border-r border-slate-200 primary-bg-surface dark:border-gray-800 dark:bg-slate-950"
          style={{
            paddingTop: "env(safe-area-inset-top, 0px)",
            paddingBottom: "env(safe-area-inset-bottom, 0px)",
          }}
        >
          <Link
            to="/web_app/today"
            className="mb-4 mt-4 flex items-center justify-center hover:opacity-90"
            title="Branzy"
          >
            <img
              src={`${import.meta.env.BASE_URL}images/branzy_logo.png`}
              alt="Branzy"
              className="h-11 w-11 rounded-lg object-cover"
            />
          </Link>

          <nav className="flex min-h-0 w-full flex-1 flex-col" aria-label="Sections">
            <ul role="list" className="flex w-full flex-col items-center gap-1 overflow-y-auto px-2">
              {railItems.map(function (item) {
                var active = section === item.id;
                return (
                  <li key={item.id} className="w-full">
                    <NavLink
                      to={item.to}
                      aria-current={active ? "page" : undefined}
                      className={classNames(
                        "group flex w-full flex-col items-center gap-1 rounded-xl px-1 py-2 text-[11px] font-medium transition-colors duration-150",
                        active
                          ? "bg-indigo-100/70 text-indigo-700 dark:bg-white/10 dark:text-white"
                          : "text-slate-500 hover:bg-slate-900/[0.04] hover:text-slate-900 dark:text-gray-400 dark:hover:bg-white/5 dark:hover:text-white",
                      )}
                    >
                      <span className="relative inline-flex transition-transform duration-150 group-hover:scale-110">
                        <item.icon aria-hidden="true" className="h-6 w-6" />
                        {item.badge ? (
                          <span className="absolute -right-2.5 -top-1.5 inline-flex min-w-4 items-center justify-center rounded-full bg-indigo-500 px-1 text-[10px] font-medium leading-4 text-white">
                            {item.badge}
                          </span>
                        ) : null}
                      </span>
                      <span className="w-full truncate text-center">{item.label}</span>
                    </NavLink>
                  </li>
                );
              })}
            </ul>

            <ul role="list" className="mt-auto flex w-full flex-col items-center gap-1 px-2 pb-3 pt-2">
              <SettingsMenu
                desktop
                currentUser={currentUser}
                selfStatus={selfStatus}
                profileActive={pathname.startsWith("/web_app/profile")}
                subscriptionPath={subscriptionPath}
              />
            </ul>
          </nav>
        </aside>

        {hasPanel && typeof onToggleCollapse === "function" ? (
          <button
            type="button"
            onClick={onToggleCollapse}
            className={classNames(
              "absolute bottom-6 z-10 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-sm transition hover:bg-slate-50 hover:text-slate-900 dark:border-white/15 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-gray-800 dark:hover:text-white",
              collapsed ? "left-[4.25rem]" : "left-[19.25rem]",
            )}
            title={collapsed ? "Развернуть меню" : "Свернуть меню"}
            aria-label={collapsed ? "Развернуть меню" : "Свернуть меню"}
          >
            {collapsed ? (
              <ChevronRightIcon className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronLeftIcon className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        ) : null}

        {showPanel ? (
          <aside
            className="flex w-60 flex-col border-r border-slate-200 primary-bg-surface px-4 dark:border-gray-800 dark:bg-slate-950"
            style={{
              paddingTop: "env(safe-area-inset-top, 0px)",
              paddingBottom: "env(safe-area-inset-bottom, 0px)",
            }}
          >
            <h2 className="mb-4 mt-4 px-1 py-1.5 text-sm font-medium text-slate-500 dark:text-slate-400">
              {panelTitles[section]}
            </h2>

            <ul role="list" className="-mx-1 space-y-1">
              {panelItems.map(function (item) {
                return (
                  <li key={item.id}>
                    {item.onClick ? (
                      <button
                        type="button"
                        onClick={item.onClick}
                        aria-current={item.isActive ? "page" : undefined}
                        className={classNames(
                          item.isActive
                            ? "bg-indigo-100/70 text-indigo-700 dark:bg-white/10 dark:text-white"
                            : "text-slate-800 hover:bg-slate-900/[0.04] dark:text-gray-200 dark:hover:bg-white/5",
                          "group flex w-full cursor-pointer items-center gap-x-3 rounded-lg px-2 py-2 text-left text-sm font-medium transition-colors duration-150",
                        )}
                      >
                        <item.icon aria-hidden="true" className={classNames("h-5 w-5 shrink-0 transition-transform duration-150 group-hover:scale-110", item.isActive ? "text-indigo-600 dark:text-indigo-300" : "text-slate-400 dark:text-gray-400")} />
                        <span className="flex-1 truncate">{item.label}</span>
                      </button>
                    ) : (
                    <NavLink
                      to={item.to}
                      end={item.end}
                      className={classNames(
                        item.isActive
                          ? "bg-indigo-100/70 text-indigo-700 dark:bg-white/10 dark:text-white"
                          : "text-slate-800 hover:bg-slate-900/[0.04] dark:text-gray-200 dark:hover:bg-white/5",
                        "group flex items-center gap-x-3 rounded-lg px-2 py-2 text-sm font-medium transition-colors duration-150",
                      )}
                    >
                      <item.icon aria-hidden="true" className={classNames("h-5 w-5 shrink-0 transition-transform duration-150 group-hover:scale-110", item.isActive ? "text-indigo-600 dark:text-indigo-300" : "text-slate-400 dark:text-gray-400")} />
                      <span className="flex-1 truncate">{item.label}</span>
                      {item.badge ? (
                        <span className="rounded-full bg-indigo-600 px-1.5 text-xs font-semibold leading-5 text-white">{item.badge}</span>
                      ) : null}
                    </NavLink>
                    )}
                  </li>
                );
              })}
            </ul>

            {inWork && pendingInvitations.length > 0 ? (
              <div className="flex flex-col gap-3">{renderInvitationCard()}</div>
            ) : null}

            {inWork ? <div className="my-3 border-t border-slate-200 dark:border-white/10" /> : null}

            {inWork ? (
              <ul role="list" className="flex min-h-0 flex-1 flex-col pb-4">
                {renderProjects()}
              </ul>
            ) : null}
            {/* Место под персонажа агента под списком проектов */}
            <div className="mt-auto h-36 shrink-0" aria-hidden="true" />
          </aside>
        ) : null}
        {/* У People своя широкая колонка той же ширины (PeoplePage), персонаж садится в неё */}
        <AgentDock projects={projects} panelShown={showPanel || section === "people" || section === "requests"} />
      </div>

      {projectContextValue ? (
        <ProjectListDrawer
          open={projectListOpen}
          onClose={function () {
            setProjectListOpen(false);
          }}
          onProjectSelected={function () {
            setProjectListOpen(false);
            navigate("/web_app/tasks");
          }}
        />
      ) : null}
    </>
  );
}
