import React, { useMemo, useState } from "react";
import Linkify from "react-linkify";
import { parseHtml, stripHtml } from "../UsefullFunctions";
import { MdAccessTime, MdCheck, MdDoneAll, MdSmartToy } from "react-icons/md";
import { useTranslation } from "react-i18next";
import { motion } from "framer-motion";
import { buildStickerUrl, isStickerMeta } from "./stickerService";
import LinkPreviewCard from "./LinkPreviewCard";
import TaskCard from "./widgets/TaskCard";
import { extractFirstUrl } from "./linkify";
import QuoteBlock from "./QuoteBlock";
import AttachmentList from "./AttachmentList";
import EmojiBar from "./EmojiBar";
import LongPress from "../Components/LongPress";
import { getAttachmentTypeFromMeta } from "../Components/File";
import { resolveMessageText } from "./translation";

// Append inside the final paragraph/list item so rich text does not force
// the timestamp onto a separate line or make it part of the final link.
function appendMessageMetadata(content, metadata) {
  const nodes = React.Children.toArray(content);
  while (nodes.length && typeof nodes[nodes.length - 1] === "string" && !nodes[nodes.length - 1].trim()) {
    nodes.pop();
  }
  const last = nodes[nodes.length - 1];
  if (React.isValidElement(last) && /^(p|div|li|ul|ol|blockquote|h[1-6])$/.test(last.type)) {
    nodes[nodes.length - 1] = React.cloneElement(last, {}, appendMessageMetadata(last.props.children, metadata));
    return nodes;
  }
  return <>{nodes}{metadata}</>;
}

