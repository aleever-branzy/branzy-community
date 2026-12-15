// Мост к десктопному приложению (desktop_branzy: preload кладёт window.branzyDesktop).
// В браузере его нет: тогда всё работает как раньше, по cookie.
export const desktop =
  typeof window !== "undefined" && window.branzyDesktop ? window.branzyDesktop : null;

export const isDesktop = desktop !== null;

// Адрес сайта для ссылок, которые уходят наружу. В приложении интерфейс живёт на
// app://branzy, такую ссылку никто кроме него не откроет.
export function webOrigin() {
  return desktop ? desktop.apiHost : window.location.origin;
}
