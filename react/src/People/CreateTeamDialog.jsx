import React, { useContext, useState } from "react";
import { useTranslation } from "react-i18next";
import BasicContext from "../Context/BasicContext";
import Button from "../Components/Button";
import ModalView from "../Components/ModalView";
import rest from "../http/axios";
import TeamMemberPicker from "./TeamMemberPicker";
import { refreshTeams } from "./teamsStore";

var inputClass = "min-h-10 w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 outline-none transition-colors duration-200 focus:ring-2 focus:ring-indigo-500 dark:border-gray-600 dark:bg-gray-900 dark:text-slate-300";

function errorMessage(error, fallback) {
  return (error && error.response && error.response.data && error.response.data.message) || fallback;
}

/**
 * «Создать команду»: название, описание и стартовый состав из людей
 * своей компании. Создатель становится администратором команды.
 */
export default function CreateTeamDialog({ members, currentUserId, onClose, onCreated }) {
  var { t } = useTranslation();
  var basicContext = useContext(BasicContext) || {};
  var showSnackbar = typeof basicContext.showSnackbar === "function" ? basicContext.showSnackbar : function () {};
  var [name, setName] = useState("");
  var [description, setDescription] = useState("");
  var [selected, setSelected] = useState([]);
  var [busy, setBusy] = useState(false);

  function create(event) {
    if (event) event.preventDefault();
    if (!name.trim() || busy) return;
    setBusy(true);
    rest.post("/teams", { name: name.trim(), description: description.trim(), memberIds: selected })
      .then(function (response) {
        refreshTeams();
        onCreated(response.data.team);
        onClose();
      })
      .catch(function (error) {
        showSnackbar(errorMessage(error, t("people.teams.errors.create", "Не удалось создать команду")), "error");
      })
      .finally(function () { setBusy(false); });
  }

  return <ModalView
    title={t("people.teams.create.title", "Создать команду")}
    closeLabel={t("people.teams.create.close", "Закрыть")}
    onClose={onClose}
    maxWidthClass="max-w-lg"
    footer={<Button rounded="xl" disabled={!name.trim() || busy} onClick={create}>{t("people.teams.create.submit", "Создать")}</Button>}
  >
    <form onSubmit={create} className="space-y-4">
      <label className="block text-xs font-medium text-slate-500 dark:text-slate-400">{t("people.teams.create.name", "Название")}
        <input type="text" autoComplete="off" maxLength={100} value={name} onChange={function (event) { setName(event.target.value); }} className={inputClass + " mt-1"} />
      </label>
      <label className="block text-xs font-medium text-slate-500 dark:text-slate-400">{t("people.teams.create.description", "Описание")}
        <textarea rows={3} maxLength={5000} value={description} onChange={function (event) { setDescription(event.target.value); }} className={inputClass + " mt-1"} />
      </label>
      <div>
        <p className="mb-1 text-xs font-medium text-slate-500 dark:text-slate-400">{t("people.teams.create.members", "Участники")}{selected.length ? " · " + selected.length : ""}</p>
        <TeamMemberPicker members={members} excludeIds={[currentUserId]} selectedIds={selected} onChange={setSelected} />
      </div>
    </form>
  </ModalView>;
}
