import React, { useEffect, useState } from "react";
import { loadStickerManifest, buildStickerUrl } from "./stickerService";

export default function StickerPicker({ theme, onPick }) {
  const isDark = theme === "dark";

  const [packs, setPacks] = useState([]);
  const [activePackId, setActivePackId] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    loadStickerManifest().then((list) => {
      if (!alive) return;
      setPacks(list);
      setActivePackId(list.length ? list[0].id : null);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  const activePack = packs.find((p) => p.id === activePackId) || null;

  return (
    <div
      className={[
        "flex w-[320px] max-w-[calc(100vw-1rem)] flex-col rounded-2xl border shadow-lg",
        isDark
          ? "border-gray-700 bg-gray-900"
          : "border-gray-200 bg-white",
      ].join(" ")}
    >
      {/* Pack title */}
      {activePack ? (
        <div
          className={[
            "shrink-0 border-b px-3 py-2 text-sm font-semibold",
            isDark
              ? "border-gray-700 text-slate-200"
              : "border-gray-200 text-gray-900",
          ].join(" ")}
        >
          {activePack.title || activePack.id}
        </div>
      ) : null}

      {/* Stickers grid */}
      <div className="h-[360px] overflow-y-auto overscroll-contain p-3">
        {loading ? (
          <div
            className={[
              "flex h-full items-center justify-center text-sm",
              isDark ? "text-slate-400" : "text-gray-500",
            ].join(" ")}
          >
            …
          </div>
        ) : !activePack ? (
          <div
            className={[
              "flex h-full items-center justify-center text-sm",
              isDark ? "text-slate-400" : "text-gray-500",
            ].join(" ")}
          >
            —
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            {activePack.stickers.map((name) => {
              const file = `${name}.png`;
              const url = buildStickerUrl(activePack.id, file);
              return (
                <button
                  key={name}
                  type="button"
                  className={[
                    "flex aspect-square items-center justify-center rounded-xl p-1.5 transition-colors duration-150 active:scale-[0.95] cursor-pointer",
                    isDark ? "hover:bg-slate-800" : "hover:bg-slate-100",
                  ].join(" ")}
                  onClick={() =>
                    onPick({ pack: activePack.id, name, file })
                  }
                  title={name}
                >
                  <img
                    src={url}
                    alt={name}
                    loading="lazy"
                    className="h-full w-full object-contain"
                  />
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Pack tabs */}
      {packs.length > 1 ? (
        <div
          className={[
            "flex items-center gap-1 overflow-x-auto border-t p-2",
            isDark ? "border-gray-700" : "border-gray-200",
          ].join(" ")}
        >
          {packs.map((p) => {
            const active = p.id === activePackId;
            return (
              <button
                key={p.id}
                type="button"
                className={[
                  "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg p-1 transition-colors duration-150 cursor-pointer",
                  active
                    ? isDark
                      ? "bg-slate-700"
                      : "bg-slate-200"
                    : isDark
                      ? "hover:bg-slate-800"
                      : "hover:bg-slate-100",
                ].join(" ")}
                onClick={() => setActivePackId(p.id)}
                title={p.title || p.id}
              >
                <img
                  src={buildStickerUrl(p.id, p.cover)}
                  alt={p.title || p.id}
                  className="h-full w-full object-contain"
                />
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
