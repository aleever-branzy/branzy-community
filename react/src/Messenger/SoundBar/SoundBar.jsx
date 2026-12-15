import React from "react";
import { MdDeleteOutline, MdStop, MdSend } from "react-icons/md";
import { useTranslation } from "react-i18next";
import { motion } from "framer-motion";

function formatDuration(durationMs) {
  const totalSeconds = Math.max(0, Math.floor((durationMs || 0) / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function Spinner() {
  return (
    <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
    </svg>
  );
}

/**
 * Дорожка звукозаписи — веб-аналог native_app_branzy/components/SoundBar/SoundBar.tsx.
 * На время записи голосового сообщения заменяет собой строку с кнопками в
 * ChatComposer (сам textbox остаётся на месте, как и на native).
 */
export default function SoundBar({ state, durationMs, level, onStop, onCancel }) {
  const { t } = useTranslation();
  const isStarting = state === "starting";
  const isSending = state === "sending";
  const cancelDisabled = isSending;
  const stopDisabled = isStarting || isSending;
  const clampedLevel = isStarting || isSending ? 0.12 : Math.max(0.12, Math.min(1, level || 0.28));

  return (
    <div className="flex h-11 w-full items-center justify-end gap-2">
      <button
        type="button"
        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-red-500 shadow disabled:cursor-not-allowed disabled:text-gray-400 dark:disabled:text-slate-600 bg-slate-100 hover:bg-slate-200 dark:bg-gray-800 dark:hover:bg-slate-700 transition-colors duration-150"
        onClick={onCancel}
        disabled={cancelDisabled}
        title={t("messenger.soundBar.actions.cancel", "Cancel recording")}
        aria-label={t("messenger.soundBar.actions.cancel", "Cancel recording")}
      >
        <MdDeleteOutline className="h-4.5 w-4.5" />
      </button>

      <div className="flex w-[200px] shrink-0 items-center gap-2 rounded-2xl bg-slate-100 px-3 py-1.5 dark:bg-gray-800">
        <span className="shrink-0 text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300">
          {isSending
            ? t("messenger.soundBar.states.sending", "Sending...")
            : isStarting
              ? t("messenger.soundBar.states.starting", "Starting...")
              : formatDuration(durationMs)}
        </span>
        <div className="flex h-6 min-w-0 flex-1 items-center gap-[3px] overflow-hidden">
          {Array.from({ length: 32 }, (_, index) => {
            const wave = 0.35 + ((index * 17) % 7) / 10;
            const heightPct = Math.round(20 + 80 * Math.min(1, clampedLevel * wave));
            return (
              <span
                key={index}
                className="min-w-[2px] flex-1 rounded-full bg-slate-400 dark:bg-slate-500"
                style={{ height: `${heightPct}%` }}
              />
            );
          })}
        </div>
      </div>

      <motion.button
        initial={{ opacity: 0, scale: 0 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.18, ease: "easeOut" }}
        type="button"
        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-red-500 text-white shadow-md disabled:cursor-not-allowed disabled:opacity-60 hover:bg-red-600 transition-colors duration-150"
        onClick={onStop}
        disabled={stopDisabled}
        title={isSending ? t("messenger.soundBar.states.sendingVoice", "Sending voice message") : t("messenger.soundBar.actions.stopAndSend", "Stop and send recording")}
        aria-label={isSending ? t("messenger.soundBar.states.sendingVoice", "Sending voice message") : t("messenger.soundBar.actions.stopAndSend", "Stop and send recording")}
      >
        {isStarting ? <Spinner /> : isSending ? <MdSend className="h-5 w-5" /> : <MdStop className="h-5 w-5" />}
      </motion.button>
    </div>
  );
}
