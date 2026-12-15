import React, { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { MagnifyingGlassIcon, XMarkIcon } from "@heroicons/react/24/outline";
import axios from "axios";
import { searchChatMessages } from "../http/searchService";
import { formatCompactDateTime } from "../Components/CompactDateTime.jsx";
import Avatar, { getInitials } from "../Components/Avatar";
import ChatSettingsPanelShell from "./settings/ChatSettingsPanelShell.jsx";

const MIN_QUERY_LENGTH = 2;
const SEARCH_DEBOUNCE_MS = 300;
const RESULT_LIMIT = 20;

/**
 * Поиск по переписке одного чата — открывается тем же окном, что и настройки
 * чата (ChatSettingsPanelShell), кнопкой-лупой в шапке ChatView. Логика
 * ровно как у задач: сначала прямое текстовое совпадение, потом (только для
 * запроса из нескольких слов) — поиск по смыслу, с исключением дублей.
 */
export default function ChatMessageSearchPanel({ chatId, onClose, onSelectMessage }) {
  const { t } = useTranslation();
  const inputRef = useRef(null);
  const debRef = useRef(null);
  const cancelRef = useRef(null);
  const searchRunRef = useRef(0);

  const [query, setQuery] = useState("");
  const [direct, setDirect] = useState([]);
  const [similar, setSimilar] = useState([]);
  const [isSearching, setIsSearching] = useState(false);

  useEffect(function () {
    if (inputRef.current) inputRef.current.focus();
  }, []);

  useEffect(
    function () {
      if (debRef.current) clearTimeout(debRef.current);
      if (cancelRef.current) cancelRef.current.cancel();
      var searchRun = searchRunRef.current + 1;
      searchRunRef.current = searchRun;

      var normalized = query.trim();
      if (normalized.length < MIN_QUERY_LENGTH) {
        setDirect([]);
        setSimilar([]);
        setIsSearching(false);
        return;
      }

      setIsSearching(true);
      var cancelSource = axios.CancelToken.source();
      cancelRef.current = cancelSource;

      debRef.current = setTimeout(function () {
        var isMultiWord = normalized.split(/\s+/).length > 1;
        Promise.all([
          searchChatMessages(chatId, normalized, "lexical", { limit: RESULT_LIMIT, cancelToken: cancelSource.token }),
          isMultiWord
            ? searchChatMessages(chatId, normalized, "semantic", { limit: RESULT_LIMIT, cancelToken: cancelSource.token })
            : Promise.resolve({ items: [] }),
        ])
          .then(function (results) {
            if (searchRunRef.current !== searchRun) return;
            var directItems = results[0].items;
            var semanticItems = results[1].items;
            var directIds = new Set(directItems.map(function (item) { return item.messageId; }));
            setDirect(directItems);
            setSimilar(semanticItems.filter(function (item) { return !directIds.has(item.messageId); }));
          })
          .catch(function () {
            if (searchRunRef.current !== searchRun) return;
            setDirect([]);
            setSimilar([]);
          })
          .finally(function () {
            if (searchRunRef.current === searchRun) setIsSearching(false);
          });
      }, SEARCH_DEBOUNCE_MS);

      return function () {
        if (debRef.current) clearTimeout(debRef.current);
      };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [query, chatId],
  );

  function clearQuery() {
    setQuery("");
    if (inputRef.current) inputRef.current.focus();
  }

  function renderRow(item) {
    var title = item.text || t("messages.chatMessageSearch.emptyMessage", { defaultValue: "Сообщение" });
    var when = formatCompactDateTime(item.createdAt);
    var subtitle = [item.authorName, when].filter(Boolean).join(" · ");
    return (
      <li key={item.messageId}>
        <button
          type="button"
          onClick={function () { onSelectMessage(item.messageId); }}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left cursor-pointer transition-colors hover:bg-slate-100 focus-visible:bg-indigo-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-400 dark:hover:bg-gray-800 dark:focus-visible:bg-gray-800"
        >
          <Avatar src={item.authorPic} alt={item.authorName} fallback={getInitials(item.authorName, "?")} size={40} />
          <span className="min-w-0 flex-1">
            <span className="block break-words text-base text-slate-800 dark:text-slate-100 line-clamp-2">{title}</span>
            <span className="mt-0.5 block truncate text-sm text-slate-500 dark:text-slate-400">{subtitle}</span>
          </span>
        </button>
      </li>
    );
  }

  function renderSection(title, items) {
    if (!items || items.length === 0) return null;
    return (
      <section key={title}>
        <h3 className="px-3 py-2 text-xs font-medium text-slate-500 dark:text-slate-400">{title}</h3>
        <ul className="space-y-0.5">{items.map(renderRow)}</ul>
      </section>
    );
  }

  var hasResults = direct.length > 0 || similar.length > 0;
  var noResults = query.trim().length >= MIN_QUERY_LENGTH && !isSearching && !hasResults;

  return (
    <ChatSettingsPanelShell
      onBack={onClose}
      title={t("messages.chatMessageSearch.title", { defaultValue: "Поиск по переписке" })}
      contentClassName="px-0 py-0"
    >
      <div className="flex h-full min-h-0 flex-col">
        <div className="flex shrink-0 items-center gap-3 px-4 py-3 sm:px-5">
          <MagnifyingGlassIcon className="h-5 w-5 shrink-0 text-slate-400 dark:text-slate-500" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={function (event) { setQuery(event.target.value); }}
            placeholder={t("messages.chatMessageSearch.placeholder", { defaultValue: "Введите запрос..." })}
            aria-label={t("messages.chatMessageSearch.placeholder", { defaultValue: "Введите запрос..." })}
            autoComplete="off"
            className="min-w-0 flex-1 border-0 bg-transparent py-1 text-base text-gray-900 placeholder:text-slate-400 focus:outline-none focus:ring-0 dark:text-slate-100 dark:placeholder:text-slate-500"
          />
          {query.length > 0 ? (
            <button
              type="button"
              onClick={clearQuery}
              aria-label={t("messages.chatMessageSearch.clear", { defaultValue: "Очистить" })}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 cursor-pointer dark:hover:bg-gray-800 dark:hover:text-slate-200"
            >
              <XMarkIcon className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        {hasResults ? (
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain border-t border-gray-100 p-2 space-y-2 dark:border-gray-800">
            {renderSection(t("messages.chatMessageSearch.sections.direct", { defaultValue: "Прямые совпадения" }), direct)}
            {renderSection(t("messages.chatMessageSearch.sections.similar", { defaultValue: "Похожие по смыслу" }), similar)}
          </div>
        ) : noResults ? (
          <div className="border-t border-gray-100 px-5 py-6 text-center text-sm text-slate-500 dark:border-gray-800 dark:text-slate-400">
            {t("messages.chatMessageSearch.noResults", { defaultValue: "Ничего не найдено" })}
          </div>
        ) : null}
      </div>
    </ChatSettingsPanelShell>
  );
}
