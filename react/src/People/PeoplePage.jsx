import React, { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { UserPlusIcon } from "@heroicons/react/24/outline";
import { useTranslation } from "react-i18next";
import BasicContext from "../Context/BasicContext";
import Avatar, { getInitials } from "../Components/Avatar";
import Button from "../Components/Button";
import rest from "../http/axios";
import BackLink from "./BackLink";
import CompanyOverview from "./CompanyOverview";
import CreateTeamDialog from "./CreateTeamDialog";
import InviteDialog from "./InviteDialog";
import IntegrationsPanel from "./IntegrationsPanel";
import MemberDialog from "./MemberDialog";
import FormEditor from "./Requests/FormEditor";
import FormsCatalog from "./Requests/FormsCatalog";
import SearchField from "./SearchField";
import SubscriptionSection from "./SubscriptionSection";
import TeamPage from "./TeamPage";
import TeamsCatalog from "./TeamsCatalog";
import { clearTeams, refreshTeams, useTeams } from "./teamsStore";
import { useActiveAgent } from "../Agents/agentBridge";
import {
  acceptCompanyInvitation,
  declineCompanyInvitation,
  refreshCompanyInvitations,
  useCompanyInvitations,
} from "./companyInvitationsStore";

function displayName(user) {
  return [user.firstName, user.secondName].filter(Boolean).join(" ") || user.email || "—";
}

function errorMessage(error, fallback) {
  return (error && error.response && error.response.data && error.response.data.message) || fallback;
}

/**
 * Раздел «Компания»: компания пользователя и её сотрудники. Компания существует
 * независимо от подписки; место подписки — отдельный признак человека,
 * который видят только администраторы.
 */
export default function PeoplePage() {
  var agent = useActiveAgent();
  var { t } = useTranslation();
  var basicContext = useContext(BasicContext) || {};
  var showSnackbar = typeof basicContext.showSnackbar === "function" ? basicContext.showSnackbar : function () {};

  var [state, setState] = useState("loading");
  var [company, setCompany] = useState(null);
  var [members, setMembers] = useState([]);
  var [membersState, setMembersState] = useState("idle");
  var [query, setQuery] = useState("");
  var [name, setName] = useState("");
  var [creating, setCreating] = useState(false);
  var [inviteOpen, setInviteOpen] = useState(false);
  var [selected, setSelected] = useState(null);
  var [noSeatOnly, setNoSeatOnly] = useState(false);
  var [createTeamOpen, setCreateTeamOpen] = useState(false);
  var [searchParams, setSearchParams] = useSearchParams();
  var openTeamId = Number(searchParams.get("team")) || 0;
  var catalogOpen = searchParams.get("view") === "teams";
  var formParam = searchParams.get("form") || "";
  var openFormId = formParam === "new" ? "new" : Number(formParam) || 0;
  var formsOpen = searchParams.get("view") === "requests";
  var openForms = useCallback(function () { setSearchParams({ view: "requests" }); }, [setSearchParams]);
  var openForm = useCallback(function (id) { setSearchParams({ form: String(id) }); }, [setSearchParams]);
  var sectionParam = searchParams.get("section");
  var section = sectionParam === "members" || sectionParam === "integrations" || sectionParam === "subscription" ? sectionParam : "";
  var openSection = useCallback(function (value) { setSearchParams(value ? { section: value } : {}); }, [setSearchParams]);
  var openTeam = useCallback(function (id) { setSearchParams(id ? { team: String(id) } : {}); }, [setSearchParams]);
  var openCatalog = useCallback(function () { setSearchParams({ view: "teams" }); }, [setSearchParams]);
  var closeTeam = useCallback(function () { setSearchParams({}); }, [setSearchParams]);
  var teamsState = useTeams();
  var [sentInvitations, setSentInvitations] = useState([]);
  var incoming = useCompanyInvitations();
  var [companies, setCompanies] = useState([]);

  var loadCompanies = useCallback(function () {
    return rest.get("/companies/mine/all").then(function (response) {
      setCompanies(response.data.companies || []);
    }).catch(function () { showSnackbar(t("people.errors.loadCompanies", "Не удалось загрузить компании"), "error"); });
  }, [t]);

  var loadMembers = useCallback(function () {
    setMembersState("loading");
    return rest.get("/companies/mine/members")
      .then(function (response) {
        setMembers(response.data.members || []);
        setMembersState("success");
      })
      .catch(function () { setMembersState("error"); });
  }, []);

  var loadSentInvitations = useCallback(function (companyId) {
    return rest.get("/companies/" + companyId + "/invitations")
      .then(function (response) { setSentInvitations(response.data.invitations || []); })
      .catch(function () { setSentInvitations([]); });
  }, []);

  var loadCompany = useCallback(function () {
    return rest.get("/companies/mine")
      .then(function (response) {
        var loaded = response.data.company || null;
        setCompany(loaded);
        setState("success");
        if (loaded) {
          loadMembers();
          if (loaded.isAdmin) loadSentInvitations(loaded.id);
        }
      })
      .catch(function () { setState("error"); });
  }, [loadMembers, loadSentInvitations]);

  useEffect(function () { loadCompany(); loadCompanies(); }, [loadCompany, loadCompanies]);
  useEffect(function () { refreshTeams(); }, []);

  var trimmedName = name.trim();

  function createCompany(event) {
    event.preventDefault();
    if (!trimmedName || creating) return;
    setCreating(true);
    rest.post("/companies", { name: trimmedName })
      .then(function (response) {
        setCompany(response.data.company);
        setName("");
        setSearchParams({});
        loadCompanies();
        clearTeams(); refreshTeams();
        loadMembers();
      })
      .catch(function (error) {
        showSnackbar(errorMessage(error, t("people.errors.create", "Не удалось создать компанию")), "error");
      })
      .finally(function () { setCreating(false); });
  }

  function revokeInvitation(invitation) {
    rest.delete("/companies/" + company.id + "/invitations/" + invitation.id)
      .then(function () { loadSentInvitations(company.id); })
      .catch(function (error) {
        showSnackbar(errorMessage(error, t("people.invitations.errors.revoke", "Не удалось отозвать приглашение")), "error");
      });
  }

  function resolveIncoming(invitation, accept) {
    var action = accept ? acceptCompanyInvitation : declineCompanyInvitation;
    action(invitation.id)
      .then(function () {
        if (accept) {
          setSearchParams({});
          refreshTeams();
          loadCompanies();
          setState("loading");
          loadCompany();
        }
      })
      .catch(function (error) {
        showSnackbar(errorMessage(error, t("people.invitations.errors.resolve", "Не удалось обработать приглашение")), "error");
        refreshCompanyInvitations();
        if (accept) loadCompany();
      });
  }

  function selectCompany(id) {
    if (!id) return;
    if (id === company.id) { closeTeam(); return; }
    setState("loading");
    rest.post("/companies/mine/selection", { companyId: id }).then(function () {
      setSearchParams({});
      setMembers([]);
      setSentInvitations([]);
      clearTeams(); refreshTeams();
      loadCompany();
    }).catch(function (error) {
      showSnackbar(errorMessage(error, t("people.errors.switchCompany", "Не удалось переключить компанию")), "error");
      loadCompany();
    });
  }

  var incomingCards = incoming.length ? <ul className="mb-6 space-y-2">
    {incoming.map(function (invitation) {
      return <li key={invitation.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 dark:border-indigo-500/30 dark:bg-indigo-950/20">
        <span className="min-w-0 flex-1 text-sm text-slate-800 dark:text-slate-100">
          {t("people.invitations.incoming", "{{name}} приглашает вас в компанию «{{company}}»", { name: invitation.inviterName || t("people.invitations.someone", "Коллега"), company: invitation.companyName })}
        </span>
        <Button rounded="xl" variant="secondary" onClick={function () { resolveIncoming(invitation, false); }}>{t("people.invitations.decline", "Отклонить")}</Button>
        <Button rounded="xl" onClick={function () { resolveIncoming(invitation, true); }}>{t("people.invitations.accept", "Принять")}</Button>
      </li>;
    })}
  </ul> : null;

  var filtered = useMemo(function () {
    var needle = query.trim().toLowerCase();
    return members.filter(function (member) {
      if (noSeatOnly && member.hasSeat) return false;
      if (!needle) return true;
      return (displayName(member) + " " + (member.email || "")).toLowerCase().indexOf(needle) !== -1;
    });
  }, [members, query, noSeatOnly]);

  if (state === "loading") {
    return <div className="flex h-full min-h-0 items-center justify-center px-6 text-sm text-slate-500 dark:text-slate-400">{t("people.states.loading", "Загрузка…")}</div>;
  }

  if (state === "error") {
    return <div className="flex h-full min-h-0 items-center justify-center px-6 text-center">
      <div>
        <p className="text-sm text-slate-500 dark:text-slate-400">{t("people.states.error", "Не удалось загрузить раздел")}</p>
        <Button className="mt-4" rounded="xl" variant="secondary" onClick={function () { setState("loading"); loadCompany(); }}>{t("people.states.retry", "Повторить")}</Button>
      </div>
    </div>;
  }

  if (!company && section === "subscription") {
    return <main className="h-full min-h-0 overflow-y-auto px-6 py-6 sm:px-9">
      <div className="mx-auto w-full max-w-[860px]">
        <BackLink label={t("people.create.title", "Создайте компанию")} onClick={function () { openSection(""); }} />
        <SubscriptionSection />
      </div>
    </main>;
  }

  if (!company) {
    return <div className="flex h-full min-h-0 flex-col items-center justify-center px-6">
      <div className="w-full max-w-md">{incomingCards}</div>
      <form onSubmit={createCompany} className="w-full max-w-md text-center">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">{t("people.create.title", "Создайте компанию")}</h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{t("people.create.hint", "Компания объединяет людей, с которыми вы работаете. Пригласите коллег или создайте для них аккаунты — затем вы сможете добавлять их в проекты и групповые чаты.")}</p>
        <input
          type="text"
          aria-label={t("people.create.nameLabel", "Название компании")}
          placeholder={t("people.create.namePlaceholder", "Название компании")}
          maxLength={255}
          value={name}
          onChange={function (event) { setName(event.target.value); }}
          className="mt-6 min-h-10 w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 outline-none transition-colors duration-200 focus:ring-2 focus:ring-indigo-500 dark:border-gray-600 dark:bg-gray-900 dark:text-slate-300"
        />
        <Button className="mt-3 w-full justify-center" type="submit" rounded="xl" disabled={!trimmedName || creating}>{t("people.create.submit", "Создать компанию")}</Button>
      </form>
    </div>;
  }

  var isAdmin = company.isAdmin;

  return <div className="flex h-full min-h-0 flex-col md:flex-row">
    <aside className="flex shrink-0 flex-col gap-1 border-b border-slate-200/80 px-3 py-3 md:w-60 md:overflow-y-auto md:border-b-0 md:border-r md:py-4 dark:border-slate-700/60">
      <h2 className="px-2 py-1.5 text-sm font-medium text-slate-500 dark:text-slate-400">{t("navigation.leftMenu.sections.company", "Company")}</h2>
      <div className="mt-1 px-2 text-xs font-medium text-slate-500 md:mt-3 dark:text-slate-400">{t("people.nav.companies", "Компании")}</div>
      <div className="flex gap-1 overflow-x-auto md:flex-col md:overflow-x-visible">
        {(companies.length ? companies : [company]).map(function (item) {
          var active = item.id === company.id;
          return <button key={item.id} type="button" aria-current={active ? "true" : undefined} onClick={function () { selectCompany(item.id); }} className={"cursor-pointer flex min-w-0 shrink-0 items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm transition-colors md:w-full " + (active ? "bg-slate-100 font-medium text-slate-900 dark:bg-white/10 dark:text-white" : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/5")}>
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-300 text-xs text-slate-700 dark:bg-slate-600 dark:text-slate-100">{getInitials(item.name)}</span>
            <span className="max-w-40 truncate md:max-w-none md:flex-1">{item.name}</span>
          </button>;
        })}
      </div>
      <div className="mt-3 hidden items-center px-2 text-xs font-medium text-slate-500 md:flex dark:text-slate-400">
        <button type="button" onClick={openCatalog} className={"cursor-pointer flex-1 text-left " + (catalogOpen ? "text-slate-900 dark:text-white" : "hover:text-slate-700 dark:hover:text-slate-200")}>{t("people.teams.nav", "Команды")}</button>
        <button type="button" aria-label={t("people.teams.create.title", "Создать команду")} onClick={function () { setCreateTeamOpen(true); }} className="cursor-pointer rounded p-0.5 text-base leading-none text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10">+</button>
      </div>
      {teamsState.loaded && teamsState.teams.length === 0 ? <p className="hidden px-2 text-xs text-slate-400 md:block dark:text-slate-500">{t("people.teams.emptyList", "Команд пока нет")}</p> : null}
      {teamsState.teams.map(function (team) {
        return <button key={team.id} type="button" onClick={function () { openTeam(team.id); }} className={"cursor-pointer hidden items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm transition-colors md:flex " + (team.id === openTeamId ? "bg-slate-100 font-medium text-slate-900 dark:bg-white/10 dark:text-white" : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/5")}>
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-200 text-xs text-slate-700 dark:bg-slate-700 dark:text-slate-100">{getInitials(team.name)}</span>
          <span className="min-w-0 flex-1 truncate">{team.name}</span>
        </button>;
      })}
      {/* Место под персонажа агента (AgentDock) */}
      {agent ? <div className="mt-auto hidden h-36 shrink-0 md:block" aria-hidden="true" /> : null}
    </aside>

    <main className="min-w-0 flex-1 overflow-y-auto px-6 py-6 sm:px-9">
      <div className={"mx-auto w-full " + (isAdmin && openFormId ? "max-w-[1400px]" : "max-w-[860px]")}>
        {isAdmin && openFormId ? <FormEditor key={company.id} formId={openFormId} members={members} teams={teamsState.teams} companyName={company.name} onBack={openForms} onCreated={openForm} />
        : isAdmin && formsOpen ? <FormsCatalog companyId={company.id} companyName={company.name} onBack={closeTeam} onOpen={openForm} />
        : catalogOpen && !openTeamId ? <TeamsCatalog companyName={company.name} onBack={closeTeam} onOpen={openTeam} onCreate={function () { setCreateTeamOpen(true); }} /> : openTeamId ? <TeamPage companyName={company.name} onBack={closeTeam} teamId={openTeamId} companyMembers={members} currentUserId={company.currentUserId} onGone={closeTeam} /> : <>
        {section === "" || (section === "integrations" && !isAdmin) ? <CompanyOverview
          company={company}
          members={members}
          teams={teamsState.teams}
          incoming={incomingCards}
          onOpenSection={openSection}
          onOpenMember={setSelected}
          onOpenCatalog={openCatalog}
          onOpenTeam={openTeam}
          onCreateTeam={function () { setCreateTeamOpen(true); }}
          onOpenForms={openForms}
          onInvite={function () { setInviteOpen(true); }}
          onOpenSubscription={function () { openSection("subscription"); }}
          onRenamed={function () { loadCompany(); loadCompanies(); }}
        /> : <>
        <BackLink onClick={function () { openSection(""); }} />
        {section === "subscription" ? null : <div className="mt-3 flex flex-wrap items-center gap-3">
          <h1 className="min-w-0 flex-1 truncate text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">{section === "integrations" ? t("people.tabs.integrations", "Интеграции") : t("people.members.pageTitle", "Участники компании")}</h1>
        </div>}

        {section === "subscription" ? <SubscriptionSection /> : section === "integrations" ? <IntegrationsPanel company={company} onChanged={loadCompany} /> : <>

        <div className="mt-4 flex flex-wrap items-center gap-4">
          <SearchField value={query} onChange={setQuery} placeholder={t("people.members.search", "Поиск по людям")} />
          {isAdmin && company.seats ? <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-500 dark:text-slate-400"><input className="cursor-pointer" type="checkbox" checked={noSeatOnly} onChange={function (event) { setNoSeatOnly(event.target.checked); }} />{t("people.members.noSeatOnly", "Без места")}</label> : null}
        </div>

        <div className="mt-6 flex items-center gap-3">
          <h2 className="min-w-0 flex-1 text-base font-semibold text-slate-900 dark:text-white">{t("people.members.totalMembers", "Всего участников")}{membersState === "success" ? ": " + members.length : ""}</h2>
          {isAdmin ? <Button rounded="xl" onClick={function () { setInviteOpen(true); }}><UserPlusIcon className="h-4 w-4" aria-hidden="true" />{t("people.invite.button", "Добавить участника")}</Button> : null}
        </div>

        {membersState === "loading" ? <p className="mt-6 text-sm text-slate-500 dark:text-slate-400">{t("people.states.loading", "Загрузка…")}</p> : null}
        {membersState === "error" ? <p className="mt-6 text-sm text-rose-600 dark:text-rose-300">{t("people.members.error", "Не удалось загрузить участников")}</p> : null}
        {membersState === "success" ? <ul className="mt-3 divide-y divide-slate-200/80 rounded-2xl border border-slate-200/80 bg-white/80 dark:divide-white/10 dark:border-slate-700/60 dark:bg-slate-800/60">
          {filtered.length === 0 ? <li className="px-4 py-6 text-center text-sm text-slate-500 dark:text-slate-400">{t("people.members.empty", "Никого не найдено")}</li> : null}
          {filtered.map(function (member) {
            var subtitle = [member.position].concat((member.teams || []).map(function (team) { return team.name; })).filter(Boolean).join(" · ") || member.email;
            return <li key={member.id}>
              <button type="button" onClick={function () { setSelected(member); }} className="cursor-pointer flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-white/5">
              <Avatar src={member.userPic} alt={displayName(member)} fallback={getInitials(displayName(member))} size={36} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-slate-900 dark:text-slate-100">{displayName(member)}</span>
                <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{subtitle}</span>
              </span>
              {member.isOwner ? <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">{t("people.members.owner", "Владелец")}</span> : null}
              {member.isAdmin ? <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300">{t("people.members.admin", "Админ")}</span> : null}
              {isAdmin && member.hasSeat ? <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">{t("people.members.seat", "Есть место")}</span> : null}
              </button>
            </li>;
          })}
        </ul> : null}

        {isAdmin && sentInvitations.length ? <div className="mt-6">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">{t("people.invitations.title", "Ожидают ответа")} · {sentInvitations.length}</h2>
          <ul className="mt-3 divide-y divide-slate-200/80 rounded-2xl border border-slate-200/80 bg-white/80 dark:divide-white/10 dark:border-slate-700/60 dark:bg-slate-800/60">
            {sentInvitations.map(function (invitation) {
              return <li key={invitation.id} className="flex items-center gap-3 px-4 py-2.5">
                <span className="min-w-0 flex-1 truncate text-sm text-slate-800 dark:text-slate-100">{invitation.email}</span>
                <Button rounded="xl" variant="secondary" onClick={function () { revokeInvitation(invitation); }}>{t("people.invitations.revoke", "Отозвать")}</Button>
              </li>;
            })}
          </ul>
        </div> : null}
        </>}
        </>}
        </>}
      </div>
    </main>
    {selected ? <MemberDialog
      company={company}
      member={selected}
      currentUserId={company.currentUserId}
      onClose={function () { setSelected(null); }}
      onChanged={function () { loadCompany(); }}
      onLeft={function () { setState("loading"); loadCompany(); loadCompanies(); clearTeams(); refreshTeams(); }}
      onOpenTeam={function (id) { setSelected(null); openTeam(id); }}
    /> : null}
    {createTeamOpen ? <CreateTeamDialog
      members={members}
      currentUserId={company.currentUserId}
      onClose={function () { setCreateTeamOpen(false); }}
      onCreated={function (team) { openTeam(team.id); }}
    /> : null}
    {inviteOpen ? <InviteDialog
      companyId={company.id}
      onClose={function () { setInviteOpen(false); }}
      onChanged={function () { loadMembers(); loadSentInvitations(company.id); }}
    /> : null}
  </div>;
}
