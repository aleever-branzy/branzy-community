import React, { useCallback, useContext, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { EllipsisHorizontalIcon, UserPlusIcon } from "@heroicons/react/24/outline";
import BasicContext from "../Context/BasicContext";
import Avatar, { getInitials } from "../Components/Avatar";
import Button from "../Components/Button";
import ContextMenu from "../Components/ContextMenu";
import ModalView from "../Components/ModalView";
import rest from "../http/axios";
import TeamMemberPicker from "./TeamMemberPicker";
import BackLink from "./BackLink";
import TeamProjects from "./TeamProjects";
import { refreshTeams, useTeams } from "./teamsStore";

function displayName(user) {
  return [user.firstName, user.secondName].filter(Boolean).join(" ") || user.email || "—";
}

function errorMessage(error, fallback) {
  return (error && error.response && error.response.data && error.response.data.message) || fallback;
}

/**
 * Страница команды: шапка с названием и описанием, вкладки «Участники» и
 * «Проекты». Название и описание правят администраторы команды и компании;
 * в команду только добавляют, выйти может любой участник.
 */
export default function TeamPage({ companyName, onBack, teamId, companyMembers, currentUserId, onGone }) {
  var { t } = useTranslation();
  var basicContext = useContext(BasicContext) || {};
  var showSnackbar = typeof basicContext.showSnackbar === "function" ? basicContext.showSnackbar : function () {};
  var { version } = useTeams();
  var [team, setTeam] = useState(null);
  var [state, setState] = useState("loading");
  var [tab, setTab] = useState("members");
  var [busy, setBusy] = useState(false);
  var [adding, setAdding] = useState(false);
  var [picked, setPicked] = useState([]);
  var [name, setName] = useState("");
  var [description, setDescription] = useState("");
  var [confirm, setConfirm] = useState("");
  var [editingName, setEditingName] = useState(false);
  var [menuAnchor, setMenuAnchor] = useState(null);
  var nameRef = useRef(null);

  var load = useCallback(function () {
    return rest.get("/teams/" + teamId)
      .then(function (response) {
        setTeam(response.data.team);
        setName(response.data.team.name);
        setDescription(response.data.team.description || "");
        setState("success");
      })
      .catch(function (error) {
        // Команду удалили или закрыли от нас: возвращаем в компанию.
        if (error && error.response && error.response.status === 404) onGone();
        else setState("error");
      });
  }, [teamId, onGone]);

  useEffect(function () { setState("loading"); setTeam(null); setTab("members"); }, [teamId]);
  useEffect(function () { if (editingName && nameRef.current) { nameRef.current.focus(); nameRef.current.select(); } }, [editingName]);
  useEffect(function () { load(); }, [load, version]);

  function run(request, successText) {
    if (busy) return Promise.resolve();
    setBusy(true);
    return request
      .then(function (response) {
        if (successText) showSnackbar(successText, "success");
        refreshTeams();
        return response;
      })
      .catch(function (error) {
        showSnackbar(errorMessage(error, t("people.teams.errors.generic", "Не удалось выполнить действие")), "error");
        throw error;
      })
      .finally(function () { setBusy(false); setConfirm(""); });
  }

  function save(fields) {
    return run(rest.patch("/teams/" + teamId, fields), t("people.teams.saved", "Сохранено")).then(load).catch(function () {});
  }

  function addPicked() {
    if (!picked.length || busy) return;
    setBusy(true);
    var chain = Promise.resolve();
    var failed = 0;
    picked.forEach(function (userId) {
      chain = chain.then(function () {
        return rest.post("/teams/" + teamId + "/members", { userId: userId }).catch(function () { failed += 1; });
      });
    });
    chain.then(function () {
      if (failed) showSnackbar(t("people.teams.errors.addSome", "Не всех удалось добавить: {{count}}", { count: failed }), "error");
      setPicked([]);
      setAdding(false);
      refreshTeams();
      return load();
    }).finally(function () { setBusy(false); });
  }

  if (state === "loading") {
    return <p className="text-sm text-slate-500 dark:text-slate-400">{t("people.states.loading", "Загрузка…")}</p>;
  }
  if (state === "error" || !team) {
    return <p className="text-sm text-rose-600 dark:text-rose-300">{t("people.teams.errors.load", "Команда недоступна")}</p>;
  }

  var memberIds = team.members.map(function (member) { return member.id; });
  var iAmMember = team.myRole != null;
  var canManage = team.canManage;
  var nameChanged = name.trim() && name.trim() !== team.name;
  var descriptionChanged = description.trim() !== (team.description || "");

  function commitName() {
    if (busy) return;
    setEditingName(false);
    if (nameChanged) save({ name: name.trim() });
    else setName(team.name);
  }

  function commitDescription() {
    if (descriptionChanged && !busy) save({ description: description.trim() });
  }

  var menuItems = [
    { id: "delete", label: t("people.teams.delete", "Удалить команду"), danger: true, onClick: function () { setConfirm("delete"); } },
  ];

  function tabButton(id, label) {
    return <button
      type="button"
      onClick={function () { setTab(id); }}
      className={"cursor-pointer rounded-lg px-3 py-1.5 text-sm font-medium transition-colors " + (tab === id ? "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300" : "text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/5")}
    >{label}</button>;
  }

  return <div>
    <BackLink onClick={onBack} />
    <div className="mt-4 flex items-start gap-3">
      <span className="flex h-[88px] w-[88px] shrink-0 items-center justify-center rounded-full bg-indigo-100 text-4xl font-semibold text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300">{getInitials(team.name)}</span>
      <div className="min-w-0 flex-1">
        <div className="mt-1 min-w-0">
        {canManage && editingName
          ? <input
            ref={nameRef}
            type="text"
            maxLength={100}
            aria-label={t("people.teams.create.name", "Название")}
            value={name}
            disabled={busy}
            onChange={function (event) { setName(event.target.value); }}
            onBlur={commitName}
            onKeyDown={function (event) {
              if (event.key === "Enter") { event.preventDefault(); commitName(); }
              if (event.key === "Escape") { setName(team.name); setEditingName(false); }
            }}
            className="-mx-2 w-[calc(100%+1rem)] rounded-lg border border-indigo-400 bg-white px-2 py-0.5 text-2xl font-semibold tracking-tight text-slate-900 outline-none ring-2 ring-indigo-200 dark:bg-gray-900 dark:text-white"
          />
          : canManage
            ? <button type="button" onClick={function () { setEditingName(true); }} title={t("people.teams.rename", "Изменить название")} className="cursor-pointer -mx-2 max-w-full rounded-lg px-2 py-0.5 text-left hover:bg-slate-100 dark:hover:bg-white/5"><h1 className="truncate text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">{team.name}</h1></button>
            : <h1 className="truncate text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">{team.name}</h1>}
        </div>
        {canManage
          ? <textarea
            rows={1}
            maxLength={5000}
            aria-label={t("people.teams.create.description", "Описание")}
            placeholder={t("people.teams.descriptionPlaceholder", "Чем занимается команда")}
            value={description}
            disabled={busy}
            onChange={function (event) { setDescription(event.target.value); }}
            onBlur={commitDescription}
            className="-mx-2 mt-1 w-[calc(100%+1rem)] resize-none rounded-lg border border-transparent bg-transparent px-2 py-1 text-sm text-slate-700 outline-none transition-colors placeholder:text-slate-400 hover:bg-slate-100 focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-200 dark:text-slate-200 dark:hover:bg-white/5 dark:focus:bg-gray-900"
          />
          : (team.description ? <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-200">{team.description}</p> : null)}
      </div>
      {canManage ? <button type="button" aria-label={t("people.teams.menu", "Действия")} onClick={function (event) { var rect = event.currentTarget.getBoundingClientRect(); setMenuAnchor({ x: rect.left, y: rect.bottom }); }} className="cursor-pointer shrink-0 self-start rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/10"><EllipsisHorizontalIcon className="h-6 w-6" aria-hidden="true" /></button> : null}
    </div>

    <div className="mt-8 flex gap-2">
      {tabButton("members", t("people.teams.members", "Участники"))}
      {tabButton("projects", t("people.teams.projects.title", "Проекты"))}
    </div>

    {tab === "projects" ? <TeamProjects teamId={teamId} canLink={iAmMember || canManage} /> : <section className="mt-6">
      <div className="flex items-center gap-3">
        <h2 className="min-w-0 flex-1 text-base font-semibold text-slate-900 dark:text-white">{t("people.teams.members", "Участники")} · {team.members.length}</h2>
        {canManage ? <Button rounded="xl" variant="secondary" onClick={function () { setAdding(true); }}><UserPlusIcon className="h-4 w-4" aria-hidden="true" />{t("people.teams.invite", "Пригласить")}</Button> : null}
      </div>
      <ul className="mt-3 divide-y divide-slate-200/80 rounded-2xl border border-slate-200/80 bg-white/80 dark:divide-white/10 dark:border-slate-700/60 dark:bg-slate-800/60">
        {team.members.length === 0 ? <li className="px-4 py-6 text-center text-sm text-slate-500 dark:text-slate-400">{t("people.teams.emptyMembers", "В команде пока никого нет")}</li> : null}
        {team.members.map(function (member) {
          var isSelf = member.id === currentUserId;
          return <li key={member.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
            <Avatar src={member.userPic} alt={displayName(member)} fallback={getInitials(displayName(member))} size={32} />
            <span className="min-w-0 flex-1"><span className="block truncate text-sm text-slate-800 dark:text-slate-100">{displayName(member)}</span><span className="block truncate text-xs text-slate-500 dark:text-slate-400">{member.email}</span></span>
            {member.role === "admin" ? <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300">{t("people.teams.admin", "Админ")}</span> : null}
            {canManage ? <>
              <Button rounded="xl" variant="secondary" disabled={busy} onClick={function () { run(rest.patch("/teams/" + teamId + "/members/" + member.id, { role: member.role === "admin" ? "member" : "admin" })).then(load).catch(function () {}); }}>{member.role === "admin" ? t("people.teams.revokeAdmin", "Снять админа") : t("people.teams.makeAdmin", "Сделать админом")}</Button>
              {isSelf ? null : <Button rounded="xl" variant="secondary" disabled={busy} onClick={function () { run(rest.delete("/teams/" + teamId + "/members/" + member.id), t("people.teams.removed", "Участник убран")).then(load).catch(function () {}); }}>{t("people.teams.remove", "Убрать")}</Button>}
            </> : null}
          </li>;
        })}
      </ul>
    </section>}

    <ContextMenu isOpen={Boolean(menuAnchor)} anchorPoint={menuAnchor} items={menuItems} onClose={function () { setMenuAnchor(null); }} />

    {adding ? <ModalView
      title={t("people.teams.add.title", "Добавить участников")}
      closeLabel={t("people.teams.add.cancel", "Назад")}
      onClose={function () { setAdding(false); setPicked([]); }}
      maxWidthClass="max-w-lg"
      footer={<Button rounded="xl" disabled={!picked.length || busy} onClick={addPicked}>{t("people.teams.add.submit", "Добавить")}{picked.length ? " · " + picked.length : ""}</Button>}
    >
      <TeamMemberPicker members={companyMembers} excludeIds={memberIds} selectedIds={picked} onChange={setPicked} />
    </ModalView> : null}

    {confirm ? <ModalView
      title={t("people.teams.confirm.deleteTitle", "Удалить команду?")}
      closeLabel={t("people.teams.confirm.cancel", "Отмена")}
      onClose={function () { setConfirm(""); }}
      maxWidthClass="max-w-md"
      footer={<Button rounded="xl" variant="danger" disabled={busy} onClick={function () {
        run(rest.delete("/teams/" + teamId), t("people.teams.deleted", "Команда удалена")).then(onGone).catch(function () {});
      }}>{t("people.teams.delete", "Удалить команду")}</Button>}
    >
      <p className="text-sm text-slate-600 dark:text-slate-300">{t("people.teams.confirm.deleteText", "Команда исчезнет у всех участников. Люди и их аккаунты останутся.")}</p>
    </ModalView> : null}
  </div>;
}
