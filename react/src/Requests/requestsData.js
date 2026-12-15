import { useCallback, useEffect, useRef, useState } from "react";

import rest from "../http/axios";
import useSocketEvent from "../socket/useSocketEvent";
import { extractErrorText, isPaywallError } from "../utils/errorText";

/** Отвеченные вопросы по выбранному пути дерева, сверху вниз. */
export function answeredPath(questions) {
  return (questions || []).flatMap(function (question) {
    if (question.value === null || question.value === undefined || question.value === "") return [];
    const option = (question.options || []).find(function (item) { return item.name === question.value; });
    return [question].concat(answeredPath(option?.questions));
  });
}

/** Значения всех отвеченных вопросов: {id: value}. */
export function valuesOf(questions) {
  return Object.fromEntries(answeredPath(questions).map(function (question) { return [question.id, question.value]; }));
}

/** Вопросы, которые видны при этих ответах: ветка открывается выбором варианта. */
export function visibleQuestions(questions, values, depth = 0) {
  return (questions || []).flatMap(function (question) {
    const option = (question.options || []).find(function (item) { return item.name === values[question.id]; });
    return [{ question, depth }].concat(visibleQuestions(option?.questions, values, depth + 1));
  });
}

export function isAnswered(question, value) {
  if (value === null || value === undefined || value === "") return false;
  if (question.type === "text") return String(value).trim() !== "";
  return question.type === "number" ? Number.isInteger(Number(value)) : question.options.some(function (option) { return option.name === value; });
}

/** Загрузка с сервера; перечитывается по сокету `approval_changed`. */
export function useServerData(url) {
  const [state, setState] = useState({ url: null, data: null, error: null });
  const requestRef = useRef(0);
  const reload = useCallback(function () {
    if (!url) return;
    const requestId = ++requestRef.current;
    rest.get(url)
      .then(function (response) { if (requestId === requestRef.current) setState({ url, data: response.data, error: null }); })
      .catch(function (error) { if (requestId === requestRef.current) setState({ url, data: null, error }); });
  }, [url]);
  useEffect(function () { reload(); }, [reload]);
  useSocketEvent("approval_changed", reload);
  const current = state.url === url;
  return { data: current ? state.data : null, error: current ? state.error : null, reload };
}

const ERROR_TEXTS = {
  form_unavailable: "This request is no longer accepted.",
  form_broken: "The request is set up incorrectly. Company admins have been notified.",
  answer_required: "Answer all the questions.",
  bad_answer: "The request has changed. Check your answers.",
  not_editable: "This request can't be changed any more.",
  not_submittable: "This request has already been sent.",
  not_found: "The request is not available.",
};

/** Текст ошибки; "" — пейволл уже показан общим перехватчиком. */
export function requestErrorText(t, error) {
  if (isPaywallError(error)) return "";
  const code = error?.response?.data?.error || extractErrorText(error, "");
  return ERROR_TEXTS[code]
    ? t(`requestForms.requestErrors.${code}`, ERROR_TEXTS[code])
    : t("requestForms.errors.generic", "Something went wrong. Try again.");
}
