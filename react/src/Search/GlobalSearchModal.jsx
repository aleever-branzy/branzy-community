import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import { MagnifyingGlassIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { useTranslation } from "react-i18next";
import { searchEntities, searchMessages } from "../http/searchService";
import { formatCompactDateTime } from "../Components/CompactDateTime.jsx";
import "./GlobalSearchModal.css";

const ALL_SEARCH_TABS = ["tasks", "contacts", "messages"];
const MIN_QUERY_LENGTH = 2;
const SEARCH_DEBOUNCE_MS = 300;

function initialsOf(text) {
  return String(text || "").trim().slice(0, 1).toUpperCase() || "?";
}

function Avatar({ image, name, tone }) {
  return (
    <span
      className={
        "flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full text-sm font-medium " +
        (tone || "bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300")
      }
    >
      {image ? (
        <img src={image} alt="" className="h-full w-full object-cover" />
      ) : (
        initialsOf(name)
      )}
    </span>
  );
}

/**
 * Глобальный поиск: единая модалка с переключателем «Задачи / Контакты /
 * Сообщения». Контакты объединяют людей и группы одной вкладкой —
 * отдельная вкладка «Группы» не нужна. Открывается из GlobalSearchOverlay
 * (см. GlobalSearchContext), а не только из TopMenu доски.
 */
export default function GlobalSearchModal({ initialTab, projectId, tabs, onClose, onOpenResult }) {
  const { t } = useTranslation();
  const inputRef = useRef(null);
  const dialogRef = useRef(null);
  const overlayRef = useRef(null);
  const debRef = useRef(null);
  const closeTimerRef = useRef(null);
  const restoreFocusRef = useRef(true);
  const searchRunRef = useRef(0);
  const cancelRef = useRef(null);
  const [mounted, setMounted] = useState(false);
  const [opening, setOpening] = useState(false);

  var resolvedTabs = tabs && tabs.length > 0 ? tabs : ALL_SEARCH_TABS;
  const [tab, setTab] = useState(resolvedTabs.indexOf(initialTab) >= 0 ? initialTab : resolvedTabs[0]);
  const [query, setQuery] = useState("");
  const [isSearching, setIsSearching] = useState(false);

  const [tasks, setTasks] = useState([]);
  const [similarTasks, setSimilarTasks] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [messages, setMessages] = useState([]);

  var visibleSimilarTasks = similarTasks.filter(function (item) {
    return !tasks.some(function (directItem) {
      return String(directItem.id) === String(item.id);
    });
  });

  const tabLabels = {
    tasks: t("components.globalSearchModal.tabs.tasks", "Задачи"),
    contacts: t("components.globalSearchModal.tabs.contacts", "Люди и группы"),
    messages: t("components.globalSearchModal.tabs.messages", "Сообщения"),
  };

  // Переключение вкладки очищает прошлую выдачу сразу: до ответа сервера
  // старые результаты нарисовались бы под чужим типом строки. Фокус после
  // клика по таблетке возвращаем в поле ввода — иначе следующий символ
  // проваливается в page (кнопка вкладки уже не фокусируема на ввод).
  function switchTab(nextTab) {
    if (nextTab !== tab) {
      setTab(nextTab);
      setTasks([]);
      setSimilarTasks([]);
      setContacts([]);
      setMessages([]);
    }
    if (inputRef.current) inputRef.current.focus();
  }

  useEffect(
    function () {
      if (debRef.current) clearTimeout(debRef.current);
      if (cancelRef.current) cancelRef.current.cancel();
      var searchRun = searchRunRef.current + 1;
      searchRunRef.current = searchRun;

      if (query.trim().length < MIN_QUERY_LENGTH) {
        setTasks([]);
        setSimilarTasks([]);
          setContacts([]);
        setMessages([]);
        setIsSearching(false);
        return;
      }

      setIsSearching(true);
      var cancelSource = axios.CancelToken.source();
      cancelRef.current = cancelSource;

      debRef.current = setTimeout(function () {
        var requests = [];

        if (tab === "tasks") {
          requests.push(
            searchEntities("tasks", query, { limit: 20, projectId: projectId, cancelToken: cancelSource.token })
              .then(function (r) {
                if (searchRunRef.current !== searchRun) return;
                setTasks(r.items);
              })
              .catch(function () {}),
          );
          // Это независимая семантическая выдача, а не продолжение прямого
          // поиска. Запрашиваем её для любого валидного запроса, чтобы клиент
          // всегда мог отрисовать отдельный блок «Похожие задачи».
          requests.push(
            searchEntities("similar_tasks", query, { limit: 5, projectId: projectId, cancelToken: cancelSource.token })
              .then(function (r) {
                if (searchRunRef.current !== searchRun) return;
                setSimilarTasks(r.items);
              })
              .catch(function () {}),
          );
        } else if (tab === "contacts") {
          requests.push(
            searchEntities("contacts", query, { limit: 20, cancelToken: cancelSource.token })
              .then(function (r) {
                if (searchRunRef.current !== searchRun) return;
                setContacts(r.items);
              })
              .catch(function () {}),
          );
        } else {
          requests.push(
            searchMessages(query, { limit: 20, projectId: projectId, cancelToken: cancelSource.token })
              .then(function (r) {
                if (searchRunRef.current !== searchRun) return;
                setMessages(r.items);
              })
              .catch(function () {}),
          );
        }

        Promise.all(requests).then(function () {
          if (searchRunRef.current === searchRun) setIsSearching(false);
        });
      }, SEARCH_DEBOUNCE_MS);

      return function () {
        if (debRef.current) clearTimeout(debRef.current);
      };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [query, tab, projectId],
  );

  const handleClose = useCallback(
    function () {
      if (closeTimerRef.current) return;
      setMounted(false);
      closeTimerRef.current = setTimeout(onClose, 180);
    },
    [onClose],
  );

  useEffect(
    function () {
      const previousFocus = document.activeElement;
      const previousOverflow = document.documentElement.style.overflow;
      const previousOverscroll = document.body.style.overscrollBehavior;
      const backgroundElements = Array.from(document.body.children)
        .filter(function (element) { return element !== overlayRef.current; })
        .map(function (element) { return { element: element, inert: element.inert }; });
      backgroundElements.forEach(function (item) { item.element.inert = true; });
      document.documentElement.style.overflow = "hidden";
      document.body.style.overscrollBehavior = "contain";

      const frame = requestAnimationFrame(function () {
        setMounted(true);
        if (inputRef.current) inputRef.current.focus({ preventScroll: true });
      });

      function onKeyDown(event) {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          handleClose();
        } else if (event.key === "Tab" && dialogRef.current) {
          const controls = Array.from(dialogRef.current.querySelectorAll("input, button:not(:disabled)"));
          const first = controls[0];
          const last = controls[controls.length - 1];
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
          }
        }
      }
      document.addEventListener("keydown", onKeyDown, true);
      return function () {
        cancelAnimationFrame(frame);
        clearTimeout(closeTimerRef.current);
        document.removeEventListener("keydown", onKeyDown, true);
        document.documentElement.style.overflow = previousOverflow;
        document.body.style.overscrollBehavior = previousOverscroll;
        backgroundElements.forEach(function (item) { item.element.inert = item.inert; });
        if (restoreFocusRef.current && previousFocus && previousFocus.isConnected) {
          previousFocus.focus({ preventScroll: true });
        }
      };
    },
    [handleClose],
  );

  function clearQuery() {
    setQuery("");
    if (inputRef.current) inputRef.current.focus();
  }

  function handleOpen(item) {
    if (opening) return;
    setOpening(true);
    Promise.resolve(onOpenResult(item, tab))
      .catch(function () {})
      .finally(function () { setOpening(false); });
  }

  function renderRow(item, avatar, title, subtitle, snippet, onClick, badge) {
    return (
      <li key={String(item.kind || tab) + "-" + String(item.id || item.chatId || item.taskId || item.messageId)}>
        <button
          type="button"
          disabled={opening}
          onClick={onClick}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left cursor-pointer transition-colors hover:bg-slate-100 focus-visible:bg-indigo-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-400 disabled:cursor-not-allowed disabled:opacity-60 dark:hover:bg-gray-800 dark:focus-visible:bg-gray-800"
        >
          {avatar}
          <span className="min-w-0 flex-1">
            <span className="block truncate text-base text-slate-800 dark:text-slate-100">{title}</span>
            {subtitle || badge ? (
              <span className="mt-0.5 flex min-w-0 items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                {subtitle ? <span className="min-w-0 truncate">{subtitle}</span> : null}
                {badge}
              </span>
            ) : null}
            {snippet ? (
              <span className="mt-0.5 block break-words text-sm text-slate-400 dark:text-slate-500 line-clamp-2">{snippet}</span>
            ) : null}
          </span>
        </button>
      </li>
    );
  }

  function renderSection(title, children, className) {
    if (!children || children.length === 0) return null;
    return (
      <section key={title} className={className}>
        <h2 className="px-3 py-2 text-xs font-medium text-slate-500 dark:text-slate-400">{title}</h2>
        <ul className="space-y-0.5">{children}</ul>
      </section>
    );
  }

  function renderTaskRow(item) {
    var columnName = item.columnName || item.column || "";
    return renderRow(
      item,
      <Avatar image={item.projectPic} name={item.projectName || item.taskName} />,
      item.taskName,
      [item.projectName, columnName, item.label].filter(Boolean).join(" · "),
      item.snippet,
      function () { handleOpen(item); },
    );
  }

  function renderContactRow(item) {
    var isGroup = item.kind === "group";
    return renderRow(
      item,
      <Avatar image={isGroup ? item.chatPic : item.userPic} name={isGroup ? item.title : item.fullName} />,
      isGroup ? item.title : item.fullName,
      isGroup
        ? t("components.globalSearchModal.resultTypes.group", "Группа")
        : t("components.globalSearchModal.resultTypes.direct", "Личный чат"),
      "",
      function () { handleOpen(item); },
    );
  }

  function renderMessageRow(item) {
    var when = formatCompactDateTime(item.createdAt);
    var subtitleParts = [item.chatTitle, item.authorName].filter(Boolean);
    var subtitle = subtitleParts.join(" · ") + (when ? " · " + when : "");
    return renderRow(
      item,
      <Avatar image={item.chatPic || item.authorPic} name={item.chatTitle || item.authorName} />,
      item.text || t("components.globalSearchModal.results.emptyMessage", "Сообщение"),
      subtitle,
      "",
      function () { handleOpen(item); },
    );
  }

  var hasResults =
    (tab === "tasks" && (tasks.length > 0 || visibleSimilarTasks.length > 0)) ||
    (tab === "contacts" && contacts.length > 0) ||
    (tab === "messages" && messages.length > 0);
  var noResults = query.trim().length >= MIN_QUERY_LENGTH && !isSearching && !hasResults;

  function renderResults() {
    if (tab === "tasks") {
      return (
        <>
          {renderSection(
            t("components.globalSearchModal.sections.directMatches", "Прямые совпадения"),
            tasks.map(renderTaskRow),
            "branzy-search-results-section",
          )}
          {renderSection(
            t("components.globalSearchModal.sections.similarTasks", "Похожие задачи"),
            visibleSimilarTasks.map(renderTaskRow),
            "branzy-search-results-section branzy-search-results-section--similar",
          )}
        </>
      );
    }
    if (tab === "contacts") {
      var chatContacts = contacts.filter(function (item) { return item.hasChat; });
      var otherContacts = contacts.filter(function (item) { return !item.hasChat; });
      return (
        <>
          {renderSection(t("components.globalSearchModal.sections.hasChat", "Есть чат"), chatContacts.map(renderContactRow))}
          {renderSection(t("components.globalSearchModal.sections.otherContacts", "Остальные"), otherContacts.map(renderContactRow))}
        </>
      );
    }
    return renderSection(tabLabels.messages, messages.map(renderMessageRow));
  }

  return createPortal(
    <div
      ref={overlayRef}
      className={"branzy-search-overlay" + (mounted ? " is-visible" : "")}
    >
      <div className="branzy-search-backdrop" onClick={handleClose} aria-hidden="true" />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={t("components.globalSearchModal.header.title", "Поиск")}
        className="branzy-search-panel border border-gray-200 bg-white text-gray-900 dark:border-gray-700 dark:bg-gray-900 dark:text-slate-100"
      >
        <div className="flex min-h-[64px] shrink-0 items-center gap-3 px-4 pt-4 sm:gap-4 sm:px-5">
          <MagnifyingGlassIcon className="h-6 w-6 shrink-0 text-slate-400 dark:text-slate-500" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={function (event) { setQuery(event.target.value); }}
            placeholder={t("components.globalSearchModal.fields.placeholder", "Быстрый поиск")}
            aria-label={t("components.globalSearchModal.fields.placeholder", "Быстрый поиск")}
            autoComplete="off"
            className="min-w-0 flex-1 border-0 bg-transparent py-1 text-xl text-gray-900 placeholder:text-slate-400 focus:outline-none focus:ring-0 sm:text-[28px] dark:text-slate-100 dark:placeholder:text-slate-500"
          />
          {query.length > 0 ? (
            <button
              type="button"
              onClick={clearQuery}
              aria-label={t("components.globalSearchModal.actions.clear", "Очистить")}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 cursor-pointer dark:hover:bg-gray-800 dark:hover:text-slate-200"
            >
              <XMarkIcon className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
          <button
            type="button"
            onClick={handleClose}
            aria-label={t("components.globalSearchModal.actions.close", "Закрыть")}
            className="shrink-0 rounded-md border border-gray-200 px-1.5 py-1 text-xs text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 cursor-pointer dark:border-gray-700 dark:text-slate-400 dark:hover:bg-gray-800"
          >
            esc
          </button>
        </div>

        <div className="flex shrink-0 justify-center gap-1 overflow-x-auto px-4 pb-3 pt-3 sm:px-5" role="tablist">
          {resolvedTabs.map(function (value) {
            var active = tab === value;
            return (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={function () { switchTab(value); }}
                className={
                  "shrink-0 rounded-full px-3 py-1.5 text-sm font-medium transition-colors cursor-pointer " +
                  (active
                    ? "bg-indigo-600 text-white"
                    : "text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-gray-800")
                }
              >
                {tabLabels[value]}
              </button>
            );
          })}
        </div>

        {/* Пока в поле нет запроса — окно остаётся компактным: ни блока
            результатов, ни подсказки внизу, как в Spotlight. */}
        {hasResults ? (
          <div id="global-search-results" aria-live="polite" className="min-h-0 flex-1 overflow-y-auto overscroll-contain border-t border-gray-100 p-2 space-y-2 dark:border-gray-800">
            {renderResults()}
          </div>
        ) : noResults ? (
          <div aria-live="polite" className="border-t border-gray-100 px-5 py-6 text-center text-sm text-slate-500 dark:border-gray-800 dark:text-slate-400">
            {t("components.globalSearchModal.states.noResults", "Ничего не найдено")}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
