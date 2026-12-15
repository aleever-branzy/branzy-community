import React, { useMemo } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import hljs from "../utils/highlight";
import "highlight.js/styles/github-dark.css";

function toText(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map(toText).join("");
  return String(value);
}

function maxBacktickRun(text) {
  var s = String(text || "");
  var max = 0;
  var current = 0;
  for (var i = 0; i < s.length; i++) {
    if (s[i] === "`") {
      current++;
      if (current > max) max = current;
    } else {
      current = 0;
    }
  }
  return max;
}

function fenceTicks(text) {
  return fenceTicksMin(text, 1);
}

function fenceTicksMin(text, minLen) {
  var n = maxBacktickRun(text) + 1;
  var min = Number(minLen) || 1;
  if (min < 1) min = 1;
  if (n < min) n = min;
  return Array(n + 1).join("`");
}

function extractLanguageFromAttrs(attrs) {
  var a = String(attrs || "");
  if (!a) return "";

  var classMatch = a.match(/class\s*=\s*["']([^"']+)["']/i);
  var classValue = classMatch ? classMatch[1] : "";
  if (classValue) {
    var langMatch = classValue.match(/\blanguage-([a-z0-9_+-]+)\b/i);
    if (langMatch) return langMatch[1];
  }

  var langAttrMatch = a.match(/\blang\s*=\s*["']([^"']+)["']/i);
  if (langAttrMatch) return String(langAttrMatch[1] || "");

  return "";
}

function extractLanguageFromClassName(className) {
  var cls = String(className || "");
  if (!cls) return "";
  var m = cls.match(/\blanguage-([a-z0-9_+-]+)\b/i);
  if (m) return m[1];
  return "";
}

function convertHtmlCodeTagsToMarkdown(input) {
  var text = String(input || "");
  if (!text) return "";

  // Convert raw HTML code blocks to markdown because react-markdown does not
  // render raw HTML by default (and we don't enable rehype-raw for safety).
  //
  // Handle both:
  // - <pre><code class="language-js">...</code></pre>
  // - <code class="language-js">...</code>
  //
  // Note: must be case-insensitive because the model may output <CODE>.
  var rePreCode =
    /<pre\b[^>]*>\s*<code\b([^>]*)>([\s\S]*?)<\/code>\s*<\/pre>/gi;
  var reCode = /<code\b([^>]*)>([\s\S]*?)<\/code>/gi;
  var out = "";
  var last = 0;
  var m;

  function emitCode(attrs, code) {
    var lang = extractLanguageFromAttrs(attrs);
    var isBlock = String(code || "").indexOf("\n") !== -1;
    if (isBlock) {
      // Markdown fenced code blocks require at least 3 backticks
      var fence = fenceTicksMin(code, 3);
      return (
        "\n\n" +
        fence +
        (lang ? lang : "") +
        "\n" +
        code +
        "\n" +
        fence +
        "\n\n"
      );
    }
    var tick = fenceTicks(code);
    return tick + code + tick;
  }

  // 1) pre+code blocks
  while ((m = rePreCode.exec(text))) {
    var before = text.slice(last, m.index);
    out += before;
    out += emitCode(m[1] || "", m[2] || "");
    last = m.index + m[0].length;
  }

  var afterPre = out + text.slice(last);

  // 2) remaining inline/block code tags
  out = "";
  last = 0;
  while ((m = reCode.exec(afterPre))) {
    var before2 = afterPre.slice(last, m.index);
    out += before2;
    out += emitCode(m[1] || "", m[2] || "");
    last = m.index + m[0].length;
  }

  out += afterPre.slice(last);
  return out;
}

