import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Background, Controls, Handle, Position, ReactFlow, ReactFlowProvider, useReactFlow } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { MdAccountTree, MdAdd, MdClose } from "react-icons/md";

import { FIELD } from "../../Project/Task/Approval/RouteStages";
import { MAX_DEPTH, MAX_QUESTIONS, countQuestions, newOption, newQuestion, questionProblem } from "./formsData";

// Высоты строк заданы жёстко: по ним считается раскладка дерева.
const WIDTH = 320;
const PADDING = 12;
const LABEL_ROW = 40;
const TYPE_ROW = 36;
const OPTION_ROW = 40;
const ADD_ROW = 32;
const NUMBER_ROW = 32;
const GAP_X = 90;
const GAP_Y = 28;
const START = { width: 190, height: 92 };

const INPUT = FIELD + " nodrag h-8 min-w-0 px-2.5 py-1";
const ICON = "nodrag cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:cursor-default disabled:opacity-30 dark:hover:bg-slate-800";
const HANDLE = "!h-2.5 !w-2.5 !border-0 !bg-indigo-400";

const TreeContext = createContext(null);

function nodeHeight(question) {
  const body = question.type === "select" ? question.options.length * OPTION_ROW + ADD_ROW : NUMBER_ROW;
  return PADDING * 2 + LABEL_ROW + TYPE_ROW + body + 2;
}

/** Замена вопроса с этим id в дереве; change вернул null — вопрос убирается вместе с веткой. */
function mapTree(questions, id, change) {
  return questions.flatMap(function (question) {
    if (question.id === id) {
      const next = change(question);
      return next ? [next] : [];
    }
    return [{
      ...question,
      options: question.options.map(function (option) {
        return { ...option, questions: mapTree(option.questions, id, change) };
      }),
    }];
  });
}

/** Узлы и связи слева направо: следующий уровень — вопросы вариантов сверху вниз. */
function layout(questions) {
  const nodes = [];
  const edges = [];

  function place(question, x, y, depth, source, sourceHandle) {
    const height = nodeHeight(question);
    nodes.push({ id: question.id, type: "question", position: { x, y }, width: WIDTH, height, data: { question, depth } });
    edges.push({ id: `${source}-${sourceHandle}-${question.id}`, source, sourceHandle, target: question.id });
    let childY = y;
    if (question.type === "select") {
      question.options.forEach(function (option) {
        option.questions.forEach(function (child) {
          childY += place(child, x + WIDTH + GAP_X, childY, depth + 1, question.id, option.key) + GAP_Y;
        });
      });
    }
    return Math.max(height, childY - y - GAP_Y);
  }

  let y = 0;
  questions.forEach(function (question) {
    y += place(question, START.width + GAP_X, y, 1, "start", "root") + GAP_Y;
  });
  nodes.push({ id: "start", type: "start", position: { x: 0, y: 0 }, width: START.width, height: START.height, data: {} });
  return { nodes, edges };
}

/** Удаление ветки с вопросами — вторым нажатием. */
function RemoveButton({ label, confirmNeeded, onRemove, disabled }) {
  const [armed, setArmed] = useState(false);
  const { t } = useTranslation();
  useEffect(function () {
    if (!armed) return undefined;
    const timer = setTimeout(function () { setArmed(false); }, 4000);
    return function () { clearTimeout(timer); };
  }, [armed]);
  const title = armed ? t("requestForms.confirmDelete", "Delete? Click again") : label;
  return (
    <button type="button" disabled={disabled} title={title} aria-label={title}
      className={ICON + (armed ? " !bg-rose-100 !text-rose-600 dark:!bg-rose-950/40" : "")}
      onClick={function () { if (confirmNeeded && !armed) setArmed(true); else onRemove(); }}>
      <MdClose className="h-4 w-4" />
    </button>
  );
}

function StartNode() {
  const { t } = useTranslation();
  const tree = useContext(TreeContext);
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-2 rounded-2xl border border-indigo-300 bg-indigo-50 px-3 dark:border-indigo-500/60 dark:bg-slate-800">
      <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">{t("requestForms.start", "Start")}</span>
      <button type="button" disabled={tree.full} onClick={function () { tree.addRoot(); }}
        className="nodrag inline-flex cursor-pointer items-center gap-1 text-sm text-indigo-600 disabled:opacity-40 dark:text-indigo-300">
        <MdAdd className="h-4 w-4" /> {t("requestForms.newQuestion", "New question")}
      </button>
      <Handle type="source" id="root" position={Position.Right} isConnectable={false} className={HANDLE} />
    </div>
  );
}

