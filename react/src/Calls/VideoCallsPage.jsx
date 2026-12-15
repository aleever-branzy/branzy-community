import React, { useContext, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { MdContentCopy, MdDeleteOutline, MdVideoCall, MdVideocam } from "react-icons/md";
import BasicContext from "../Context/BasicContext";
import Button from "../Components/Button";
import ModalView from "../Components/ModalView";
import { extractErrorText } from "../utils/errorText";
import { useCall } from "./CallContext";
import { buildCallUrl, createCall, deleteCall, fetchCalls } from "./callService";

/** Раздел «Видеозвонки»: создать звонок в один клик и отдать ссылку. */
export default function VideoCallsPage() {
  const { t, i18n } = useTranslation();
  const { showSnackbar } = useContext(BasicContext);
  const { openCall } = useCall();
  const [calls, setCalls] = useState([]);
  // loading | ready | error
  const [status, setStatus] = useState("loading");
  const [creating, setCreating] = useState(false);
  const [toDelete, setToDelete] = useState(null);

  useEffect(function () {
    let cancelled = false;
    fetchCalls()
      .then(function (list) {
        if (cancelled) return;
        setCalls(list);
        setStatus("ready");
      })
      .catch(function () {
        if (!cancelled) setStatus("error");
      });
    return function () {
      cancelled = true;
    };
  }, []);

  async function copyLink(roomKey, successText) {
    try {
      await navigator.clipboard.writeText(buildCallUrl(roomKey));
      showSnackbar(successText || t("videoCalls.copied", "Link copied"), "success");
    } catch (e) {
      // Браузер не дал буфер обмена: ссылка видна в списке, её можно выделить.
      showSnackbar(t("videoCalls.errors.copy", "Could not copy. Select the link and copy it."), "warning");
    }
  }

  async function handleCreate() {
    setCreating(true);
    try {
      const call = await createCall();
      setCalls(function (list) {
        return [call].concat(list);
      });
      setStatus("ready");
      await copyLink(call.roomKey, t("videoCalls.created", "Call created, link copied"));
    } catch (e) {
      showSnackbar(extractErrorText(e, t("videoCalls.errors.create", "Could not create the call.")), "error");
    } finally {
      setCreating(false);
    }
  }

  async function handleDelete(roomKey) {
    setToDelete(null);
    try {
      await deleteCall(roomKey);
      setCalls(function (list) {
        return list.filter(function (call) {
          return call.roomKey !== roomKey;
        });
      });
    } catch (e) {
      showSnackbar(extractErrorText(e, t("videoCalls.errors.delete", "Could not delete the call.")), "error");
    }
  }

  const dateFormat = new Intl.DateTimeFormat(i18n.language, { dateStyle: "medium", timeStyle: "short" });

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8">
      {/* На узком экране боковой панели нет — переход к чатам здесь. */}
      <Link to="/web_app/messages" className="mb-4 inline-block text-sm text-indigo-600 dark:text-indigo-300 md:hidden">
        ← {t("navigation.leftMenu.navigation.chats", "Chats")}
      </Link>
      <h1 className="text-2xl font-semibold text-gray-900 dark:text-white">
        {t("videoCalls.title", "Video calls")}
      </h1>
      <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
        {t("videoCalls.subtitle", "Create a call and send the link to colleagues. Anyone with the link can join.")}
      </p>
      <Button size="lg" rounded="lg" className="mt-5" disabled={creating} onClick={handleCreate}>
        <MdVideoCall className="h-6 w-6" aria-hidden="true" />
        {t("videoCalls.newCall", "New video call")}
      </Button>

      {status === "error" ? (
        <p className="mt-6 text-sm text-rose-500">{t("videoCalls.errors.load", "Could not load calls.")}</p>
      ) : null}

      <ul className="mt-6 space-y-2">
        {calls.map(function (call) {
          return (
            <li
              key={call.roomKey}
              className="flex flex-wrap items-center gap-3 rounded-xl border border-gray-200 bg-white p-3 dark:border-white/10 dark:bg-slate-900/40"
            >
              <div className="min-w-0 flex-1">
                <div className="select-all truncate text-sm font-medium text-gray-900 dark:text-white">
                  {buildCallUrl(call.roomKey)}
                </div>
                <div className="text-xs text-gray-500 dark:text-gray-400">
                  {dateFormat.format(new Date(call.createdAt))}
                </div>
              </div>
              <Button
                variant="secondary"
                size="sm"
                rounded="lg"
                onClick={function () {
                  copyLink(call.roomKey);
                }}
              >
                <MdContentCopy className="h-4 w-4" aria-hidden="true" />
                {t("videoCalls.copy", "Copy link")}
              </Button>
              <Button
                size="sm"
                rounded="lg"
                onClick={function () {
                  openCall({ roomKey: call.roomKey });
                }}
              >
                <MdVideocam className="h-4 w-4" aria-hidden="true" />
                {t("videoCalls.join", "Join")}
              </Button>
              <Button
                variant="ghost"
                size="icon"
                rounded="lg"
                title={t("videoCalls.delete", "Delete")}
                aria-label={t("videoCalls.delete", "Delete")}
                onClick={function () {
                  setToDelete(call.roomKey);
                }}
              >
                <MdDeleteOutline className="h-5 w-5" aria-hidden="true" />
              </Button>
            </li>
          );
        })}
      </ul>

      {toDelete ? (
        <ModalView
          title={t("videoCalls.deleteTitle", "Delete this call?")}
          closeLabel={t("common.cancel", "Cancel")}
          onClose={function () {
            setToDelete(null);
          }}
          footer={
            <button
              type="button"
              className="cursor-pointer rounded-2xl bg-red-600 px-4 py-2 text-sm font-medium text-slate-50 transition-colors duration-200 hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-red-700 dark:hover:bg-red-600"
              onClick={function () {
                handleDelete(toDelete);
              }}
            >
              {t("videoCalls.delete", "Delete")}
            </button>
          }
        >
          <p className="text-sm text-slate-700 transition-colors duration-200 dark:text-slate-300">
            {t("videoCalls.deleteText", "The link will stop working.")}
          </p>
        </ModalView>
      ) : null}
    </div>
  );
}
