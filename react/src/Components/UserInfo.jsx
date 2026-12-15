import React, { useCallback, useContext, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { MdBusiness, MdEmail, MdOutlineMessage, MdShare } from "react-icons/md";

import AppContext from "../Context/AppContext";
import rest from "../http/axios";
import ShareContactModal from "../Messenger/settings/ShareContactModal";
import { openChatPopup } from "../Messenger/popup/chatPopupStore";
import Avatar, { getInitials } from "./Avatar";
import { Popover } from "./AnchoredPopover";

const ACTION = "inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-indigo-50 text-indigo-600 transition-colors hover:bg-indigo-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:bg-indigo-500/15 dark:text-indigo-400 dark:hover:bg-indigo-500/25";

function Card({ user, onShare, onClose }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { currentUser } = useContext(AppContext) || {};
  const [details, setDetails] = useState(null);
  const userId = Number(user.userId);

  useEffect(function () {
    let cancelled = false;
    rest.get(`/users/${userId}/card`)
      .then(function (response) { if (!cancelled) setDetails(response.data?.user || null); })
      .catch(function () {});
    return function () { cancelled = true; };
  }, [userId]);

  const name = details?.userName || user.name || "";
  const userPic = details?.userPic || user.userPic || "";
  const message = t("project.task.subscribers.messageTooltip", "Send message");
  const share = t("messenger.settings.privateChat.actions.share", "Share");
  const row = function (Icon, text) {
    return text ? (
      <p className="mt-1 flex items-center gap-1.5 text-sm text-gray-600 dark:text-slate-300">
        <Icon className="h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
        <span className="min-w-0 break-all">{text}</span>
      </p>
    ) : null;
  };

  return (
    <div className="flex items-start gap-3 p-2">
      <Avatar src={userPic} alt={name} fallback={getInitials(name, "?")} size={56} />
      <div className="min-w-0 flex-1">
        <p className="break-words text-base font-semibold text-gray-900 dark:text-slate-100">{name}</p>
        {row(MdBusiness, details?.companyName)}
        {row(MdEmail, details?.email)}
        {details?.aboutMe ? <p className="mt-1 whitespace-pre-wrap break-words text-sm text-gray-600 dark:text-slate-300">{details.aboutMe}</p> : null}
        {userId !== Number(currentUser?.id) ? (
          <div className="mt-3 flex gap-2">
            <button type="button" className={ACTION} title={message} aria-label={message}
              onClick={function () {
                onClose();
                // На телефоне окну негде встать — открывается мессенджер.
                if (window.matchMedia("(min-width: 640px)").matches) openChatPopup(userId);
                else navigate(`/web_app/messages?action=start_direct_chat&userId=${userId}`);
              }}>
              <MdOutlineMessage className="h-5 w-5" aria-hidden="true" />
            </button>
            <button type="button" className={ACTION} title={share} aria-label={share}
              onClick={function () { onShare({ kind: "contact_card", userId, userName: name, userPic: userPic || null }); }}>
              <MdShare className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Клик по человеку открывает его карточку: фото, имя, email, «написать» и
 * «поделиться контактом». Оборачивает то, что уже нарисовано на месте:
 * <UserInfo user={{ userId, name, userPic }}>…аватар и имя…</UserInfo>
 */
export default function UserInfo({ user, className = "", children }) {
  const [open, setOpen] = useState(false);
  const [contact, setContact] = useState(null);
  const ref = useRef(null);
  const close = useCallback(function () { setOpen(false); }, []);

  return (
    <>
      <button ref={ref} type="button" className={"cursor-pointer text-left " + className}
        onClick={function (event) { event.stopPropagation(); setOpen(function (value) { return !value; }); }}>
        {children}
      </button>
      {open ? (
        <Popover anchorRef={ref} onClose={close} width={320} maxHeight={420} keepOnResize>
          <Card user={user} onClose={close} onShare={function (next) { close(); setContact(next); }} />
        </Popover>
      ) : null}
      {contact ? (
        // Окно в портале, но события React всплывают к строке, внутри которой стоит компонент.
        <div onClick={function (event) { event.stopPropagation(); }}>
          <ShareContactModal contact={contact} onClose={function () { setContact(null); }} />
        </div>
      ) : null}
    </>
  );
}
