import React from "react";
import { FiHeart } from "react-icons/fi";
import { RiChatForwardLine } from "react-icons/ri";
import { formatChatListTime } from "../Components/CompactDateTime";
import Avatar from "../Components/Avatar";
import RippleSurface from "../Components/RippleSurface";
import { getChatImage } from "./chatImage";
import { formatUserDisplayName } from "./displayName";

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

// The chat API returns the last message as HTML.  A list preview is deliberately
// text-only: rendering that HTML makes remote email markup (in particular
// images) part of the chat list.  Keep this identical to the native client.
function stripMessagePreviewHtml(html) {
  return (typeof html === "string" ? html : "")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .trim();
}

function resolveLastMessageDatetime(item) {
  if (!item) return null;

  if (typeof item.lastMessageDatetime === "string" && item.lastMessageDatetime) {
    return item.lastMessageDatetime;
  }

  return null;
}

function ChatAvatar({ image, title, fallback, className }) {
  return (
    <div
      className={
        "flex items-center justify-center overflow-hidden rounded-full bg-gray-200 text-sm font-semibold text-gray-700 dark:bg-gray-700 dark:text-slate-300 " +
        className
      }
      title={title}
    >
      {image ? (
        <img src={image} alt={title} className="h-full w-full object-cover" />
      ) : (
        <span>{fallback}</span>
      )}
    </div>
  );
}

function ChatLead({ chatType, image, title, fallback, presence }) {
  if (chatType === "direct") {
    return (
      <Avatar
        src={image}
        alt={title}
        title={title}
        fallback={fallback}
        size={48}
        noLightRing
        presence={presence}
      />
    );
  }

  return (
    <ChatAvatar
      image={image}
      title={title}
      fallback={fallback}
      className="h-12 w-12"
    />
  );
}

function ChatMetaIndicators({
  hasUnreadEmoji,
  isUnread,
  needsAnswer,
  unreadCount,
  t,
}) {
  return (
    <>
      {needsAnswer ? (
        <RiChatForwardLine
          className="h-4 w-4 flex-shrink-0 text-amber-500"
          title={t("messages.needsAnswer", "Needs reply")}
        />
      ) : null}
      {isUnread ? (
        <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-indigo-500 px-1.5 text-xs font-semibold text-white">
          {unreadCount}
        </span>
      ) : null}
      {hasUnreadEmoji ? (
        <FiHeart className="h-4 w-4 flex-shrink-0 text-pink-500" />
      ) : null}
    </>
  );
}

function ChatListItem({ item, onOpen, t, isSelected, presence }) {
  const hasItem = !!item;
  const chatType =
    hasItem && typeof item.chatType === "string" ? item.chatType : "task";
  const channelType =
    hasItem && typeof item.channelType === "string" ? item.channelType : "";
  const isDirectChat = chatType === "direct";
  const rawTitle =
    isDirectChat
      ? formatUserDisplayName(
          (hasItem && item.counterpart) || item,
          hasItem && item.taskName ? item.taskName : "",
        ) || t("messages.emptyTaskName", "Untitled")
      : hasItem && item.taskName
        ? item.taskName
        : t("messages.emptyTaskName", "Untitled");
  const title = rawTitle;
  const authorName = hasItem && item.author ? item.author : "";
  const messagePreview =
    hasItem && item.message ? stripMessagePreviewHtml(item.message) : "";
  const unreadCount = hasItem ? Number(item.messageNtfc || 0) || 0 : 0;
  const hasUnreadEmoji = hasItem ? Boolean(item.showEmoji) : false;
  const isUnread = unreadCount > 0;
  const needsAnswer = hasItem ? Boolean(item.needsAnswer) : false;
  const lastMessageDatetime = resolveLastMessageDatetime(item);

  const avatarImage = getChatImage(item);
  const avatarFallback = getInitials(rawTitle, isDirectChat ? "?" : "#");

  const bg =
    isSelected && isUnread
      ? "bg-gray-100 dark:bg-sky-900/20"
      : isSelected
        ? "bg-gray-100 dark:bg-gray-800/40"
        : needsAnswer
          ? "bg-amber-50/60 dark:bg-amber-900/10"
          : "bg-white/80 dark:bg-gray-900";
  const leftBorder = needsAnswer
    ? "border-l-4 border-amber-400/80"
    : "border-l-4 border-transparent";

  return (
    <div className={bg + " " + leftBorder + " transition-colors duration-150"}>
      <RippleSurface
        className="flex cursor-pointer items-start gap-4 py-4 px-1 sm:px-4"
        onClick={onOpen}
      >
        <div className="shrink-0 self-center">
          <ChatLead
            chatType={chatType}
            image={avatarImage}
            title={title}
            fallback={avatarFallback}
            presence={isDirectChat ? presence : undefined}
          />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <div className="truncate font-semibold text-gray-900 dark:text-slate-300 text-base">
                {chatType === "group" ? <span className="mr-1 text-gray-400 dark:text-slate-500">#</span> : null}
                {title}
              </div>
            </div>

            <div className="shrink-0 flex items-center gap-2">
              <span className="text-xs text-slate-400 dark:text-slate-500">{formatChatListTime(lastMessageDatetime)}</span>
              <ChatMetaIndicators
                hasUnreadEmoji={hasUnreadEmoji}
                isUnread={isUnread}
                needsAnswer={needsAnswer}
                unreadCount={unreadCount}
                t={t}
              />
            </div>
          </div>

          {isDirectChat ? (
            <div className="mt-1 overflow-hidden text-ellipsis whitespace-nowrap text-sm text-gray-700 dark:text-slate-400">
              {messagePreview}
            </div>
          ) : (
            <div className="mt-1 flex items-center gap-2 overflow-hidden text-sm text-gray-700 dark:text-slate-400">
              <div className="min-w-0 flex flex-1 items-baseline gap-1 overflow-hidden">
                {authorName ? (
                  <span className="shrink-0 font-medium text-slate-500 dark:text-slate-500">
                    {authorName}:
                  </span>
                ) : null}
                <span className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap">
                  {messagePreview}
                </span>
              </div>
            </div>
          )}
        </div>
      </RippleSurface>
    </div>
  );
}

function areChatItemsEqual(previous, next) {
  if (previous.isSelected !== next.isSelected || previous.presence !== next.presence) {
    return false;
  }

  const a = previous.item || {};
  const b = next.item || {};
  return (
    a === b || (
      a.chatId === b.chatId &&
      a.chatType === b.chatType &&
      a.counterpartUserId === b.counterpartUserId &&
      a.title === b.title &&
      a.taskName === b.taskName &&
      a.userPic === b.userPic &&
      a.chatPic === b.chatPic &&
      a.chatPicOverride === b.chatPicOverride &&
      a.author === b.author &&
      a.message === b.message &&
      a.messageId === b.messageId &&
      a.lastMessageDatetime === b.lastMessageDatetime &&
      a.active === b.active &&
      a.messageNtfc === b.messageNtfc &&
      a.showEmoji === b.showEmoji &&
      a.needsAnswer === b.needsAnswer &&
      a.archived === b.archived
    )
  );
}

export default React.memo(ChatListItem, areChatItemsEqual);
