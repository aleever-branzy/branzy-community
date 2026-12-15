import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { CheckIcon, DocumentDuplicateIcon } from "@heroicons/react/24/outline";

export default function CopyConnectionValue({ value, label }) {
  const { t, i18n } = useTranslation();
  const [status, setStatus] = useState("idle");
  const ru = i18n.resolvedLanguage === "ru";

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setStatus("copied");
    } catch {
      setStatus("error");
    }
  }

  return (
    <div>
      <div className="ai-copy-value">
        <code className="ai-copy-code">{value}</code>
        <button
          type="button"
          className="ai-copy-button"
          onClick={copy}
          aria-label={label}
          title={t("meetings.copyIconButton.copy", "Copy")}
        >
          {status === "copied" ? <CheckIcon aria-hidden="true" /> : <DocumentDuplicateIcon aria-hidden="true" />}
        </button>
      </div>
      <p role="status" className={status === "error" ? "ai-copy-error" : "sr-only"}>
        {status === "copied" && t("meetings.copyIconButton.copied", "Copied")}
        {status === "error" && (ru ? "Выделите текст и скопируйте его вручную." : "Select the text to copy it manually.")}
      </p>
    </div>
  );
}
