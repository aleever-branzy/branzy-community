import React, { useContext, useState } from "react";
import { useTranslation } from "react-i18next";
import BasicContext from "../Context/BasicContext";
import Avatar, { getInitials } from "../Components/Avatar";
import Button from "../Components/Button";
import ModalView from "../Components/ModalView";
import rest from "../http/axios";

var inputClass = "min-h-10 w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 outline-none transition-colors duration-200 focus:ring-2 focus:ring-indigo-500 disabled:opacity-60 dark:border-gray-600 dark:bg-gray-900 dark:text-slate-300";

function displayName(user) {
  return [user.firstName, user.secondName].filter(Boolean).join(" ") || user.email || "—";
}

function errorMessage(error, fallback) {
  return (error && error.response && error.response.data && error.response.data.message) || fallback;
}

/**
 * Карточка участника компании. Администратор правит должность и отдел, меняет
 * роль и убирает человека из компании; сам участник может выйти. Удаление
 * убирает из компании и освобождает место, аккаунт и данные остаются.
 */
export default function MemberDialog({ company, member, currentUserId, onClose, onChanged, onLeft, onOpenTeam }) {
  var { t } = useTranslation();
  var basicContext = useContext(BasicContext) || {};
  var showSnackbar = typeof basicContext.showSnackbar === "function" ? basicContext.showSnackbar : function () {};
  var [position, setPosition] = useState(member.position || "");
  var [busy, setBusy] = useState(false);
  var [confirm, setConfirm] = useState("");

  var isAdmin = company.isAdmin;
  var isSelf = member.id === currentUserId;
  var profileChanged = position.trim() !== (member.position || "");

  function run(request, successText, after) {
    if (busy) return;
    setBusy(true);
    request
      .then(function () {
        if (successText) showSnackbar(successText, "success");
        after();
      })
      .catch(function (error) {
        showSnackbar(errorMessage(error, t("people.member.errors.generic", "Не удалось выполнить действие")), "error");
      })
      .finally(function () { setBusy(false); setConfirm(""); });
  }

  function saveProfile() {
    run(
      rest.patch("/companies/" + company.id + "/members/" + member.id, { position: position.trim() }),
      t("people.member.saved", "Сохранено"),
      function () { onChanged(); onClose(); },
    );
  }

  function toggleAdmin() {
    var request = member.isAdmin
      ? rest.delete("/companies/" + company.id + "/admins/" + member.id)
      : rest.post("/companies/" + company.id + "/admins", { userId: member.id });
    run(request, null, function () { onChanged(); onClose(); });
  }

  var seats = company.seats;
  var seatsFull = Boolean(seats) && seats.used >= seats.total;

  function giveSeat() {
    run(
      rest.post("/licenses/" + seats.licenseId + "/seats", { userId: member.id }),
      t("people.member.seatGiven", "Место выдано"),
      function () { onChanged(); onClose(); },
    );
  }

  function takeSeat() {
    run(
      rest.delete("/licenses/" + member.seat.licenseId + "/seats/" + member.seat.seatNumber),
      t("people.member.seatTaken", "Место снято"),
      function () { onChanged(); onClose(); },
    );
  }

  function removeFromCompany() {
    run(
      rest.delete("/companies/" + company.id + "/members/" + member.id),
      t("people.member.removed", "Участник убран из компании"),
      function () { onChanged(); onClose(); },
    );
  }

  function leaveCompany() {
    run(
      rest.delete("/companies/mine/membership"),
      t("people.member.left", "Вы вышли из компании"),
      function () { onLeft(); onClose(); },
    );
  }

  var canRemove = isAdmin && !isSelf && !member.isOwner;
  var canLeave = isSelf && !member.isOwner;
  var confirmTitle = confirm === "leave"
    ? t("people.member.confirm.leaveTitle", "Выйти из компании?")
    : t("people.member.confirm.removeTitle", "Убрать из компании?");
  var confirmText = confirm === "leave"
    ? t("people.member.confirm.leaveText", "Место подписки освободится, доступ к компании пропадёт. Аккаунт и ваши данные останутся.")
    : t("people.member.confirm.removeText", "Место подписки освободится, человек перестанет быть сотрудником компании. Его аккаунт и данные останутся.");

  if (confirm) {
    return <ModalView
      title={confirmTitle}
      closeLabel={t("people.member.confirm.cancel", "Отмена")}
      onClose={function () { setConfirm(""); }}
      maxWidthClass="max-w-md"
      footer={<Button rounded="xl" variant="danger" disabled={busy} onClick={confirm === "leave" ? leaveCompany : removeFromCompany}>{confirm === "leave" ? t("people.member.leave", "Выйти") : t("people.member.remove", "Убрать")}</Button>}
    >
      <p className="text-sm text-slate-600 dark:text-slate-300">{confirmText}</p>
    </ModalView>;
  }

  return <ModalView
    title={displayName(member)}
    closeLabel={t("people.member.close", "Закрыть")}
    onClose={onClose}
    maxWidthClass="max-w-lg"
    footer={isAdmin ? <Button rounded="xl" disabled={!profileChanged || busy} onClick={saveProfile}>{t("people.member.save", "Сохранить")}</Button> : null}
  >
    <div className="flex items-center gap-3">
      <Avatar src={member.userPic} alt={displayName(member)} fallback={getInitials(displayName(member))} size={48} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm text-slate-500 dark:text-slate-400">{member.email}</p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {member.isOwner ? t("people.member.roles.owner", "Владелец компании") : member.isAdmin ? t("people.member.roles.admin", "Администратор") : t("people.member.roles.member", "Участник")}
        </p>
      </div>
    </div>

    <div className="mt-5 space-y-3">
      <label className="block text-xs font-medium text-slate-500 dark:text-slate-400">{t("people.member.position", "Должность")}
        <input type="text" maxLength={100} disabled={!isAdmin} value={position} onChange={function (event) { setPosition(event.target.value); }} className={inputClass + " mt-1"} />
      </label>
    </div>

    <div className="mt-5">
      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t("people.member.teams", "Команды")}</p>
      {member.teams && member.teams.length ? <div className="mt-2 flex flex-wrap gap-2">
        {member.teams.map(function (team) {
          return <button key={team.id} type="button" onClick={function () { onOpenTeam(team.id); }} className="cursor-pointer rounded-full bg-indigo-100 px-3 py-1 text-xs text-indigo-700 hover:bg-indigo-200 dark:bg-indigo-900/40 dark:text-indigo-300">{team.name}</button>;
        })}
      </div> : <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t("people.member.noTeams", "Не состоит в командах")}</p>}
    </div>

    {isAdmin || canLeave ? <div className="mt-6 flex flex-wrap gap-2">
      {isAdmin && member.seat && !member.seat.isOwnerSeat ? <Button rounded="xl" variant="secondary" disabled={busy} onClick={takeSeat}>{t("people.member.takeSeat", "Забрать место")}</Button> : null}
      {isAdmin && !member.seat && seats ? <Button rounded="xl" variant="secondary" disabled={busy || seatsFull} onClick={giveSeat}>{seatsFull ? t("people.member.noFreeSeats", "Нет свободных мест") : t("people.member.giveSeat", "Выдать место")}</Button> : null}
      {isAdmin && !member.isOwner ? <Button rounded="xl" variant="secondary" disabled={busy} onClick={toggleAdmin}>{member.isAdmin ? t("people.member.revokeAdmin", "Снять права администратора") : t("people.member.grantAdmin", "Сделать администратором")}</Button> : null}
      {canRemove ? <Button rounded="xl" variant="danger" disabled={busy} onClick={function () { setConfirm("remove"); }}>{t("people.member.removeFromCompany", "Убрать из компании")}</Button> : null}
      {canLeave ? <Button rounded="xl" variant="danger" disabled={busy} onClick={function () { setConfirm("leave"); }}>{t("people.member.leaveCompany", "Выйти из компании")}</Button> : null}
    </div> : null}
  </ModalView>;
}
