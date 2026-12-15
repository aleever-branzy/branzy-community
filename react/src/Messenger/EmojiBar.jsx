import React from "react";
import { AnimatePresence, motion } from "framer-motion";

function normalizeEmojies(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw === "string") {
    const s = raw.trim();
    if (!s) return [];
    try {
      const parsed = JSON.parse(s);
      if (Array.isArray(parsed)) return parsed;
    } catch (e) {}
  }
  return [];
}

export default function EmojiBar({ emojies, isCurrentUser, messageId, sendEmojiToServer }) {
  const list = normalizeEmojies(emojies);

  return (
    <div className={["flex flex-wrap items-center gap-1 select-none", list.length > 0 ? "mt-1" : ""].join(" ")}>
      <AnimatePresence initial={false}>
        {list.map((emoji) => {
          const code = emoji && typeof emoji.emoji !== "undefined" ? Number(emoji.emoji) : 0;
          if (!code) return null;

          return (
            <motion.div
              key={`${messageId}_${code}`}
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0, opacity: 0 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
              style={{ transformOrigin: "center" }}
              onClick={(e) => {
                e.stopPropagation();
                sendEmojiToServer(messageId, code, "remove");
              }}
              className={[
                "cursor-pointer flex items-center gap-1 rounded-full border px-2 py-0.5 text-sm",
                "hover:bg-slate-100 active:scale-[0.97]",
                "transition-colors duration-200 ease-out",
                isCurrentUser
                  ? "border-indigo-200/80 bg-indigo-400/60 text-white"
                  : "border-gray-200 bg-slate-50 dark:border-gray-700 dark:bg-gray-900 dark:hover:bg-slate-800",
              ].join(" ")}
            >
              <span className="text-sm leading-none">{String.fromCodePoint(code)}</span>
              {emoji.users && emoji.users.length > 0 ? (
                <span className="flex -space-x-2">
                  {emoji.users.slice(0, 4).map((u, idx) => {
                    const pic = u && u.pic ? String(u.pic) : "";
                    return (
                      <span
                        key={idx}
                        className="inline-block h-6 w-6 rounded-full border border-white/70 dark:border-gray-800 bg-center bg-cover"
                        style={pic ? { backgroundImage: `url(${pic})` } : { backgroundColor: "rgba(0,0,0,0.08)" }}
                      />
                    );
                  })}
                </span>
              ) : null}
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
