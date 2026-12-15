import React, { useEffect } from "react";
import { useNavigate } from "react-router-dom";

// Устаревший маршрут — старые ссылки из писем редиректим на список проектов,
// где пользователь увидит плашку с pending-приглашением.
export default function AcceptProjectInvite() {
  const navigate = useNavigate();
  useEffect(() => {
    navigate("/web_app", { replace: true });
  }, [navigate]);
  return null;
}
