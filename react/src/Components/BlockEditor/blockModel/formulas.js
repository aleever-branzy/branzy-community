// Формулы в таблицах. Ячейка, текст которой начинается с «=», — формула; в документе
// хранится только исходник («=SUM(A1:A3)»), результат считается при показе.
// Чистые функции без DOM, портируются в native один-в-один.
//
// Поддерживается: числа, ссылки A1 (в т.ч. $A$1), диапазоны A1:B3, + - * / ^, % после числа,
// скобки, сравнения (= <> < > <= >=), строки в кавычках, функции SUM, AVERAGE (AVG), MIN, MAX,
// COUNT, ROUND, ABS, IF (и русские СУММ, СРЗНАЧ, МИН, МАКС, СЧЁТ, ОКРУГЛ, ЕСЛИ).
// Аргументы разделяются «,» или «;». Результат сравнения — TRUE/FALSE.
// Ошибки: #ERR! (синтаксис), #NAME?, #VALUE!, #DIV/0!, #NUM!, #CYCLE!.

import { plainText } from "./operations";

const FUNCTION_ALIASES = {
  SUM: "SUM", "СУММ": "SUM",
  AVERAGE: "AVERAGE", AVG: "AVERAGE", "СРЗНАЧ": "AVERAGE",
  MIN: "MIN", "МИН": "MIN",
  MAX: "MAX", "МАКС": "MAX",
  COUNT: "COUNT", "СЧЁТ": "COUNT", "СЧЕТ": "COUNT",
  ROUND: "ROUND", "ОКРУГЛ": "ROUND",
  ABS: "ABS",
  IF: "IF", "ЕСЛИ": "IF",
};

/** Справочник функций для подсказок при вводе формулы (имя + русские/короткие синонимы). */
export const FORMULA_HELP = [
  { key: "sum", name: "SUM", aliases: ["СУММ"] },
  { key: "average", name: "AVERAGE", aliases: ["AVG", "СРЗНАЧ"] },
  { key: "min", name: "MIN", aliases: ["МИН"] },
  { key: "max", name: "MAX", aliases: ["МАКС"] },
  { key: "count", name: "COUNT", aliases: ["СЧЁТ", "СЧЕТ"] },
  { key: "round", name: "ROUND", aliases: ["ОКРУГЛ"] },
  { key: "abs", name: "ABS", aliases: [] },
  { key: "if", name: "IF", aliases: ["ЕСЛИ"] },
];

function err(code) {
  return { error: code };
}

function isErr(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v) && typeof v.error === "string";
}

export function isFormulaText(text) {
  return typeof text === "string" && text.trim().charAt(0) === "=";
}

