import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeftIcon,
  ChevronDownIcon,
  EllipsisVerticalIcon,
} from "@heroicons/react/24/outline";
import { useTranslation } from "react-i18next";
import { useTopMenuActions } from "./TopMenuActionsContext.jsx";

function classNames() {
  return Array.prototype.slice.call(arguments).filter(Boolean).join(" ");
}

const VARIANT_STYLES = {
  solid: {
    root:
      "border-b border-gray-200 bg-white transition-colors duration-200 ease-out dark:border-gray-800 dark:bg-gray-900",
    container: "mx-auto px-4",
    row: "flex h-[55px] items-center gap-3",
    title: "text-base font-semibold text-gray-900 dark:text-gray-300",
    subtitle: "text-sm text-gray-500 dark:text-slate-400",
    actionButton:
      "text-gray-600 hover:bg-gray-100 hover:text-gray-900 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white",
    iconRing: "ring-slate-200 dark:ring-slate-700",
    popup:
      "border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900",
  },
  glass: {
    root:
      "shrink-0 border-b border-slate-200/80 bg-white/85 pt-[env(safe-area-inset-top)] backdrop-blur-sm transition-colors duration-200 ease-out dark:border-white/8 dark:bg-[#0f1728]/88",
    container: "mx-auto w-full px-4 sm:px-6",
    row: "flex h-[55px] items-center gap-3",
    title: "text-base font-semibold text-slate-900 dark:text-white",
    subtitle: "text-sm text-slate-500 dark:text-slate-300",
    actionButton:
      "text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-300 dark:hover:bg-white/8 dark:hover:text-white",
    iconRing: "ring-slate-200/80 dark:ring-white/10",
    popup:
      "border-slate-200/80 bg-white dark:border-white/10 dark:bg-[#0f1728]",
  },
  // Шапка-карточка страницы: отступы со всех сторон, скруглённые края, как у ChatView.
  card: {
    root:
      "relative z-10 m-2 mt-[max(0.5rem,env(safe-area-inset-top))] shrink-0 rounded-2xl bg-white shadow-sm transition-colors duration-200 ease-out dark:border dark:border-gray-800 dark:bg-gray-900",
    container: "mx-auto w-full px-4 sm:px-6",
    row: "flex h-14 items-center gap-3",
    title: "text-base font-semibold text-slate-900 dark:text-white",
    subtitle: "text-sm text-slate-500 dark:text-slate-300",
    actionButton:
      "text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-300 dark:hover:bg-white/8 dark:hover:text-white",
    iconRing: "ring-slate-200/80 dark:ring-white/10",
    popup:
      "border-slate-200/80 bg-white dark:border-white/10 dark:bg-gray-900",
  },
};

