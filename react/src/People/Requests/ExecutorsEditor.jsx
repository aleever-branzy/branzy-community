import React from "react";
import { useTranslation } from "react-i18next";

import ApproverPicker, { ApproverChip } from "../../Project/Task/Approval/ApproverPicker";
import { FIELD } from "../../Project/Task/Approval/RouteStages";

/** Кому достанется задача: люди и команды компании, по желанию — ответственный. */
export default function ExecutorsEditor({ value, people, teams, members, onChange }) {
  const { t } = useTranslation();
  const byId = new Map(people.map(function (user) { return [user.userId, user]; }));
  const inTeams = members
    .filter(function (member) { return (member.teams || []).some(function (team) { return value.teamIds.includes(team.id); }); })
    .map(function (member) { return member.id; });
  const candidates = Array.from(new Set(value.userIds.concat(inTeams)));

  function change(patch) {
    onChange({ ...value, ...patch });
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        {value.userIds.map(function (userId) {
          const user = byId.get(userId) || { userId, name: "—" };
          return <ApproverChip key={userId} user={user}
            onRemove={function () { change({ userIds: value.userIds.filter(function (id) { return id !== userId; }) }); }} />;
        })}
        <ApproverPicker label={t("requestForms.addAssignee", "Add person")} people={people} localOnly
          excludeUserIds={value.userIds}
          onPickUser={function (user) { change({ userIds: value.userIds.concat(user.userId) }); }} />
        {value.teamIds.map(function (teamId) {
          const team = teams.find(function (item) { return item.id === teamId; });
          return <ApproverChip key={"team-" + teamId} user={{ name: team?.name || "—" }}
            onRemove={function () { change({ teamIds: value.teamIds.filter(function (id) { return id !== teamId; }) }); }} />;
        })}
        {teams.length ? (
          // Тот же выбор, что и для людей: команда выступает строкой списка.
          <ApproverPicker label={t("requestForms.addTeam", "Add team")} placeholder={t("requestForms.addTeam", "Add team")} localOnly
            people={teams.map(function (team) { return { userId: team.id, name: team.name }; })}
            excludeUserIds={value.teamIds}
            onPickUser={function (team) { change({ teamIds: value.teamIds.concat(team.userId) }); }} />
        ) : null}
      </div>

      <label className="mt-3 flex flex-wrap items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
        {t("requestForms.responsible", "Responsible")}
        <select className={FIELD + " cursor-pointer py-1.5 pl-2 pr-8"}
          value={candidates.includes(value.responsibleUserId) ? value.responsibleUserId : ""}
          onChange={function (event) { change({ responsibleUserId: Number(event.target.value) || null }); }}>
          <option value="">{t("requestForms.noResponsible", "Not chosen")}</option>
          {candidates.map(function (userId) {
            return <option key={userId} value={userId}>{byId.get(userId)?.name || "—"}</option>;
          })}
        </select>
      </label>
    </div>
  );
}
