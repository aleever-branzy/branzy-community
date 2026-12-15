import React, { useEffect, useRef } from "react";

// Публичный OAuth client_id веб-клиента из Google Cloud (тот же, что бэкенд
// проверяет как audience id_token в /api/login_with_google).
const GOOGLE_CLIENT_ID =
  import.meta.env.VITE_GOOGLE_CLIENT_ID ||
  "722263928373-n9pdnsbh5g2lc9q52595iqvonv6uh2mp.apps.googleusercontent.com";

let receiveCredential;

export default function GoogleLoginButton(props) {
  const { active, onCredential } = props;

  const containerRef = useRef(null);
  const onCredentialRef = useRef(onCredential);

  useEffect(() => {
    onCredentialRef.current = onCredential;
  }, [onCredential]);

  useEffect(() => {
    if (!active) return;

    let cancelled = false;
    let intervalId = null;
    let renderedWidth = 0;
    const container = containerRef.current;
    const receive = (response) => onCredentialRef.current?.(response);
    receiveCredential = receive;

    function isGsiReady() {
      return Boolean(
        typeof window !== "undefined" &&
          window.google &&
          window.google.accounts &&
          window.google.accounts.id,
      );
    }

    function renderButton() {
      if (cancelled || !containerRef.current) return;

      try {
        if (!window.__branzy_google_id_inited) {
          window.google.accounts.id.initialize({
            client_id: GOOGLE_CLIENT_ID,
            callback: (resp) => receiveCredential?.(resp),
          });
          window.__branzy_google_id_inited = true;
        }

        const width = Math.min(400, Math.floor(container.clientWidth));
        if (!width || width === renderedWidth) return;
        container.replaceChildren();
        window.google.accounts.id.renderButton(containerRef.current, {
          theme: "outline",
          size: "large",
          width,
        });
        renderedWidth = width;
      } catch (e) {
        // best-effort
      }
    }

    // Скрипт GSI подключён в index.html как async defer — на первом рендере
    // экрана его может ещё не быть, поэтому дожидаемся загрузки.
    if (isGsiReady()) {
      renderButton();
    } else {
      intervalId = window.setInterval(() => {
        if (!isGsiReady()) return;
        window.clearInterval(intervalId);
        intervalId = null;
        renderButton();
      }, 250);
    }

    const observer = new ResizeObserver(() => {
      if (isGsiReady()) renderButton();
    });
    observer.observe(container);

    return () => {
      observer.disconnect();
      if (receiveCredential === receive) receiveCredential = undefined;
      cancelled = true;
      if (intervalId !== null) window.clearInterval(intervalId);
    };
  }, [active]);

  return <div ref={containerRef} className="flex min-h-10 w-full justify-center" />;
}
