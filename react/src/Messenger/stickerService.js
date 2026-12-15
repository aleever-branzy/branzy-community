// Origin-relative on purpose: in dev Vite proxies /static_files → branzy.app
// (see vite.config.js), in prod nginx serves it. A HOST-prefixed URL would
// bypass that proxy and hit a backend that doesn't serve static files.
const STICKERS_BASE = `/static_files/stickers`;

export function buildStickerUrl(pack, file) {
  if (!pack || !file) return "";
  return `${STICKERS_BASE}/${pack}/${file}`;
}

let manifestPromise = null;

export function loadStickerManifest() {
  if (!manifestPromise) {
    manifestPromise = fetch(`${STICKERS_BASE}/manifest.json`, {
      credentials: "omit",
    })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("manifest"))))
      .then((data) => {
        const packs =
          data && Array.isArray(data.packs) ? data.packs : [];
        return packs.filter(
          (p) => p && p.id && Array.isArray(p.stickers) && p.stickers.length,
        );
      })
      .catch(() => {
        manifestPromise = null;
        return [];
      });
  }
  return manifestPromise;
}

export function isStickerMeta(item) {
  return !!(item && typeof item === "object" && item.kind === "sticker");
}
