import React, { useState } from "react";
import { useTranslation } from "react-i18next";

import rest from "../http/axios";
import Button from "../Components/Button";
import { FIELD } from "../Project/Task/Approval/RouteStages";
import { isAnswered, requestErrorText, visibleQuestions } from "./requestsData";

const INPUT = FIELD + " w-full px-3 py-2";

/**
 * Заполнение по дереву: следующий вопрос появляется после выбора варианта.
 * Без requestId создаёт черновик и отправляет; submit=false — только сохраняет ответы.
 */
export default function RequestFill({ formId, requestId, questions, initialValues, submit = true, onDone }) {
  const { t } = useTranslation();
  const [values, setValues] = useState(initialValues || {});
  // Черновик уже создан, а отправка не прошла — повторяем с ним же.
  const [draftId, setDraftId] = useState(requestId || null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const shown = visibleQuestions(questions, values);
  const complete = shown.every(function (item) { return isAnswered(item.question, values[item.question.id]); });

  async function send(event) {
    event.preventDefault();
    if (!complete || busy) return;
    setBusy(true);
    setError("");
    const answers = Object.fromEntries(shown.map(function (item) { return [item.question.id, values[item.question.id]]; }));
    try {
      let id = draftId;
      if (id) {
        await rest.post(`/requests/${id}`, { answers });
      } else {
        const response = await rest.post("/requests", { formId, answers });
        id = response.data.request.id;
        setDraftId(id);
      }
      if (submit) await rest.post(`/requests/${id}/submit`);
      onDone(id);
    } catch (failure) {
      setError(requestErrorText(t, failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={send} className="space-y-4">
      {shown.map(function ({ question, depth }) {
        const value = values[question.id] ?? "";
        const set = function (next) { setValues(function (current) { return { ...current, [question.id]: next }; }); };
        return (
          <label key={question.id} className="block" style={{ marginLeft: Math.min(depth, 4) * 20 }}>
            <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">{question.label}</span>
            {question.type === "select" ? (
              <select value={value} onChange={function (event) { set(event.target.value); }} className={INPUT + " cursor-pointer"}>
                <option value="" disabled>{t("requestForms.choose", "Choose…")}</option>
                {question.options.map(function (option) { return <option key={option.name} value={option.name}>{option.name}</option>; })}
              </select>
            ) : question.type === "text" ? (
              <textarea value={value} rows={3} maxLength={2000} onChange={function (event) { set(event.target.value); }} className={INPUT + " resize-y"} />
            ) : (
              <input type="number" step="1" inputMode="numeric" value={value} onChange={function (event) { set(event.target.value); }} className={INPUT} />
            )}
          </label>
        );
      })}
      {error ? <p role="alert" className="text-sm text-rose-600 dark:text-rose-300">{error}</p> : null}
      <Button type="submit" rounded="xl" disabled={!complete || busy}>
        {submit ? t("requestForms.submit", "Send request") : t("requestForms.saveAnswers", "Save answers")}
      </Button>
    </form>
  );
}
