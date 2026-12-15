import { useContext, useEffect, useState } from "react";
import { SocketContext } from "../socket/SocketProvider";

function readOnline() {
  if (typeof navigator === "undefined") return true;
  return navigator.onLine !== false;
}

function useBrowserOnline() {
  const [online, setOnline] = useState(readOnline);
  useEffect(function () {
    if (typeof window === "undefined") return undefined;
    function up() {
      setOnline(true);
    }
    function down() {
      setOnline(false);
    }
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return function () {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, []);
  return online;
}

// Локальная самостатусная модель для собственного аватара (LeftMenu):
//   "green"  — сокет поднят, всё хорошо
//   "yellow" — сети нет коннекта, но интернет есть (переподключаемся)
//   "red"    — нет интернета или требуется повторная авторизация
//
// Наружу (другим пользователям) транслируется только online/offline через
// presence; жёлтый/красный — приватная клиентская модель и на сервер не уходят.
export default function useSelfConnectionStatus() {
  const ctx = useContext(SocketContext);
  const browserOnline = useBrowserOnline();

  const connected = !!(ctx && ctx.connected);
  const healthy = !!(ctx && ctx.healthy);
  const reauthRequired = !!(ctx && ctx.showSocketAlert);

  if (!browserOnline) return "red";
  if (connected && healthy) return "green";
  if (reauthRequired) return "red";
  return "yellow";
}