export default function MessageBubbleItem({
  item,
  sendEmojiToServer,
  showContextMenu,
  onPressAvatar,
  isTouchDevice = false,
  onScrollToMessage,
  currentUserId,
  activeContextMessageId,
  chatPanelWidth,
  isFlashHighlighted,
  projectId,
  chatId,
  onCreateTask,
  onCreateMeeting,
  translateTo = null,
  onRetryTranslation,
  onRetryOutgoing,
}) {
  const { t } = useTranslation();

  // Переводчик: на экране оригинал либо перевод (HTML той же формы). «Показать
  // оригинал» переключает пузырь локально — это выбор читателя, а не свойство
  // сообщения.
  const [showOriginal, setShowOriginal] = useState(false);
  // Своё сообщение, переведённое при отправке: показываем то, что автор написал,
  // а отправленный перевод открывается по нажатию на пометку.
  const [showSent, setShowSent] = useState(false);
  const outgoingOriginal = item.originalText || null;
  const resolved = outgoingOriginal
    ? { text: showSent ? item.message || "" : outgoingOriginal, view: "original" }
    : resolveMessageText(item, translateTo, showOriginal);

  // Сообщение агента отправлено от имени пользователя, но для него оно входящее.
  const isAgentMessage = Boolean(item.agentName);
  const isCurrentUser =
    !isAgentMessage &&
    item.userId !== undefined &&
    currentUserId !== undefined &&
    String(item.userId) === String(currentUserId);

  const isContextActive =
    activeContextMessageId !== undefined &&
    String(activeContextMessageId) === String(item.id);

  const timeLabel = (() => {
    if (!item || typeof item.createdAt !== "string") return "";
    const date = new Date(item.createdAt);
    if (Number.isNaN(date.getTime())) return "";
    return new Intl.DateTimeFormat(undefined, {
      hour: "2-digit",
      minute: "2-digit",
    }).format(date);
  })();

  const hasText = stripHtml(item.message || "").trim().length > 0;
  const filesMeta = item && Array.isArray(item.filesMeta) ? item.filesMeta : [];
  // Media messages use their attachment's own presentation instead of the
  // generic text bubble. Captions, quotes and mixed file types deliberately
  // keep the normal bubble, so the message still has a clear text container.
  const isBareMediaMessage =
    !hasText &&
    !item.answerId &&
    filesMeta.length > 0 &&
    filesMeta.every((fileMeta) => {
      const type = getAttachmentTypeFromMeta(fileMeta);
      return type === "image" || type === "audio";
    });
  const stickerMeta = filesMeta.find(isStickerMeta) || null;
  const isStickerOnly = !!stickerMeta && stripHtml(item.message || "").trim().length === 0;
  const stickerUrl = stickerMeta ? buildStickerUrl(stickerMeta.pack, stickerMeta.file) : "";

  // В message у задачи лежит «название + ссылка» (превью, поиск, клиенты без
  // карточки), поэтому пустоту текста не требуем.
  const taskCardMeta = filesMeta.find((m) => m && m.kind === "task_card") || null;

  const meetCardMeta = filesMeta.find((m) => m && m.kind === "meet_card") || null;
  const isMeetCardOnly = !!meetCardMeta && stripHtml(item.message || "").trim().length === 0;

  const callCardMeta = filesMeta.find((m) => m && m.kind === "call_card") || null;
  const isCallCardOnly = !!callCardMeta && stripHtml(item.message || "").trim().length === 0;


  const contactCardMeta = filesMeta.find((m) => m && m.kind === "contact_card") || null;
  const isContactCardOnly = !!contactCardMeta && stripHtml(item.message || "").trim().length === 0;

  // В message у письма лежит плоская копия (поиск, превью), так что пустоту
  // текста, как у остальных карточек, не требуем.
  const htmlCardMeta = filesMeta.find((m) => m && m.kind === "html_card") || null;

  const isSystemCard = item && item.kind === "system_card";

  const firstUrl = useMemo(() => extractFirstUrl(item.message || ""), [item.message]);

  const linkClassName = isCurrentUser
    ? "break-all underline decoration-white/70 hover:decoration-white transition-colors duration-200"
    : "break-all text-indigo-600 hover:underline dark:text-indigo-400 transition-colors duration-200";

  const cardClassName = [
    "rounded-2xl p-2",
    "transition-colors duration-200 ease-out",
    isCurrentUser
      ? "border border-transparent bg-indigo-600 shadow-sm dark:border-indigo-600 dark:shadow-none dark:bg-indigo-600 dark:hover:bg-indigo-600"
      : [
          "bg-white dark:bg-gray-800",
          "hover:bg-white dark:hover:bg-slate-800/80",
          "border border-transparent shadow-sm dark:border-gray-700/70 dark:shadow-none",
          item.unread ? "dark:bg-gray-800/70 dark:border-gray-600" : "",
        ].join(" "),
  ].join(" ");

  const nameClassName = isCurrentUser
    ? "font-semibold text-indigo-600 dark:text-indigo-400 transition-colors duration-200"
    : "font-semibold text-gray-900 dark:text-slate-200 transition-colors duration-200";

  const smMaxWidthClass =
    typeof chatPanelWidth === "number" && chatPanelWidth > 0 && chatPanelWidth <= 450
      ? "sm:max-w-[85%]"
      : "sm:max-w-[70%]";

  const answerName = (() => {
    if (item && typeof item.answerUserName === "string" && item.answerUserName.trim())
      return item.answerUserName;
    if (item && typeof item.answerParentUserName === "string" && item.answerParentUserName.trim())
      return item.answerParentUserName;
    return "";
  })();

  const answerMsg = (() => {
    if (item && typeof item.answerMessage === "string" && item.answerMessage)
      return item.answerMessage;
    const parentMsg = item && typeof item.answerParentMessage === "string" ? item.answerParentMessage : "";
    return parentMsg;
  })();

  // Only the visible message content owns the context-menu gesture.
  const renderContextTarget = (content) => isTouchDevice ? (
    <LongPress className="contents" onLongPress={(point) => showContextMenu?.(point, item)}>
      {content}
    </LongPress>
  ) : (
    <div className="contents" onContextMenu={(event) => showContextMenu?.(event, item)}>
      {content}
    </div>
  );

  const renderMetadata = (placement = "bubble") => timeLabel ? (
    <span className={[
      placement === "overlay"
        ? "inline-flex items-center gap-1 whitespace-nowrap align-baseline text-[11px] font-normal not-italic text-white"
        : placement === "inlineMedia"
          ? "inline-flex items-center gap-1 whitespace-nowrap align-baseline text-[11px] font-normal not-italic text-slate-500 dark:text-slate-400"
        : "ml-2 inline-flex items-center gap-1 whitespace-nowrap align-baseline text-[11px] font-normal not-italic " +
          (isCurrentUser ? "text-white/80 dark:text-indigo-100/70" : "text-slate-500 dark:text-slate-400"),
    ].join(" ")}>
      <span className="leading-none">{timeLabel}</span>
      {isCurrentUser && item.delivered !== false ? (
        <span
          className={["inline-flex items-center", item.read ? "text-sky-200" : ""].join(" ")}
          title={item.read ? "Прочитано" : "Отправлено"}
          aria-label={item.read ? "Прочитано" : "Отправлено"}
        >
          {item.read ? <MdDoneAll className="h-3.5 w-3.5" /> : <MdCheck className="h-3.5 w-3.5" />}
        </span>
      ) : null}
    </span>
  ) : null;

  const metadata = renderMetadata();
  const mediaMetadata = renderMetadata("overlay");
  const audioMetadata = renderMetadata("inlineMedia");
  const bareMediaEndsWithAudio =
    isBareMediaMessage &&
    getAttachmentTypeFromMeta(filesMeta[filesMeta.length - 1]) === "audio";

  return (
    <div className={[
      "flex w-full justify-start rounded-xl px-1 transition-colors duration-300",
      isFlashHighlighted ? "bg-indigo-50 dark:bg-indigo-950/30" : "",
    ].join(" ")}>
      <div className="flex gap-3 w-full justify-start">
        {/* Avatar */}
        <div className="relative flex-shrink-0">
          <button
            type="button"
            className="block rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            onClick={(event) => {
              event.stopPropagation();
              onPressAvatar?.(item);
            }}
            aria-label={item.userName || t("messages.userProfile", "Open user profile")}
          >
            {isAgentMessage ? (
              <div className="flex size-10 items-center justify-center rounded-full border border-gray-200 bg-indigo-50 text-indigo-600 shadow-sm dark:border-gray-700 dark:bg-indigo-950/40 dark:text-indigo-300">
                <MdSmartToy className="h-5 w-5" aria-hidden="true" />
              </div>
            ) : (
              <div
              className="size-10 rounded-full bg-center bg-cover border shadow-sm border-gray-200 dark:border-gray-700"
              style={{ backgroundImage: `url(${item.userPic})` }}
              />
            )}
          </button>
          {!item.delivered ? (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-full bg-slate-50/80 transition-colors duration-200 dark:bg-gray-900/70">
              <MdAccessTime className="text-slate-500 dark:text-slate-300 h-4 w-4 animate-pulse" />
            </div>
          ) : null}
        </div>

        <div className={"min-w-0 space-y-1 max-w-[85%] " + smMaxWidthClass}>
          {/* Name */}
          <motion.div
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="flex flex-wrap items-center gap-x-2 text-xs"
          >
            <span className={nameClassName}>{item.userName}</span>
            {isAgentMessage ? (
              <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-indigo-600 dark:bg-indigo-950/40 dark:text-indigo-300">
                {t("project.task.messages.viaAgent", "agent")}
              </span>
            ) : null}
          </motion.div>

          <Linkify
            componentDecorator={(decoratedHref, decoratedText, key) => (
              <a
                className={linkClassName}
                target="_blank"
                rel="noopener noreferrer"
                href={decoratedHref}
                key={key}
                aria-label={t("project.task.links.openInNewTab", "Open link in a new tab")}
                title={t("project.task.links.openInNewTab", "Open link in a new tab")}
              >
                {decoratedText}
              </a>
            )}
          >
            <div
              className="relative inline-block w-full"
              data-message-id={item && item.id ? String(item.id) : undefined}
            >
              {taskCardMeta ? (
                <div className={isCurrentUser ? "flex justify-end" : "flex justify-start"}>
                  {renderContextTarget(<TaskCard meta={taskCardMeta} timeLabel={timeLabel} />)}
                </div>
              ) : (isSystemCard || isMeetCardOnly || isCallCardOnly || isContactCardOnly) ? (
                <div className={isCurrentUser ? "flex justify-end" : "flex justify-start"}>
                  {renderContextTarget(<span className="text-sm text-slate-500">{stripHtml(item.message || "").trim() || t("messenger.legacyCard", "This message contained a card")}</span>)}
                </div>
              ) : isStickerOnly ? renderContextTarget(
                <motion.div
                  animate={{ scale: isContextActive ? 1.05 : 1, y: isContextActive ? -2 : 0 }}
                  transition={{ duration: 0.14, ease: "easeOut" }}
                  style={{ transformOrigin: isCurrentUser ? "right center" : "left center" }}
                  className={"flex w-fit max-w-full flex-col " + (isCurrentUser ? "items-end" : "items-start")}
                >
                  <img
                    src={stickerUrl}
                    alt={stickerMeta.name || "sticker"}
                    draggable={false}
                    className="h-40 w-40 select-none object-contain"
                  />
                  {timeLabel ? (
                    <span className="mt-0.5 text-[11px] leading-none text-slate-500 dark:text-slate-400">
                      {timeLabel}
                    </span>
                  ) : null}
                </motion.div>
              ) : isBareMediaMessage ? renderContextTarget(
                <motion.div
                  animate={{ scale: isContextActive ? 1.03 : 1, y: isContextActive ? -2 : 0 }}
                  transition={{ duration: 0.14, ease: "easeOut" }}
                  style={{ transformOrigin: isCurrentUser ? "right center" : "left center" }}
                  className={"relative w-fit max-w-full " + (isCurrentUser ? "ml-auto" : "mr-auto")}
                >
                  <AttachmentList
                    filesMeta={filesMeta}
                    bare
                    audioTrailingMeta={bareMediaEndsWithAudio ? audioMetadata : null}
                  />
                  {!bareMediaEndsWithAudio && mediaMetadata ? (
                    <span className="pointer-events-none absolute bottom-1.5 right-1.5 rounded-md bg-black/55 px-1.5 py-0.5 leading-none shadow-sm">
                      {mediaMetadata}
                    </span>
                  ) : null}
                </motion.div>
              ) : renderContextTarget(
                <motion.div
                  animate={{
                    scale: isContextActive ? 1.05 : 1,
                    y: isContextActive ? -2 : 0,
                  }}
                  transition={{ duration: 0.14, ease: "easeOut" }}
                  style={{ transformOrigin: isCurrentUser ? "right center" : "left center" }}
                  className={[
                    cardClassName,
                  ].join(" ")}
                >
                  {item.forwarded ? (
                    <div
                      className={[
                        "mb-1 text-xs italic",
                        isCurrentUser ? "text-white/70" : "text-slate-500 dark:text-slate-400",
                      ].join(" ")}
                    >
                      {t("project.task.messages.forwardedLabel", "Forwarded")}
                    </div>
                  ) : null}
                  <QuoteBlock
                    answerId={item.answerId}
                    answerName={answerName}
                    answerMsg={answerMsg}
                    isCurrentUser={isCurrentUser}
                    onScrollToMessage={onScrollToMessage}
                  />

                  <div className={[
                    "message-bubble-text break-words transition-colors duration-200",
                    isCurrentUser ? "text-white" : "text-slate-800 dark:text-slate-300",
                  ].join(" ")}>
                    {appendMessageMetadata(parseHtml(resolved.text || ""), hasText ? metadata : null)}
                  </div>

                  {hasText && resolved.view !== "original" ? (
                    resolved.view === "pending" ? (
                      <div className="mt-1 text-xs italic opacity-75">
                        {t("project.task.messages.translation.translating", "Translating…")}
                      </div>
                    ) : (
                      <button
                        type="button"
                        className={[
                          "mt-1 block text-xs hover:underline",
                          isCurrentUser ? "text-white/80" : "text-indigo-600 dark:text-indigo-400",
                        ].join(" ")}
                        onClick={function (e) {
                          e.stopPropagation();
                          if (resolved.view === "failed") {
                            if (onRetryTranslation) onRetryTranslation(item);
                          } else {
                            setShowOriginal(function (v) {
                              return !v;
                            });
                          }
                        }}
                      >
                        {resolved.view === "failed"
                          ? t("project.task.messages.translation.failedRetry", "Translation failed · Retry")
                          : showOriginal
                            ? t("project.task.messages.translation.showTranslation", "Show translation")
                            : t("project.task.messages.translation.showOriginal", "Translated · Show original")}
                      </button>
                    )
                  ) : null}

                  {isCurrentUser && outgoingOriginal && !item.outTranslating ? (
                    <button
                      type="button"
                      className="mt-1 block text-xs text-white/80 hover:underline"
                      onClick={function (e) {
                        e.stopPropagation();
                        setShowSent(function (v) {
                          return !v;
                        });
                      }}
                    >
                      {showSent
                        ? t("project.task.messages.translation.showOriginal", "Translated · Show original")
                        : t("project.task.messages.translation.translatedShowSent", "Translated · Show sent")}
                    </button>
                  ) : null}
                  {isCurrentUser && item.outTranslating ? (
                    <div className="mt-1 text-xs italic opacity-75">
                      {t("project.task.messages.translation.translating", "Translating…")}
                    </div>
                  ) : null}
                  {isCurrentUser && item.outTranslationFailed ? (
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/90">
                      <span>{t("project.task.messages.translation.outFailed", "Couldn't translate")}</span>
                      <button
                        type="button"
                        className="font-medium underline"
                        onClick={function (e) {
                          e.stopPropagation();
                          if (onRetryOutgoing) onRetryOutgoing(item, false);
                        }}
                      >
                        {t("project.task.messages.translation.outRetry", "Retry")}
                      </button>
                      <button
                        type="button"
                        className="font-medium underline"
                        onClick={function (e) {
                          e.stopPropagation();
                          if (onRetryOutgoing) onRetryOutgoing(item, true);
                        }}
                      >
                        {t("project.task.messages.translation.outAsIs", "Send as is")}
                      </button>
                    </div>
                  ) : null}

                  <LinkPreviewCard url={firstUrl} isCurrentUser={isCurrentUser} />

                  <AttachmentList filesMeta={filesMeta} />

                  {!hasText && metadata ? (
                    <div className="mt-1 flex justify-end">{metadata}</div>
                  ) : null}
                </motion.div>
              )}

              <EmojiBar
                emojies={item.emojies}
                isCurrentUser={isCurrentUser}
                messageId={item.id}
                sendEmojiToServer={sendEmojiToServer}
              />
            </div>
          </Linkify>
        </div>
      </div>
    </div>
  );
}
