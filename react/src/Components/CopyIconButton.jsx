import React, { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  CheckIcon,
  DocumentDuplicateIcon,
} from "@heroicons/react/24/outline";
import NavigationButton from "./NavigationButton.jsx";

function copyTextToClipboard(text) {
  var payload = String(text || "");
  if (!payload) return Promise.resolve(false);

  if (navigator && navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard
      .writeText(payload)
      .then(function () {
        return true;
      })
      .catch(function () {
        return false;
      });
  }

  return new Promise(function (resolve) {
    try {
      var el = document.createElement("textarea");
      el.value = payload;
      el.setAttribute("readonly", "");
      el.style.position = "fixed";
      el.style.top = "-9999px";
      el.style.left = "-9999px";
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
      resolve(true);
    } catch (e) {
      resolve(false);
    }
  });
}

export default function CopyIconButton(props) {
  const { t } = useTranslation();
  const targetRef = props && props.targetRef ? props.targetRef : null;
  const getText = props && typeof props.getText === "function" ? props.getText : null;
  const onCopied =
    props && typeof props.onCopied === "function" ? props.onCopied : null;
  const onCopyFailed =
    props && typeof props.onCopyFailed === "function" ? props.onCopyFailed : null;
  const copiedMs =
    props && typeof props.copiedMs === "number" ? props.copiedMs : 3000;
  const className = props && props.className ? props.className : "";

  const [copied, setCopied] = useState(false);
  const resetTimerRef = useRef(null);

  function resolveText() {
    if (getText) return getText();

    var el = targetRef ? targetRef.current : null;
    if (!el) return "";

    // Use innerText to keep line breaks closer to what user sees.
    return typeof el.innerText === "string" ? el.innerText : el.textContent || "";
  }

  function handleClick(e) {
    if (e && typeof e.stopPropagation === "function") e.stopPropagation();

    var text = resolveText();
    copyTextToClipboard(text).then(function (ok) {
      if (ok) {
        setCopied(true);
        if (onCopied) onCopied(text);
        if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
        resetTimerRef.current = window.setTimeout(function () {
          setCopied(false);
          resetTimerRef.current = null;
        }, copiedMs);
      } else if (onCopyFailed) {
        onCopyFailed();
      }
    });
  }

  useEffect(function () {
    return function () {
      if (resetTimerRef.current) {
        window.clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  return (
    <NavigationButton
      type="button"
      aria-label={copied ? t("meetings.copyIconButton.copied", "Copied") : t("meetings.copyIconButton.copy", "Copy")}
      title={copied ? t("meetings.copyIconButton.copied", "Copied") : t("meetings.copyIconButton.copy", "Copy")}
      onClick={handleClick}
      className={className}
    >
      {copied ? (
        <CheckIcon className="h-4 w-4" />
      ) : (
        <DocumentDuplicateIcon className="h-4 w-4" />
      )}
    </NavigationButton>
  );
}