/** Номер колонки (0-based) -> буквы: 0 → A, 26 → AA. */
export function columnLabel(index) {
  let n = index + 1;
  let out = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function columnIndexFromLabel(label) {
  let n = 0;
  const up = label.toUpperCase();
  for (let i = 0; i < up.length; i++) n = n * 26 + (up.charCodeAt(i) - 64);
  return n - 1;
}

/**
 * Ссылки внутри текста формулы как прямоугольники ячеек {r1,c1,r2,c2} (0-based).
 * Нужны, чтобы подсвечивать в таблице то, на что ссылается редактируемая формула.
 */
export function extractFormulaRefs(text) {
  const out = [];
  if (!isFormulaText(text)) return out;
  const re = /(?<![\p{L}\p{N}_$])\$?([A-Za-z]{1,3})\$?(\d+)(?::\$?([A-Za-z]{1,3})\$?(\d+))?(?![\p{L}\p{N}_(])/gu;
  let m;
  while ((m = re.exec(text)) !== null) {
    const c1 = columnIndexFromLabel(m[1]);
    const r1 = Number(m[2]) - 1;
    const c2 = m[3] ? columnIndexFromLabel(m[3]) : c1;
    const r2 = m[4] ? Number(m[4]) - 1 : r1;
    out.push({ r1: Math.min(r1, r2), c1: Math.min(c1, c2), r2: Math.max(r1, r2), c2: Math.max(c1, c2) });
  }
  return out;
}

/** Текст ячейки -> число | null (пусто) | строка. Понимает «1 234,5» и «12%». */
export function parseCellNumber(text) {
  const t = String(text == null ? "" : text).replace(/[\s ]/g, "");
  if (t === "") return null;
  const pct = t.match(/^([-+]?(?:\d+(?:[.,]\d*)?|[.,]\d+))%$/);
  if (pct) return Number(pct[1].replace(",", ".")) / 100;
  if (/^[-+]?(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(t)) return Number(t.replace(",", "."));
  return String(text);
}

export function formatNumber(n) {
  if (!Number.isFinite(n)) return "#NUM!";
  if (Number.isInteger(n)) return String(n);
  return String(parseFloat(n.toPrecision(12)));
}

// ── разбор ──

const TOKEN_PATTERNS = [
  ["num", /(?:\d+(?:\.\d+)?|\.\d+)/y],
  ["str", /"(?:[^"]|"")*"/y],
  ["fn", /[\p{L}_][\p{L}\p{N}_]*(?=\s*\()/uy],
  ["ref", /\$?[A-Za-z]{1,3}\$?\d+(?![\p{L}\p{N}_(])/uy],
  ["op", /<>|<=|>=|[-+*/^%():,;<>=]/y],
];

function tokenize(src) {
  const tokens = [];
  let pos = 0;
  while (pos < src.length) {
    const ch = src[pos];
    if (ch === " " || ch === "\t" || ch === " ") { pos++; continue; }
    let matched = false;
    for (let i = 0; i < TOKEN_PATTERNS.length; i++) {
      const re = TOKEN_PATTERNS[i][1];
      re.lastIndex = pos;
      const m = re.exec(src);
      if (m) {
        tokens.push({ type: TOKEN_PATTERNS[i][0], text: m[0] });
        pos += m[0].length;
        matched = true;
        break;
      }
    }
    if (!matched) return null;
  }
  return tokens;
}

const COMPARISONS = ["=", "<>", "<", ">", "<=", ">="];

function parseRef(text) {
  const m = text.match(/^\$?([A-Za-z]{1,3})\$?(\d+)$/);
  return { c: columnIndexFromLabel(m[1]), r: Number(m[2]) - 1 };
}

/** @returns {object|null} AST или null при синтаксической ошибке */
function parseFormula(source) {
  const tokens = tokenize(source);
  if (!tokens || tokens.length === 0) return null;
  let i = 0;

  function peek() { return tokens[i]; }
  function isOp(text) { return tokens[i] && tokens[i].type === "op" && tokens[i].text === text; }

  function parseExpr() {
    let left = parseSum();
    while (left && tokens[i] && tokens[i].type === "op" && COMPARISONS.indexOf(tokens[i].text) !== -1) {
      const op = tokens[i++].text;
      const right = parseSum();
      if (!right) return null;
      left = { t: "bin", op: op, a: left, b: right };
    }
    return left;
  }

  function parseSum() {
    let left = parseTerm();
    while (left && (isOp("+") || isOp("-"))) {
      const op = tokens[i++].text;
      const right = parseTerm();
      if (!right) return null;
      left = { t: "bin", op: op, a: left, b: right };
    }
    return left;
  }

  function parseTerm() {
    let left = parsePower();
    while (left && (isOp("*") || isOp("/"))) {
      const op = tokens[i++].text;
      const right = parsePower();
      if (!right) return null;
      left = { t: "bin", op: op, a: left, b: right };
    }
    return left;
  }

  function parsePower() {
    const base = parseUnary();
    if (base && isOp("^")) {
      i++;
      const exp = parsePower();
      if (!exp) return null;
      return { t: "bin", op: "^", a: base, b: exp };
    }
    return base;
  }

  function parseUnary() {
    if (isOp("-")) { i++; const a = parseUnary(); return a ? { t: "neg", a: a } : null; }
    if (isOp("+")) { i++; return parseUnary(); }
    return parsePostfix();
  }

  function parsePostfix() {
    let node = parsePrimary();
    while (node && isOp("%")) { i++; node = { t: "pct", a: node }; }
    return node;
  }

  function parsePrimary() {
    const tok = peek();
    if (!tok) return null;
    if (tok.type === "num") { i++; return { t: "num", v: Number(tok.text) }; }
    if (tok.type === "str") { i++; return { t: "str", v: tok.text.slice(1, -1).replace(/""/g, '"') }; }
    if (tok.type === "ref") {
      i++;
      const from = parseRef(tok.text);
      if (isOp(":")) {
        i++;
        const next = peek();
        if (!next || next.type !== "ref") return null;
        i++;
        const to = parseRef(next.text);
        return {
          t: "range",
          c1: Math.min(from.c, to.c), r1: Math.min(from.r, to.r),
          c2: Math.max(from.c, to.c), r2: Math.max(from.r, to.r),
        };
      }
      return { t: "ref", c: from.c, r: from.r };
    }
    if (tok.type === "fn") {
      i++;
      i++; // «(»
      const args = [];
      if (isOp(")")) { i++; return { t: "call", name: tok.text, args: args }; }
      for (;;) {
        const arg = parseExpr();
        if (!arg) return null;
        args.push(arg);
        if (isOp(",") || isOp(";")) { i++; continue; }
        if (isOp(")")) { i++; break; }
        return null;
      }
      return { t: "call", name: tok.text, args: args };
    }
    if (isOp("(")) {
      i++;
      const inner = parseExpr();
      if (!inner || !isOp(")")) return null;
      i++;
      return inner;
    }
    return null;
  }

  const ast = parseExpr();
  if (!ast || i !== tokens.length) return null;
  return ast;
}

const astCache = new Map();
function cachedAst(source) {
  if (astCache.has(source)) return astCache.get(source);
  if (astCache.size > 500) astCache.clear();
  const ast = parseFormula(source);
  astCache.set(source, ast);
  return ast;
}

// ── вычисление ──

function toNumber(v) {
  if (isErr(v)) return v;
  if (Array.isArray(v)) return err("#VALUE!");
  if (v === null) return 0;
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return v ? 1 : 0;
  return err("#VALUE!");
}

function collectNumbers(args) {
  const nums = [];
  for (let a = 0; a < args.length; a++) {
    const arg = args[a];
    const list = Array.isArray(arg) ? arg : [arg];
    for (let k = 0; k < list.length; k++) {
      const v = list[k];
      if (isErr(v)) return v;
      if (typeof v === "number") nums.push(v);
    }
  }
  return nums;
}

function callFunction(name, args) {
  const fn = FUNCTION_ALIASES[name.toUpperCase()];
  if (!fn) return err("#NAME?");
  if (fn === "SUM" || fn === "AVERAGE" || fn === "MIN" || fn === "MAX" || fn === "COUNT") {
    const nums = collectNumbers(args);
    if (isErr(nums)) return nums;
    if (fn === "COUNT") return nums.length;
    if (fn === "SUM") return nums.reduce(function (s, n) { return s + n; }, 0);
    if (fn === "AVERAGE") {
      return nums.length === 0 ? err("#DIV/0!") : nums.reduce(function (s, n) { return s + n; }, 0) / nums.length;
    }
    if (nums.length === 0) return 0;
    return fn === "MIN" ? Math.min.apply(null, nums) : Math.max.apply(null, nums);
  }
  if (fn === "ABS") {
    if (args.length !== 1) return err("#ERR!");
    const x = toNumber(args[0]);
    return isErr(x) ? x : Math.abs(x);
  }
  // ROUND(x; digits)
  if (args.length < 1 || args.length > 2) return err("#ERR!");
  const x = toNumber(args[0]);
  if (isErr(x)) return x;
  const d = args.length === 2 ? toNumber(args[1]) : 0;
  if (isErr(d)) return d;
  const factor = Math.pow(10, Math.trunc(d));
  const scaled = Math.abs(x) * factor;
  const rounded = Math.round(parseFloat(scaled.toPrecision(15)));
  return (x < 0 ? -rounded : rounded) / factor;
}

// Сравнение значений: числа < строки; строки без учёта регистра; пустое — 0 или "".
function compareValues(a, b) {
  let x = a;
  let y = b;
  if (x === null) x = typeof y === "string" ? "" : 0;
  if (y === null) y = typeof x === "string" ? "" : 0;
  if (typeof x === "boolean") x = x ? 1 : 0;
  if (typeof y === "boolean") y = y ? 1 : 0;
  if (typeof x === "number" && typeof y === "number") return x === y ? 0 : x < y ? -1 : 1;
  if (typeof x === "string" && typeof y === "string") {
    const lx = x.toLowerCase();
    const ly = y.toLowerCase();
    return lx === ly ? 0 : lx < ly ? -1 : 1;
  }
  return typeof x === "number" ? -1 : 1;
}

function truthy(v) {
  if (isErr(v)) return v;
  if (Array.isArray(v) || typeof v === "string") return err("#VALUE!");
  if (v === null) return false;
  return typeof v === "boolean" ? v : v !== 0;
}

function evalNode(node, ctx) {
  switch (node.t) {
    case "num": return node.v;
    case "str": return node.v;
    case "ref": return ctx.value(node.c, node.r);
    case "range": {
      const out = [];
      for (let r = node.r1; r <= node.r2; r++) {
        for (let c = node.c1; c <= node.c2; c++) out.push(ctx.value(c, r));
      }
      return out;
    }
    case "neg": {
      const a = toNumber(evalNode(node.a, ctx));
      return isErr(a) ? a : -a;
    }
    case "pct": {
      const a = toNumber(evalNode(node.a, ctx));
      return isErr(a) ? a : a / 100;
    }
    case "call": {
      // IF считает только выбранную ветку: ошибка в другой ветке не мешает.
      if (FUNCTION_ALIASES[node.name.toUpperCase()] === "IF") {
        if (node.args.length < 2 || node.args.length > 3) return err("#ERR!");
        const cond = truthy(evalNode(node.args[0], ctx));
        if (isErr(cond)) return cond;
        if (cond) return evalNode(node.args[1], ctx);
        return node.args.length === 3 ? evalNode(node.args[2], ctx) : false;
      }
      const args = node.args.map(function (arg) { return evalNode(arg, ctx); });
      return callFunction(node.name, args);
    }
    case "bin": {
      if (COMPARISONS.indexOf(node.op) !== -1) {
        const left = evalNode(node.a, ctx);
        if (isErr(left)) return left;
        const right = evalNode(node.b, ctx);
        if (isErr(right)) return right;
        if (Array.isArray(left) || Array.isArray(right)) return err("#VALUE!");
        const cmp = compareValues(left, right);
        if (node.op === "=") return cmp === 0;
        if (node.op === "<>") return cmp !== 0;
        if (node.op === "<") return cmp < 0;
        if (node.op === ">") return cmp > 0;
        if (node.op === "<=") return cmp <= 0;
        return cmp >= 0;
      }
      const a = toNumber(evalNode(node.a, ctx));
      if (isErr(a)) return a;
      const b = toNumber(evalNode(node.b, ctx));
      if (isErr(b)) return b;
      let result;
      if (node.op === "+") result = a + b;
      else if (node.op === "-") result = a - b;
      else if (node.op === "*") result = a * b;
      else if (node.op === "/") {
        if (b === 0) return err("#DIV/0!");
        result = a / b;
      } else result = Math.pow(a, b);
      return Number.isFinite(result) ? result : err("#NUM!");
    }
    default: return err("#ERR!");
  }
}

function displayText(value) {
  if (isErr(value)) return value.error;
  if (Array.isArray(value)) return "#VALUE!";
  if (value === null) return "";
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  if (typeof value === "number") return formatNumber(value);
  return String(value);
}

/**
 * Считает все формулы таблицы.
 * @param {{cells: {id: string, content: any}[]}[]} rows
 * @returns {Map<string, {text: string, error: boolean, value: any}>} cellId → результат (только формулы)
 */
export function evalTable(rows) {
  const results = new Map();
  const memo = new Map();
  const visiting = new Set();

  function cellAt(c, r) {
    const row = rows[r];
    return row && row.cells ? row.cells[c] : undefined;
  }

  function value(c, r) {
    if (c < 0 || r < 0) return err("#REF!");
    const cell = cellAt(c, r);
    if (!cell) return null; // за краем таблицы — пусто
    const key = r + ":" + c;
    if (memo.has(key)) return memo.get(key);
    const text = plainText(cell.content);
    let v;
    if (!isFormulaText(text)) {
      v = parseCellNumber(text);
    } else if (visiting.has(key)) {
      return err("#CYCLE!");
    } else {
      visiting.add(key);
      const ast = cachedAst(text.trim().slice(1));
      v = ast ? evalNode(ast, { value: value }) : err("#ERR!");
      visiting.delete(key);
      // Ячейка внутри цикла получила #CYCLE! — не кэшируем до выхода, чтобы не «залипало».
    }
    memo.set(key, v);
    return v;
  }

  for (let r = 0; r < rows.length; r++) {
    const cells = rows[r].cells || [];
    for (let c = 0; c < cells.length; c++) {
      if (!isFormulaText(plainText(cells[c].content))) continue;
      const v = value(c, r);
      results.set(cells[c].id, { text: displayText(v), error: isErr(v) || Array.isArray(v), value: v });
    }
  }
  return results;
}

/** Есть ли в таблице хотя бы одна формула. */
export function tableHasFormulas(rows) {
  for (let r = 0; r < rows.length; r++) {
    const cells = rows[r].cells || [];
    for (let c = 0; c < cells.length; c++) {
      if (isFormulaText(plainText(cells[c].content))) return true;
    }
  }
  return false;
}