export default function GptMarkdown(props) {
  const { text, disableHighlight, onCopy, copyCodeLabel, style } = props;
  const fontSize = style && style.fontSize ? style.fontSize : undefined;
  const lineHeight = style && style.lineHeight ? style.lineHeight : undefined;
  const textStyle = (fontSize || lineHeight) ? { ...(fontSize && { fontSize }), ...(lineHeight && { lineHeight }) } : undefined;

  var normalizedText = useMemo(
    function () {
      return convertHtmlCodeTagsToMarkdown(text || "");
    },
    [text],
  );

  const components = {
    h1: function (h1Props) {
      return (
        <h1 className="mt-3 scroll-m-20 text-2xl font-bold leading-tight">
          {h1Props.children}
        </h1>
      );
    },
    h2: function (h1Props) {
      return (
        <h2 className="mt-3 scroll-m-20 text-xl font-bold leading-tight">
          {h1Props.children}
        </h2>
      );
    },
    h3: function (h1Props) {
      return (
        <h3 className="mt-3 scroll-m-20 text-base font-bold leading-tight">
          {h1Props.children}
        </h3>
      );
    },
    pre: function (preProps) {
      var codeText = "";
      try {
        var onlyChild =
          preProps && preProps.children ? preProps.children[0] : null;
        if (onlyChild && onlyChild.props && onlyChild.props.children) {
          codeText = toText(onlyChild.props.children);
        }
      } catch (e) {}

      return (
        <pre className="mb-5 overflow-x-auto rounded-xl bg-slate-200/60 dark:bg-gray-800/70 p-3 whitespace-pre-wrap break-words">
          {onCopy && codeText ? (
            <div className="sticky top-1 z-10 mb-2 flex justify-end">
              <button
                type="button"
                className="cursor-pointer rounded-full bg-slate-300/90 px-3 py-1 text-[11px] font-medium text-slate-800 shadow-sm shadow-slate-950/10
                     hover:bg-slate-300 active:scale-[0.97] transition-colors duration-200 dark:bg-slate-700/60 dark:text-slate-300 dark:hover:bg-slate-700/80"
                onClick={function () {
                  onCopy(codeText);
                }}
              >
                {copyCodeLabel || "Copy code"}
              </button>
            </div>
          ) : null}
          {preProps.children}
        </pre>
      );
    },

    p: function (pProps) {
      return <p className="m-0 mb-2 mt-2 last:mb-0" style={textStyle}>{pProps.children}</p>;
    },

    ul: function (ulProps) {
      return (
        <ul className="mb-5 last:mb-0 list-disc pl-5">{ulProps.children}</ul>
      );
    },

    ol: function (olProps) {
      return (
        <ol className="mb-5 last:mb-0 list-decimal pl-5">{olProps.children}</ol>
      );
    },

    li: function (liProps) {
      return <li className="my-[2px]" style={textStyle}>{liProps.children}</li>;
    },

    a: function (aProps) {
      return (
        <a
          href={aProps.href}
          className="underline underline-offset-2 hover:opacity-90"
          target="_blank"
          rel="noreferrer"
        >
          {aProps.children}
        </a>
      );
    },

    code: function (codeProps) {
      if (codeProps.inline) {
        return (
          <code className="rounded bg-slate-200/70 dark:bg-gray-700/70 px-1 py-[1px]">
            {codeProps.children}
          </code>
        );
      }

      var codeText = toText(codeProps.children);
      var className = codeProps.className ? codeProps.className : "";

      if (disableHighlight) {
        return <code className={className}>{codeProps.children}</code>;
      }

      var lang = extractLanguageFromClassName(className);
      var highlighted = null;
      try {
        if (lang && hljs.getLanguage(lang)) {
          highlighted = hljs.highlight(codeText, { language: lang }).value;
        } else {
          highlighted = hljs.highlightAuto(codeText).value;
        }
      } catch (e) {
        highlighted = null;
      }

      if (!highlighted) {
        return <code className={className}>{codeProps.children}</code>;
      }

      return (
        <code
          className={"hljs " + className}
          dangerouslySetInnerHTML={{ __html: highlighted }}
        />
      );
    },

    hr: function () {
      return (
        <hr
          className="
            mb-5
            border-0
            h-px
            bg-gradient-to-r
            from-transparent
            via-slate-300
            to-transparent
            dark:via-slate-600
          "
        />
      );
    },
  };

  return (
    <div className="whitespace-normal break-words leading-relaxed" style={style || undefined}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {normalizedText || ""}
      </ReactMarkdown>
    </div>
  );
}
