import React, { useContext } from "react";
import { useTranslation } from "react-i18next";
import BasicContext from "../../../Context/BasicContext";

import { BsCopy } from "react-icons/bs";

export default function CopyTaskPath(props) {
  const { showSnackbar } = useContext(BasicContext);
  const { t } = useTranslation();

  function copyToClickboard() {
    // link приходит из ShareTask: публичная ссылка, если доступ включён,
    // иначе внутренний адрес задачи.
    let path = props.link || window.location.href;
    navigator.clipboard.writeText(path);
    showSnackbar(t("project.task.links.copied", "Address copied to clipboard"), "success");
  }
  return (
    <>
      <button
        type="button"
        className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-gray-300
          text-gray-700 hover:bg-gray-100
          dark:border-gray-600 dark:text-slate-300 dark:hover:bg-slate-800
          transition-colors duration-200"
        onClick={copyToClickboard}
        aria-label={t("project.task.links.copyButtonLabel", "Copy task link")}
        title={t("project.task.links.copyButtonTitle", "Copy task link")}
      >
        <BsCopy className="h-5 w-5" />
      </button>
    </>
  );
}
