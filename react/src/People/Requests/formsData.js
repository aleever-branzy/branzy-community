import { extractErrorText, isPaywallError } from "../../utils/errorText";

export const MAX_QUESTIONS = 200;
export const MAX_DEPTH = 10;
const QUESTION_TYPES = ["select", "number", "text"];

function newId() {
  return Math.random().toString(36).slice(2, 14);
}

export function newOption(name = "") {
  return { key: newId(), name, questions: [] };
}

/** id придумываем на клиенте: он не меняется при сохранении, и узел холста не пересоздаётся. */
export function newQuestion() {
  return { id: newId(), type: "select", label: "", options: [newOption(), newOption()] };
}

export function isTreeQuestion(question) {
  return QUESTION_TYPES.includes(question.type);
}

export function questionFromForm(question) {
  return {
    id: question.id,
    type: QUESTION_TYPES.includes(question.type) ? question.type : "select",
    label: question.label || "",
    options: (question.options || []).map(function (option) {
      // Формы, заведённые до дерева, хранят варианты строками.
      const item = typeof option === "string" ? { name: option } : option;
      return { key: newId(), name: item.name || "", questions: (item.questions || []).filter(isTreeQuestion).map(questionFromForm) };
    }),
  };
}

export function questionPayload(question) {
  const body = { id: question.id, type: question.type, label: question.label.trim() };
  if (question.type === "select") {
    body.options = question.options.map(function (option) {
      return { name: option.name.trim(), questions: option.questions.map(questionPayload) };
    });
  }
  return body;
}

/** Что не так с самим вопросом (без вложенных): "label", "options" или "". */
export function questionProblem(question) {
  if (!question.label.trim()) return "bad_label";
  if (question.type !== "select") return "";
  const names = question.options.map(function (option) { return option.name.trim().toLowerCase(); });
  return !names.length || names.some(function (name) { return !name; }) || new Set(names).size !== names.length
    ? "bad_options" : "";
}

/** Первая проблема во всём дереве — кодом ошибки. */
export function treeProblem(questions) {
  for (const question of questions) {
    const own = questionProblem(question);
    if (own) return own;
    if (question.type !== "select") continue;
    for (const option of question.options) {
      const inner = treeProblem(option.questions);
      if (inner) return inner;
    }
  }
  return "";
}

export function countQuestions(questions) {
  return questions.reduce(function (sum, question) {
    if (question.type !== "select") return sum + 1;
    return sum + 1 + question.options.reduce(function (inner, option) { return inner + countQuestions(option.questions); }, 0);
  }, 0);
}

// Коды ошибок сервера, которые администратор может исправить.
const ERROR_TEXTS = {
  bad_term: "Choose another term.",
  bad_name: "Enter the request name.",
  bad_description: "The description is too long.",
  bad_project: "Choose a project for the tasks.",
  bad_column: "Choose another column.",
  project_access_denied: "You can't create tasks in this project.",
  access_denied: "Only company admins can change requests.",
  bad_label: "Every question needs a text.",
  bad_options: "Fill in the options: no empty or repeated ones.",
  bad_questions: "Check the questions.",
  no_questions: "Add at least one question.",
  too_deep: "The tree is too deep.",
  no_executors: "Choose who will do the task.",
  unknown_user: "Someone in the request settings is no longer in the company.",
  unknown_team: "One of the teams no longer exists.",
  bad_responsible: "The responsible person must be one of the assignees.",
  too_many_executors: "Too many assignees.",
  too_many_members: "Too many people in one stage.",
  too_many_forms: "The company has too many requests.",
  not_found: "The request is no longer available.",
};

export function codeText(t, code) {
  return ERROR_TEXTS[code]
    ? t(`requestForms.errors.${code}`, ERROR_TEXTS[code])
    : t("requestForms.errors.generic", "Something went wrong. Try again.");
}

/** Текст ошибки; "" — пейволл уже показан общим перехватчиком. */
export function formErrorText(t, error) {
  if (isPaywallError(error)) return "";
  return codeText(t, error?.response?.data?.error || extractErrorText(error, ""));
}
