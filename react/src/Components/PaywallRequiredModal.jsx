import React from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import ModalView from "./ModalView";

// Simple, generic "you need a subscription" notice. Shown whenever the
// backend paywall (services/paywall.py) rejects a request — see the global
// axios interceptor dispatching "branzy:paywall-required" in src/http/axios.js.
export default function PaywallRequiredModal({ detail, onClose }) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  // Бэкенд отдаёт сообщение только по-английски, поэтому показываем
  // локализованный текст, а серверное — лишь когда перевода нет.
  const message = t(
    "components.paywallRequiredModal.defaultMessage",
    (detail && typeof detail.message === "string" && detail.message.trim()) ||
      "Your free trial has ended. This action needs a subscription — chats stay free.",
  );

  function goToUpgrade() {
    onClose();
    navigate("/web_app/subscription/purchase");
  }

  return (
    <ModalView
      title={t("components.paywallRequiredModal.title", "Subscription required")}
      onClose={onClose}
      variant="dialog"
      smWidth="26rem"
      closeLabel={t("components.paywallRequiredModal.actions.later", "Later")}
      footer={
        <button
          type="button"
          onClick={goToUpgrade}
          className="cursor-pointer inline-flex items-center rounded-2xl bg-indigo-600 px-4 py-2 text-sm font-medium text-slate-50 transition-colors duration-200 shadow-sm hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 dark:text-gray-300 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {t("components.paywallRequiredModal.actions.upgrade", "Upgrade")}
        </button>
      }
    >
      <p className="text-sm text-gray-700 dark:text-slate-200">{message}</p>
    </ModalView>
  );
}