function QuestionNode({ data }) {
  const { t } = useTranslation();
  const tree = useContext(TreeContext);
  const { question, depth } = data;
  const isList = question.type === "select";
  const problem = questionProblem(question);
  const hasBranches = question.options.some(function (option) { return option.questions.length > 0; });

  function patch(value) {
    tree.change(question.id, function (current) { return { ...current, ...value(current) }; });
  }

  function setOption(key, value) {
    patch(function (current) {
      return { options: current.options.map(function (option) { return option.key === key ? { ...option, ...value(option) } : option; }) };
    });
  }

  function typeButton(type, label) {
    const active = question.type === type;
    return (
      <button type="button" aria-pressed={active} onClick={function () { patch(function () { return { type }; }); }}
        className={"nodrag cursor-pointer rounded-full border px-3 py-1 text-xs " + (active
          ? "border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-500/60 dark:bg-slate-800 dark:text-indigo-300"
          : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800")}>
        {label}
      </button>
    );
  }

  return (
    <div className={"h-full w-full rounded-2xl border bg-white shadow-sm dark:bg-slate-900 " +
      (problem ? "border-rose-300 dark:border-rose-700/70" : "border-slate-200 dark:border-slate-700")}
      style={{ padding: PADDING }}>
      <Handle type="target" position={Position.Left} isConnectable={false} className={HANDLE} style={{ top: PADDING + 16 }} />
      <div className="flex items-start gap-1" style={{ height: LABEL_ROW }}>
        <input value={question.label} maxLength={200} data-question={question.id} className={INPUT + " flex-1 font-medium"}
          placeholder={t("requestForms.questionText", "Question")} aria-label={t("requestForms.questionText", "Question")}
          onChange={function (event) { const label = event.target.value; patch(function () { return { label }; }); }} />
        <RemoveButton label={t("requestForms.delete", "Delete")} confirmNeeded={hasBranches}
          onRemove={function () { tree.change(question.id, function () { return null; }); }} />
      </div>
      <div className="flex items-center gap-2" style={{ height: TYPE_ROW }}>
        {typeButton("select", t("requestForms.types.list", "List"))}
        {typeButton("number", t("requestForms.types.number", "Number"))}
        {typeButton("text", t("requestForms.types.text", "Text"))}
      </div>
      {isList ? (
        <>
          {question.options.map(function (option) {
            const followUp = t("requestForms.followUp", "Add a follow-up question");
            return (
              <div key={option.key} className="relative flex items-center gap-1" style={{ height: OPTION_ROW }}>
                <input value={option.name} maxLength={100} className={INPUT + " flex-1"}
                  placeholder={t("requestForms.optionName", "Option name")}
                  onChange={function (event) { const name = event.target.value; setOption(option.key, function () { return { name }; }); }} />
                <button type="button" title={followUp} aria-label={followUp} disabled={tree.full || depth >= MAX_DEPTH} className={ICON}
                  onClick={function () { tree.addFollowUp(question.id, option.key); }}>
                  <MdAccountTree className="h-4 w-4" />
                </button>
                <RemoveButton label={t("requestForms.removeOption", "Remove option")} confirmNeeded={option.questions.length > 0}
                  disabled={question.options.length === 1}
                  onRemove={function () {
                    patch(function (current) { return { options: current.options.filter(function (item) { return item.key !== option.key; }) }; });
                  }} />
                <Handle type="source" id={option.key} position={Position.Right} isConnectable={false}
                  className={HANDLE + (option.questions.length ? "" : " !opacity-0")} style={{ right: -PADDING - 1 }} />
              </div>
            );
          })}
          <button type="button" onClick={function () { patch(function (current) { return { options: current.options.concat(newOption()) }; }); }}
            className="nodrag inline-flex cursor-pointer items-center gap-1 text-sm text-indigo-600 dark:text-indigo-300" style={{ height: ADD_ROW }}>
            <MdAdd className="h-4 w-4" /> {t("requestForms.addOption", "Add option")}
          </button>
        </>
      ) : (
        <p className="flex items-center text-sm text-slate-500 dark:text-slate-400" style={{ height: NUMBER_ROW }}>
          {question.type === "text"
            ? t("requestForms.textHint", "The answer is free text.")
            : t("requestForms.numberHint", "The answer is a whole number.")}
        </p>
      )}
    </div>
  );
}

const NODE_TYPES = { start: StartNode, question: QuestionNode };

function useDarkTheme() {
  const root = document.documentElement;
  const [dark, setDark] = useState(root.classList.contains("dark"));
  useEffect(function () {
    const observer = new MutationObserver(function () { setDark(root.classList.contains("dark")); });
    observer.observe(root, { attributes: true, attributeFilter: ["class"] });
    return function () { observer.disconnect(); };
  }, [root]);
  return dark;
}

function Canvas({ questions, onChange }) {
  const graph = useMemo(function () { return layout(questions); }, [questions]);
  const edges = graph.edges;
  // Узлы пересобираются на каждую правку. Без measured библиотека забывает, где
  // у узла точки связей, и линии пропадают.
  const [measured, setMeasured] = useState({});
  const nodes = useMemo(function () {
    return graph.nodes.map(function (node) { return measured[node.id] ? { ...node, measured: measured[node.id] } : node; });
  }, [graph, measured]);
  const onNodesChange = useCallback(function (changes) {
    const sizes = changes.filter(function (item) { return item.type === "dimensions" && item.dimensions; });
    if (!sizes.length) return;
    setMeasured(function (current) {
      const next = { ...current };
      sizes.forEach(function (item) { next[item.id] = item.dimensions; });
      return next;
    });
  }, []);
  const flow = useReactFlow();
  const dark = useDarkTheme();
  const wrapper = useRef(null);
  const [added, setAdded] = useState(null);

  // Новый вопрос может появиться за краем: переезжаем к нему и ставим курсор.
  useEffect(function () {
    if (!added) return undefined;
    const node = nodes.find(function (item) { return item.id === added; });
    if (!node) return undefined;
    flow.setCenter(node.position.x + WIDTH / 2, node.position.y + node.height / 2, { zoom: flow.getZoom(), duration: 300 });
    const timer = setTimeout(function () {
      wrapper.current?.querySelector(`input[data-question="${added}"]`)?.focus({ preventScroll: true });
      setAdded(null);
    }, 350);
    return function () { clearTimeout(timer); };
  }, [added, nodes, flow]);

  const tree = {
    full: countQuestions(questions) >= MAX_QUESTIONS,
    change: function (id, change) { onChange(function (current) { return mapTree(current, id, change); }); },
    addRoot: function () {
      const question = newQuestion();
      onChange(function (current) { return current.concat(question); });
      setAdded(question.id);
    },
    addFollowUp: function (id, optionKey) {
      const question = newQuestion();
      onChange(function (current) {
        return mapTree(current, id, function (parent) {
          return {
            ...parent,
            options: parent.options.map(function (option) {
              return option.key === optionKey ? { ...option, questions: option.questions.concat(question) } : option;
            }),
          };
        });
      });
      setAdded(question.id);
    },
  };

  return (
    <TreeContext.Provider value={tree}>
      <div ref={wrapper} className="h-[65vh] min-h-[420px] overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-700/60">
        {/* Библиотека берёт цвета из color-scheme, а тема у нас переключается классом. */}
        <ReactFlow nodes={nodes} edges={edges} onNodesChange={onNodesChange} nodeTypes={NODE_TYPES} style={{ colorScheme: dark ? "dark" : "light" }}
          nodesDraggable={false} nodesConnectable={false} nodesFocusable={false} edgesFocusable={false}
          deleteKeyCode={null} zoomOnDoubleClick={false} minZoom={0.2} maxZoom={1.5}
          fitView fitViewOptions={{ maxZoom: 1, padding: 0.15 }} panOnScroll>
          <Background />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>
    </TreeContext.Provider>
  );
}

/** Дерево решений на холсте. onChange получает функцию от прошлых вопросов. */
export default function TreeCanvas(props) {
  return <ReactFlowProvider><Canvas {...props} /></ReactFlowProvider>;
}
