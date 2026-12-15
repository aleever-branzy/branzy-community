import React from "react";
import { useTranslation } from "react-i18next";
import {
  HOME_WELCOME_MESSAGES,
  HOME_WELCOME_PROJECTS,
  HOME_WELCOME_TASKS,
} from "./homeWelcomeMocks";
import ChatListItem from "../Messenger/ChatListItem";
import ProjectListCard from "../ProjectList/ProjectListCard";

function SectionTitle(props) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
        {props.children}
      </h2>
      {props.note ? (
        <span className="text-xs font-medium text-slate-500 dark:text-slate-500">
          {props.note}
        </span>
      ) : null}
    </div>
  );
}

function HomeWelcomeTaskRow(props) {
  var item = props.item;

  return (
    <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
      <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-sm font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
        {String(item.name || "")
          .slice(0, 1)
          .toUpperCase() || "T"}
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
          {item.name}
        </div>
        <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {item.projectName}
        </div>
      </div>
      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
        {item.status}
      </span>
    </div>
  );
}

export default function HomeWelcome() {
  var t = useTranslation().t;

  return (
    <div className="min-h-dvh w-full bg-slate-50 text-gray-900 dark:bg-gray-900 dark:text-slate-300">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-4 py-8 sm:px-6 lg:px-8">
        <section>
          <SectionTitle note="3 проекта">
            {t("home.homeWelcome.sections.topProjects", "My projects")}
          </SectionTitle>
          <div className="grid grid-cols-1 gap-0 lg:grid-cols-3">
            {HOME_WELCOME_PROJECTS.map(function (item) {
              return (
                <ProjectListCard
                  key={item.id}
                  item={item}
                  acceptInviteEvent={function () {}}
                  declineInviteEvent={function () {}}
                />
              );
            })}
          </div>
        </section>

        <section>
          <SectionTitle note="4 диалога">
            {t("home.homeWelcome.sections.unreadChats", "Messages")}
          </SectionTitle>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {HOME_WELCOME_MESSAGES.map(function (item) {
              return (
                <div
                  key={item.id}
                  className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"
                >
                  <ChatListItem
                    item={item}
                    onOpen={function () {}}
                    t={t}
                    isSelected={false}
                  />
                </div>
              );
            })}
          </div>
        </section>

        <section>
          <SectionTitle note="4 задачи">
            {t("home.homeWelcome.sections.recentTasks", "Recent tasks")}
          </SectionTitle>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {HOME_WELCOME_TASKS.map(function (item) {
              return <HomeWelcomeTaskRow key={item.id} item={item} />;
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