function ActionButton(props) {
  const { icon: Icon, onClick, to, label, active, className } = props;
  const elementClassName = classNames(
    "inline-flex rounded-md p-2 focus:outline-2 focus:outline-offset-2 focus:outline-indigo-500 transition-colors cursor-pointer",
    active ? "bg-gray-100 dark:bg-slate-800" : "",
    className,
  );

  if (to) {
    return (
      <Link to={to} className={elementClassName} aria-label={label}>
        <Icon className="h-5 w-5" aria-hidden="true" />
      </Link>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className={elementClassName}
      aria-label={label}
      aria-pressed={active ? "true" : undefined}
    >
      <Icon className="h-5 w-5" aria-hidden="true" />
    </button>
  );
}

export default function TopMenu(props) {
  const {
    title,
    titleImage,
    // Иконка вместо картинки (у «My tasks» она всегда одна и та же).
    titleIcon: TitleIcon,
    subtitle,
    // Если задан — название проекта становится ссылкой (на настройки проекта).
    titleTo,
    titleMenuContent,
    centerContent,
    rightContent,
    mobileActions: mobileActionsProp,
    mobileInlineActions: mobileInlineActionsProp,
    // Хвост правого кластера на десктопе (меню проекта ⋮). На мобиле те же
    // пункты приходят через mobileMenuFooter, чтобы не было двух иконок ⋮.
    trailingContent,
    // Контент сразу справа от названия (например, переключатель видов проекта).
    afterTitleContent,
    mobileMenuFooter,
    presenceContent,
    leadingAction,
    showBack = false,
    backTo = "/web_app/tasks",
    backLabel,
    variant = "solid",
    withSafeAreaTop = true,
  } = props;

  const { t } = useTranslation();
  const {
    actions,
    mobileActions,
    inlineMobileActions,
    headerTitle,
    headerImage,
    headerMode,
    _setCloseMobileMenu,
  } = useTopMenuActions();

  const [titleMenuOpen, setTitleMenuOpen] = useState(false);
  const [mobileActionsOpen, setMobileActionsOpen] = useState(false);

  useEffect(
    function () {
      _setCloseMobileMenu(function () {
        setTitleMenuOpen(false);
        setMobileActionsOpen(false);
      });
    },
    [_setCloseMobileMenu],
  );

  const styles = VARIANT_STYLES[variant] || VARIANT_STYLES.solid;
  const resolvedTitle = headerTitle || title || "";
  const resolvedTitleImage =
    headerMode === "title"
      ? headerImage || null
      : headerImage || titleImage || null;
  const resolvedDesktopActions = rightContent || actions;
  const resolvedMobileActions = mobileActionsProp || mobileActions || resolvedDesktopActions;
  const resolvedInlineMobileActions =
    mobileInlineActionsProp || inlineMobileActions || null;
  // Мобильный ⋮ нужен и когда у вкладки нет своих действий, но есть меню
  // проекта (например, на «Каналах» или «Аналитике»).
  const hasMobileMenu = !!(resolvedMobileActions || mobileMenuFooter);
  const canOpenTitleMenu = headerMode !== "title" && !!titleMenuContent;
  const showSubtitle = headerMode !== "title" && !!subtitle;

  const titleDesktopNode = useMemo(
    function () {
      return (
        <>
          {TitleIcon ? (
            <TitleIcon className="hidden h-8 w-8 shrink-0 text-indigo-600 dark:text-indigo-300 sm:block" aria-hidden="true" />
          ) : resolvedTitleImage ? (
            <div className="hidden shrink-0 sm:block">
              <img
                src={resolvedTitleImage}
                alt={resolvedTitle}
                className={classNames(
                  "h-8 w-8 rounded-lg object-cover ring-1",
                  styles.iconRing,
                )}
              />
            </div>
          ) : null}
          <div className="hidden min-w-0 shrink-0 sm:block">
            {titleTo ? (
              <Link
                to={titleTo}
                title={resolvedTitle}
                className={classNames(
                  "-mx-1 block truncate rounded-md px-1 py-0.5 transition-colors hover:bg-gray-100 dark:hover:bg-slate-800",
                  styles.title,
                )}
              >
                {resolvedTitle}
              </Link>
            ) : (
              <div className={classNames("truncate", styles.title)}>{resolvedTitle}</div>
            )}
          </div>
        </>
      );
    },
    [resolvedTitle, resolvedTitleImage, TitleIcon, titleTo, styles.iconRing, styles.title],
  );

  const rootClassName =
    variant === "glass" && withSafeAreaTop === false
      ? styles.root.replace(" pt-[env(safe-area-inset-top)]", "")
      : variant === "card" && withSafeAreaTop === false
        ? styles.root.replace("mt-[max(0.5rem,env(safe-area-inset-top))]", "mt-2")
        : styles.root;

  return (
    <div className={rootClassName}>
      <div className={styles.container}>
        <div className={styles.row}>
          <div className="flex min-w-0 shrink-0 items-center gap-x-2">
            {leadingAction ? (
              <ActionButton
                icon={leadingAction.icon}
                onClick={leadingAction.onClick}
                to={leadingAction.to}
                label={leadingAction.label}
                active={leadingAction.active}
                className={classNames(styles.actionButton, leadingAction.className)}
              />
            ) : null}

            {showBack ? (
              <ActionButton
                icon={ArrowLeftIcon}
                to={backTo}
                label={
                  backLabel ||
                  t(
                    "components.layout.topMenu.navigation.backToProjectList",
                    "Back to projects",
                  )
                }
                className={styles.actionButton}
              />
            ) : null}

            {titleDesktopNode}

            {afterTitleContent || null}

            <div className="relative min-w-0 sm:hidden">
              {canOpenTitleMenu ? (
                <button
                  type="button"
                  className={classNames(
                    "flex min-w-0 flex-col items-start rounded-md px-1 py-0.5 text-left transition-colors cursor-pointer",
                    styles.actionButton,
                  )}
                  onClick={function (event) {
                    if (event && event.stopPropagation) event.stopPropagation();
                    setTitleMenuOpen(function (prev) {
                      return !prev;
                    });
                  }}
                  aria-haspopup="menu"
                  aria-expanded={titleMenuOpen ? "true" : "false"}
                >
                  <div className={classNames("truncate leading-tight", styles.title)}>
                    {resolvedTitle}
                  </div>
                  <div
                    className={classNames(
                      "flex items-center gap-1 leading-tight",
                      styles.subtitle,
                    )}
                  >
                    <span>{subtitle}</span>
                    <ChevronDownIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
                  </div>
                </button>
              ) : (
                <div className="min-w-0">
                  {titleTo ? (
                    <Link
                      to={titleTo}
                      className={classNames("block truncate", styles.title)}
                    >
                      {resolvedTitle}
                    </Link>
                  ) : (
                    <div className={classNames("truncate", styles.title)}>{resolvedTitle}</div>
                  )}
                  {showSubtitle ? (
                    <div className={classNames("truncate", styles.subtitle)}>
                      {subtitle}
                    </div>
                  ) : null}
                </div>
              )}

              {canOpenTitleMenu && titleMenuOpen ? (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={function () {
                      setTitleMenuOpen(false);
                    }}
                    aria-hidden="true"
                  />
                  <div
                    role="menu"
                    className={classNames(
                      "absolute left-0 top-full z-50 mt-2 w-72 overflow-hidden rounded-2xl border shadow-xl",
                      styles.popup,
                    )}
                  >
                    {titleMenuContent}
                  </div>
                </>
              ) : null}
            </div>
          </div>

          {centerContent ? (
            <div className="hidden min-w-0 flex-1 sm:flex">{centerContent}</div>
          ) : (
            <div className="hidden min-w-0 flex-1 sm:block" />
          )}

          <div className="ml-auto flex shrink-0 items-center gap-x-1">
            {presenceContent}

            {resolvedDesktopActions ? (
              <div className="hidden items-center gap-1 sm:flex">{resolvedDesktopActions}</div>
            ) : null}

            {trailingContent ? (
              <div className="hidden items-center gap-1 sm:flex">{trailingContent}</div>
            ) : null}

            {resolvedInlineMobileActions ? (
              <div className="flex items-center gap-1 sm:hidden">
                {resolvedInlineMobileActions}
              </div>
            ) : null}

            {!resolvedInlineMobileActions && hasMobileMenu ? (
              <div className="relative sm:hidden">
                <button
                  type="button"
                  onClick={function () {
                    setMobileActionsOpen(function (prev) {
                      return !prev;
                    });
                  }}
                  className={classNames(
                    "rounded-full p-2 transition-colors",
                    styles.actionButton,
                  )}
                  aria-label={t(
                    "components.layout.topMenu.accessibility.actions",
                    "Actions",
                  )}
                >
                  <EllipsisVerticalIcon className="h-5 w-5" />
                </button>

                {mobileActionsOpen ? (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={function () {
                        setMobileActionsOpen(false);
                      }}
                      aria-hidden="true"
                    />
                    <div
                      className={classNames(
                        "absolute right-0 top-full z-50 mt-1 flex min-w-[180px] flex-col gap-1 rounded-xl border p-2 shadow-lg",
                        styles.popup,
                      )}
                    >
                      {resolvedMobileActions}
                      {mobileMenuFooter}
                    </div>
                  </>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
