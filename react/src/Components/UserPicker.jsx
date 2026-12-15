import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import axios from "axios";
import { Link } from "react-router-dom";
import { CheckIcon, EnvelopeIcon, MagnifyingGlassIcon, UserGroupIcon, XMarkIcon } from "@heroicons/react/24/outline";
import Avatar, { getInitials } from "./Avatar";
import BasicContext from "../Context/BasicContext";
import { searchEntities } from "../http/searchService";
import rest from "../http/axios";

/**
 * Выбор пользователей для чатов и групп.
 *
 * Два режима в одном компоненте:
 *   contacts — недавние собеседники или, в режиме companyOnly, коллеги;
 *   search   — поиск по доступным людям.
 * Крестик в поле возвращает в contacts.
 *
 * Выбор живёт поверх режимов: храним сами объекты пользователей, а не id,
 * иначе выбранный в поиске человек пропал бы из выдачи при следующем запросе
 * и его не из чего было бы отрисовать.
 *
 * При allowEmails то же поле принимает адрес человека без аккаунта Branzy:
 * похожий на e-mail ввод превращает крестик справа в галочку. Нужно во
 * встречах, где можно позвать постороннего; в группах адреса не принимаются.
 */

function isEmailLike(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

const SEARCH_MIN_LENGTH = 2;
const SEARCH_DEBOUNCE_MS = 250;

export default function UserPicker({
  mode = "multi",
  excludeIds,
  alreadyAddedMessage = "",
  selectedUsers,
  onToggle,
  onSelect,
  busyUserId = 0,
  completedUserIds = [],
  actionLabel = "",
  autoFocusSearch = false,
  listClassName = "",
  allowEmails = false,
  selectedEmails,
  onToggleEmail,
  // "add" — вид как в «Добавить в задачу»: такой же поиск, без подзаголовка,
  // excludeIds в списке не показываются, справа actionLabel, у выбранных
  // зелёная галочка. По умолчанию — кружок.
  selectionStyle = "circle",
  keepSelectedVisible = false,
}) {
  const { t } = useTranslation();
  const companyOnly = true;
  const basicContext = useContext(BasicContext) || {};
  const showSnackbar = typeof basicContext.showSnackbar === "function" ? basicContext.showSnackbar : function () {};

  const [isSearchMode, setIsSearchMode] = useState(false);
  const [query, setQuery] = useState("");

  const [contacts, setContacts] = useState([]);
  const [contactsState, setContactsState] = useState("idle");
  const [contactsHasMore, setContactsHasMore] = useState(false);
  const [company, setCompany] = useState(null);
  const [companyMembers, setCompanyMembers] = useState([]);
  const [companyMemberCount, setCompanyMemberCount] = useState(0);

  const [results, setResults] = useState([]);
  const [searchState, setSearchState] = useState("idle");
  const [searchHasMore, setSearchHasMore] = useState(false);

  const [loadingMore, setLoadingMore] = useState(false);

  const inputRef = useRef(null);
  const pageRef = useRef(1);
  const requestRef = useRef(0);
  const loadingMoreRef = useRef(false);
  const cancelRef = useRef(null);

  const excluded = useMemo(
    function () {
      const out = new Set();
      (Array.isArray(excludeIds) ? excludeIds : []).forEach(function (id) {
        const numeric = Number(id || 0);
        if (numeric) out.add(numeric);
      });
      return out;
    },
    [excludeIds],
  );

  const selectedList = useMemo(
    function () {
      return selectedUsers instanceof Map ? Array.from(selectedUsers.values()) : [];
    },
    [selectedUsers],
  );

  const completed = useMemo(
    function () {
      return new Set(
        (Array.isArray(completedUserIds) ? completedUserIds : []).map(function (id) {
          return Number(id || 0);
        }),
      );
    },
    [completedUserIds],
  );

  const emailList = useMemo(
    function () {
      return Array.isArray(selectedEmails) ? selectedEmails : [];
    },
    [selectedEmails],
  );

  // Адрес считаем готовым к добавлению, пока его нет среди уже выбранных.
  const pendingEmail = useMemo(
    function () {
      if (!allowEmails) return "";
      const normalized = query.trim().toLowerCase();
      if (!isEmailLike(normalized) || emailList.indexOf(normalized) !== -1) return "";
      return normalized;
    },
    [allowEmails, query, emailList],
  );

  function commitEmail() {
    if (!pendingEmail) return;
    if (typeof onToggleEmail === "function") onToggleEmail(pendingEmail);
    setQuery("");
  }

  function isSelected(userId) {
    return selectedUsers instanceof Map && selectedUsers.has(Number(userId));
  }

  // Контакты грузятся один раз на открытие пикера: список маленький и не
  // меняется, пока окно открыто.
  useEffect(function () {
    let cancelled = false;
    const source = axios.CancelToken.source();
    setContactsState("loading");
    const request = rest.get("/companies/mine", { cancelToken: source.token }).then(function (response) {
          const currentCompany = response.data.company;
          if (!currentCompany) return { items: [], hasMore: false, members: [], memberCount: 0, company: null };
          return rest.get("/companies/mine/members", { cancelToken: source.token }).then(function (membersResponse) {
            const members = membersResponse.data.members || [];
            return { items: [], hasMore: false, company: currentCompany, memberCount: members.length, members: members
              .filter(function (user) { return Number(user.id) !== Number(currentCompany.currentUserId); })
              .map(function (user) { return { ...user, fullName: [user.firstName, user.secondName].filter(Boolean).join(" ") }; }) };
          });
        });
    request
      .then(function (result) {
        if (cancelled) return;
        if (companyOnly) { setCompany(result.company); setCompanyMembers(result.members); setCompanyMemberCount(result.memberCount); }
        setContacts(result.items);
        setContactsHasMore(result.hasMore);
        setContactsState("success");
      })
      .catch(function (error) {
        if (cancelled || axios.isCancel(error)) return;
        setContacts([]);
        setContactsHasMore(false);
        setContactsState("error");
      });
    return function () {
      cancelled = true;
      source.cancel();
    };
  }, [companyOnly]);

  useEffect(
    function () {
      if (!isSearchMode || companyOnly) return undefined;

      if (cancelRef.current) {
        cancelRef.current.cancel();
        cancelRef.current = null;
      }
      const requestId = requestRef.current + 1;
      requestRef.current = requestId;
      pageRef.current = 1;
      loadingMoreRef.current = false;
      setLoadingMore(false);

      const normalized = query.trim();
      if (normalized.length < SEARCH_MIN_LENGTH) {
        setResults([]);
        setSearchHasMore(false);
        setSearchState("idle");
        return undefined;
      }

      let cancelled = false;
      setSearchState("loading");
      const source = axios.CancelToken.source();
      cancelRef.current = source;

      const timer = window.setTimeout(function () {
        searchEntities("people", normalized, { page: 1, cancelToken: source.token })
          .then(function (result) {
            if (cancelled || requestRef.current !== requestId) return;
            setResults(result.items);
            setSearchHasMore(result.hasMore);
            setSearchState("success");
          })
          .catch(function (error) {
            if (cancelled || axios.isCancel(error)) return;
            setResults([]);
            setSearchHasMore(false);
            setSearchState("error");
          });
      }, SEARCH_DEBOUNCE_MS);

      return function () {
        cancelled = true;
        window.clearTimeout(timer);
        source.cancel();
        if (cancelRef.current === source) cancelRef.current = null;
      };
    },
    [isSearchMode, query, companyOnly],
  );

  const openSearch = useCallback(function () {
    setIsSearchMode(true);
  }, []);

  const closeSearch = useCallback(function () {
    setIsSearchMode(false);
    setQuery("");
    setResults([]);
    setSearchHasMore(false);
    setSearchState("idle");
    if (inputRef.current) inputRef.current.blur();
  }, []);

  function loadMore() {
    // Company results are capped; use search to find other members.
  }

  function handleScroll(event) {
    const node = event.currentTarget;
    if (!node) return;
    if (node.scrollTop + node.clientHeight >= node.scrollHeight - 80) loadMore();
  }

  function handleRowClick(user) {
    if (completed.has(Number(user && user.id))) return;
    if (excluded.has(Number(user && user.id))) {
      showSnackbar(
        alreadyAddedMessage || t("components.userPicker.actions.alreadyAdded", "Already added"),
        "info",
      );
      return;
    }
    if (mode === "single") {
      if (typeof onSelect === "function") onSelect(user);
      return;
    }
    if (typeof onToggle === "function") onToggle(user);
  }

  const visibleItems = useMemo(
    function () {
      const needle = query.trim().toLocaleLowerCase();
      let source;
      if (companyOnly) {
        source = companyMembers.filter(function (user) {
          if (!needle) return true;
          const fields = [user.firstName, user.secondName, user.fullName, user.email].map(function (value) { return String(value || "").toLocaleLowerCase(); });
          return needle.split(/\s+/).every(function (part) { return fields.some(function (field) { return field.includes(part); }); });
        });
      } else {
        source = isSearchMode ? results : contacts;
      }
      source = source.filter(function (user) {
        const userId = Number((user && user.id) || 0);
        return userId > 0 && !((companyOnly || selectionStyle === "add") && excluded.has(userId));
      });
      if (companyOnly) source = source.slice(0, 30);
      if (keepSelectedVisible && mode === "multi") {
        const seen = new Set();
        source = selectedList.concat(source).filter(function (user) {
          const id = Number(user && user.id);
          if (!id || seen.has(id)) return false;
          seen.add(id);
          return true;
        });
      }
      return source.filter(function (user) {
        const id = Number(user && user.id);
        return id > 0 && !((companyOnly || selectionStyle === "add") && excluded.has(id));
      });
    },
    [isSearchMode, results, contacts, companyMembers, selectionStyle, excluded, companyOnly, query, keepSelectedVisible, mode, selectedList],
  );

  const listState = companyOnly ? contactsState : isSearchMode ? searchState : contactsState;
  const isQueryTooShort =
    isSearchMode && query.trim().length > 0 && query.trim().length < SEARCH_MIN_LENGTH;
  const showCompanyEmpty = companyOnly && listState === "success" && visibleItems.length === 0 && !query.trim() && (!company || companyMembers.length === 0);

  function renderEmptyText() {
    if (companyOnly) {
      if (query.trim()) return t("people.picker.noResults", "No one found. Check the first or last name.");
      if (!company || companyMembers.length === 0) return <div className="mx-auto flex max-w-sm flex-col items-center text-center">
        <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-300" aria-hidden="true"><UserGroupIcon className="h-6 w-6" /></span>
        <p className="text-base font-semibold text-slate-900 dark:text-slate-100">{!company ? t("people.picker.noCompanyTitle", "Add people to work together") : t("people.picker.noColleaguesTitle", "There are no colleagues in your company yet")}</p>
        <p className="mt-2 leading-relaxed text-slate-500 dark:text-slate-400">{!company ? t("people.picker.noCompany", "Create a company and invite colleagues, or accept an invitation to an existing company. Then you can add people to projects and chats.") : company.isAdmin ? t("people.picker.emptyAdmin", "Invite colleagues or create their accounts in People. Then you can add them to projects and chats.") : t("people.picker.emptyMember", "Ask a company administrator to add colleagues in People.")}</p>
        <Link className="mt-5 inline-flex items-center justify-center rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 dark:bg-indigo-500 dark:hover:bg-indigo-600 dark:focus-visible:ring-offset-slate-900" to="/web_app/people">{t("people.picker.openPeople", "Open People")}</Link>
      </div>;
      return t("people.picker.allAdded", "All colleagues have already been added.");
    }
    // Контакты есть, но все уже добавлены — подсказка про переписку была бы неправдой.
    if (!isSearchMode && selectionStyle === "add" && contacts.length) {
      return t("components.userPicker.search.empty", "No one found");
    }
    if (isSearchMode) {
      if (!query.trim()) {
        return allowEmails
          ? t("components.userPicker.search.hintWithEmail", "Start typing a name or email")
          : t("components.userPicker.search.hint", "Start typing a first or last name");
      }
      if (isQueryTooShort) {
        return t("components.userPicker.search.tooShort", "Enter at least two characters");
      }
      if (pendingEmail) {
        return t("components.userPicker.search.emailHint", "Click the checkmark to invite by email");
      }
      return t("components.userPicker.search.empty", "No one found");
    }
    return t(
      "components.userPicker.contacts.empty",
      "People you message directly will appear here. Find someone using search.",
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {mode === "multi" && !keepSelectedVisible && (selectedList.length > 0 || emailList.length > 0) ? (
        <div className="flex shrink-0 gap-3 overflow-x-auto pb-1">
          {selectedList.map(function (user) {
            const name = String(user.fullName || user.firstName || "").trim();
            return (
              <button
                key={user.id}
                type="button"
                onClick={function () {
                  handleRowClick(user);
                }}
                className="group flex w-16 shrink-0 flex-col items-center gap-1"
                title={t("components.userPicker.actions.deselect", "Remove")}
              >
                <span className="relative">
                  <Avatar
                    src={user.userPic || ""}
                    alt={name}
                    fallback={getInitials(name, "?")}
                    size={48}
                  />
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full border border-white bg-slate-700 text-white dark:border-slate-900">
                    <XMarkIcon className="h-2.5 w-2.5" />
                  </span>
                </span>
                <span className="w-full truncate text-center text-xs text-slate-600 dark:text-slate-400">
                  {name}
                </span>
              </button>
            );
          })}

          {/* Внешний участник: аккаунта нет, поэтому вместо аватара —
              заглушка с конвертом, а подписью идёт сам адрес. */}
          {emailList.map(function (email) {
            return (
              <button
                key={email}
                type="button"
                onClick={function () {
                  if (typeof onToggleEmail === "function") onToggleEmail(email);
                }}
                className="group flex w-16 shrink-0 flex-col items-center gap-1"
                title={t("components.userPicker.actions.deselect", "Remove")}
              >
                <span className="relative">
                  <span className="flex h-12 w-12 items-center justify-center rounded-full border border-dashed border-slate-300 bg-slate-50 text-slate-400 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-500">
                    <EnvelopeIcon className="h-5 w-5" />
                  </span>
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full border border-white bg-slate-700 text-white dark:border-slate-900">
                    <XMarkIcon className="h-2.5 w-2.5" />
                  </span>
                </span>
                <span className="w-full truncate text-center text-xs text-slate-600 dark:text-slate-400">
                  {email}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}

      <div className="relative shrink-0">
        <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onFocus={openSearch}
          onChange={function (event) {
            setQuery(event.target.value);
          }}
          onKeyDown={function (event) {
            if (event.key === "Enter" && pendingEmail) {
              event.preventDefault();
              commitEmail();
            }
          }}
          placeholder={
            // Где можно пригласить по адресу, плейсхолдер об этом и говорит;
            // в группах адреса не принимаются, и обещать их нельзя.
            companyOnly
              ? t("people.picker.placeholder", "Search by first or last name")
              : allowEmails
              ? t("components.userPicker.search.placeholderWithEmail", "Search by name or email")
              : t("components.userPicker.search.placeholder", "Search users")
          }
          className={
            selectionStyle === "add"
              ? "w-full rounded-xl border border-gray-300 bg-slate-50 px-10 py-2 text-sm text-gray-900 placeholder-slate-400 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500 dark:border-gray-600 dark:bg-gray-900 dark:text-slate-300"
              : "w-full rounded-2xl border border-gray-300 bg-white px-4 py-2 pl-9 pr-9 text-sm text-gray-800 outline-none transition-colors duration-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-slate-300 dark:focus:border-indigo-400 dark:focus:ring-indigo-400"
          }
          autoFocus={autoFocusSearch}
        />
        {pendingEmail ? (
          <button
            type="button"
            onClick={commitEmail}
            className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-indigo-600 text-white transition hover:bg-indigo-700"
            aria-label={t("components.userPicker.actions.addEmail", "Invite by email")}
            title={t("components.userPicker.actions.addEmail", "Invite by email")}
          >
            <CheckIcon className="h-4 w-4" />
          </button>
        ) : isSearchMode ? (
          <button
            type="button"
            onClick={closeSearch}
            className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-700 dark:hover:text-slate-200"
            aria-label={t("components.userPicker.actions.closeSearch", "Close search")}
          >
            <XMarkIcon className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      {companyOnly ? <div className="shrink-0 space-y-2 text-xs font-semibold uppercase tracking-[0.14em] text-gray-500 dark:text-gray-400">
        <p>{t("people.picker.title", "Company people")}{contactsState === "success" ? " (" + companyMemberCount + ")" : null}</p>
      </div> : !isSearchMode && selectionStyle !== "add" ? (
        <p className="shrink-0 text-xs font-semibold uppercase tracking-[0.14em] text-gray-500 dark:text-gray-400">
          {t("components.userPicker.header.contacts", "My contacts")}
        </p>
      ) : null}

      <div
        className={"min-h-0 flex-1 space-y-2 overflow-y-auto pr-1 " + listClassName}
        onScroll={handleScroll}
      >
        {keepSelectedVisible && mode === "multi" ? emailList.map(function (email) {
          return <button
            key={email}
            type="button"
            role="checkbox"
            aria-checked="true"
            onClick={function () { if (typeof onToggleEmail === "function") onToggleEmail(email); }}
            className="flex w-full min-w-0 items-center gap-3 rounded-2xl border border-emerald-300 bg-emerald-50 px-3 py-3 text-left dark:border-emerald-500/60 dark:bg-emerald-950/30"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-dashed border-slate-300 text-slate-400 dark:border-slate-600"><EnvelopeIcon className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-900 dark:text-slate-100">{email}</span>
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white"><CheckIcon className="h-4 w-4" /></span>
          </button>;
        }) : null}
        {listState === "loading" && visibleItems.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {t("components.userPicker.states.loading", "Loading...")}
          </p>
        ) : listState === "error" && visibleItems.length === 0 ? (
          <p className="text-sm text-amber-600 dark:text-amber-300">
            {t("components.userPicker.states.loadError", "Could not load the list")}
          </p>
        ) : visibleItems.length === 0 ? (
          <div className={showCompanyEmpty ? "flex min-h-full items-center justify-center px-4 py-6 text-sm" : "text-sm text-slate-500 dark:text-slate-400"}>{renderEmptyText()}</div>
        ) : (
          visibleItems.map(function (user) {
            const userId = Number(user.id);
            const name = String(user.fullName || user.firstName || "").trim();
            const selected = isSelected(userId);
            const isCompleted = completed.has(userId);
            const isAlreadyAdded = excluded.has(userId);
            return (
              <button
                key={userId}
                type="button"
                role={mode === "multi" ? "checkbox" : undefined}
                aria-checked={mode === "multi" ? selected : undefined}
                disabled={busyUserId === userId || isCompleted}
                onClick={function () {
                  handleRowClick(user);
                }}
                className={
                  "flex w-full min-w-0 items-center gap-3 rounded-2xl border px-3 py-3 text-left transition disabled:cursor-not-allowed disabled:opacity-60 " +
                  (isAlreadyAdded
                    ? "opacity-50 border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900 "
                    : "") +
                  (isCompleted
                    ? "border-emerald-300 bg-emerald-50 dark:border-emerald-500/60 dark:bg-emerald-950/30"
                    : selected && (selectionStyle === "add" || keepSelectedVisible)
                    ? "border-emerald-300 bg-emerald-50 dark:border-emerald-500/60 dark:bg-emerald-950/30"
                    : selected
                    ? "border-indigo-300 bg-indigo-50 dark:border-indigo-500/60 dark:bg-indigo-950/30"
                    : isAlreadyAdded
                    ? ""
                    : "border-slate-200 bg-white hover:border-indigo-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-indigo-500 dark:hover:bg-slate-800")
                }
              >
                <Avatar
                  src={user.userPic || ""}
                  alt={name}
                  fallback={getInitials(name, "?")}
                  size={40}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                    {name}
                  </span>
                  {user.email ? (
                    <span className="mt-0.5 flex min-w-0 items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="min-w-0 truncate">{user.email}</span>
                    </span>
                  ) : null}
                </span>
                {isAlreadyAdded ? null : isCompleted || (selected && (selectionStyle === "add" || keepSelectedVisible)) ? (
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
                    <CheckIcon className="h-4 w-4" />
                  </span>
                ) : mode === "multi" && selectionStyle !== "add" ? (
                  <span
                    className={
                      "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition " +
                      (selected
                        ? "border-indigo-500 bg-indigo-500 text-white"
                        : "border-slate-300 bg-white text-transparent dark:border-slate-600 dark:bg-slate-900")
                    }
                  >
                    <CheckIcon className="h-4 w-4" />
                  </span>
                ) : (
                  <span
                    className={
                      selectionStyle === "add"
                        ? "shrink-0 px-2 text-sm font-semibold text-indigo-600 dark:text-indigo-300"
                        : "shrink-0 text-xs font-medium text-sky-600 dark:text-sky-400"
                    }
                  >
                    {busyUserId === userId
                      ? t("components.userPicker.states.loading", "Loading...")
                      : actionLabel}
                  </span>
                )}
              </button>
            );
          })
        )}

        {loadingMore ? (
          <p className="py-2 text-center text-xs text-slate-400">
            {t("components.userPicker.states.loading", "Loading...")}
          </p>
        ) : null}
      </div>
    </div>
  );
}
