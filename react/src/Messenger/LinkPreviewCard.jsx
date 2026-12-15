import React, { useEffect, useState } from "react";
import rest from "../http/axios";

const _cache = {}; // url → Promise<meta | null>; общий для всех пузырей с этой ссылкой

// Промис, а не флаг "loading": при отправке оптимистичное сообщение заменяется
// серверным и пузырь монтируется заново, пока первый запрос ещё идёт — второй
// компонент должен дождаться того же запроса, а не застрять на "loading".
function loadPreview(url) {
  if (!_cache[url]) {
    _cache[url] = rest
      .get("/link-preview", { params: { url } })
      .then((res) => (res.data?.status === "ok" ? res.data : null))
      .catch(() => {
        delete _cache[url]; // сетевую ошибку не запоминаем — повторим при следующем показе
        return null;
      });
  }
  return _cache[url];
}

// url уже вычислен один раз в MessageBubbleItem (см. linkify.js) и
// переиспользован для клика по тексту — здесь его заново не парсим.
export default function LinkPreviewCard({ url, isCurrentUser }) {
  const [meta, setMeta] = useState(null);
  const [imgFailed, setImgFailed] = useState(false);
  const [small, setSmall] = useState(false);

  useEffect(() => {
    setMeta(null);
    setImgFailed(false);
    setSmall(false);
    if (!url) return undefined;
    let alive = true;
    loadPreview(url).then((m) => {
      if (alive) setMeta(m);
    });
    return () => {
      alive = false;
    };
  }, [url]);

  if (!url || !meta) return null;

  const domain = (() => {
    try { return new URL(meta.url || url).hostname.replace(/^www\./, ""); }
    catch { return ""; }
  })();

  const isCu = isCurrentUser;
  const showImage = meta.image && !imgFailed;
  // Мелкие картинки (логотипы, иконки) растягивать на всю ширину нельзя — размыто.
  const wide = showImage && !small;

  return (
    <a
      href={meta.url || url}
      target="_blank"
      rel="noopener noreferrer"
      className={[
        "mt-2 flex max-w-full overflow-hidden rounded-xl no-underline",
        wide ? "w-[28rem]" : "",
        "transition-colors duration-150 active:scale-[0.99]",
        isCu
          ? "bg-black/10 hover:bg-black/20"
          : "bg-gray-50 hover:bg-gray-100 dark:bg-gray-900/60 dark:hover:bg-gray-800/80",
      ].join(" ")}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1 p-2.5">
        {domain ? (
          <span className={[
            "truncate text-xs font-semibold",
            isCu ? "text-indigo-100" : "text-indigo-500 dark:text-indigo-400",
          ].join(" ")}>
            {meta.siteName || domain}
          </span>
        ) : null}
        {meta.title ? (
          <span className={[
            "line-clamp-2 text-sm font-semibold leading-snug",
            isCu ? "text-white" : "text-gray-900 dark:text-slate-100",
          ].join(" ")}>
            {meta.title}
          </span>
        ) : null}
        {meta.description ? (
          <span className={[
            "line-clamp-3 text-xs leading-snug",
            isCu ? "text-indigo-100/80" : "text-gray-500 dark:text-slate-400",
          ].join(" ")}>
            {meta.description}
          </span>
        ) : null}
        {showImage ? (
          <img
            src={meta.image}
            alt=""
            loading="lazy"
            className={wide
              ? "mt-1.5 h-[200px] w-full rounded-lg object-cover"
              : "mt-1.5 h-16 w-16 rounded-lg object-cover"}
            onLoad={(e) => {
              const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
              if (w < 300 || h < 150) setSmall(true);
            }}
            onError={() => setImgFailed(true)}
          />
        ) : null}
      </div>
    </a>
  );
}
