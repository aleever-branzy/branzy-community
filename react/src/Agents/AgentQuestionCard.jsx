import React, { useState } from "react";
import { useTranslation } from "react-i18next";

// Вопросы агента (AskUserQuestion): варианты вместо сырого JSON. Ответ — {текст вопроса: выбранный label}.
const OTHER = "__other__";

export default function AgentQuestionCard({ agent, questions, error, onSubmit, onSkip }) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState({});
  const [custom, setCustom] = useState({});

  function toggle(qi, value, multi) {
    setPicked(function (prev) {
      const cur = prev[qi] || [];
      let next;
      if (multi) next = cur.indexOf(value) >= 0 ? cur.filter(function (v) { return v !== value; }) : cur.concat([value]);
      else next = [value];
      return Object.assign({}, prev, { [qi]: next });
    });
  }
  function answerFor(qi) {
    const list = (picked[qi] || []).map(function (v) { return v === OTHER ? (custom[qi] || "").trim() : v; }).filter(Boolean);
    return list.join(", ");
  }
  const ready = questions.every(function (q, qi) { return answerFor(qi); });

  function submit() {
    const answers = {};
    questions.forEach(function (q, qi) { answers[q.question] = answerFor(qi); });
    onSubmit(answers);
  }

  return (
    <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-4 text-sm text-slate-800 dark:border-indigo-500/40 dark:bg-slate-800 dark:text-slate-100">
      <div className="text-xs font-medium uppercase tracking-wide text-indigo-600 dark:text-indigo-300">{agent === "codex" ? t("agentCodexQuestionTitle", "Codex asks") : t("agentQuestionTitle", "Claude asks")}</div>
      {questions.map(function (q, qi) {
        const multi = !!q.multiSelect;
        const sel = picked[qi] || [];
        const options = (q.options || []).concat([{ label: OTHER, other: true }]);
        return (
          <fieldset key={qi} className="mt-3 min-w-0">
            {q.header ? <span className="mr-2 rounded bg-indigo-100 px-1.5 py-0.5 text-xs font-medium text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-200">{q.header}</span> : null}
            <legend className="mt-1 block whitespace-pre-wrap break-words font-medium">{q.question}</legend>
            <div className="mt-2 space-y-1.5">
              {options.map(function (o) {
                const on = sel.indexOf(o.label) >= 0;
                return (
                  <label key={o.label} className={"flex cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 " + (on ? "border-indigo-500 bg-white dark:bg-slate-900" : "border-slate-200 bg-white/60 hover:bg-white dark:border-slate-700 dark:bg-slate-900/40")}>
                    <input type={multi ? "checkbox" : "radio"} name={"q" + qi} checked={on} onChange={function () { toggle(qi, o.label, multi); }} className="mt-1" />
                    <span className="min-w-0 flex-1">
                      <span className="block break-words">{o.other ? t("agentQuestionOther", "Other…") : o.label}</span>
                      {o.description ? <span className="block break-words text-xs text-slate-500 dark:text-slate-400">{o.description}</span> : null}
                      {o.other && on ? <input autoFocus value={custom[qi] || ""} onChange={function (e) { const v = e.target.value; setCustom(function (c) { return Object.assign({}, c, { [qi]: v }); }); }} placeholder={t("agentQuestionOtherPlaceholder", "Your answer")} className="mt-1.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-sm dark:border-slate-600 dark:bg-slate-900" /> : null}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        );
      })}
      <div className="mt-3 flex gap-2">
        <button type="button" disabled={!ready} onClick={submit} className="rounded-lg bg-indigo-600 px-3 py-1.5 text-white hover:bg-indigo-700 disabled:opacity-50">{t("agentQuestionSend", "Answer")}</button>
        <button type="button" onClick={onSkip} className="rounded-lg border border-slate-300 px-3 py-1.5 dark:border-slate-600">{t("agentQuestionSkip", "Skip")}</button>
      </div>
      {error ? <div role="alert" className="mt-2 text-red-600">{error}</div> : null}
    </div>
  );
}
