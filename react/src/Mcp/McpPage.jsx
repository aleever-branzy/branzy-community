import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowRightIcon, CheckIcon, DocumentDuplicateIcon } from "@heroicons/react/24/outline";
import ConnectionPage from "../AI/ConnectionPage";
import AgentIcon from "../Agents/AgentIcon";
import { mcpClients, mcpExampleGroups } from "./mcpContent";
import claudeCodeLogo from "./logos/claude-code.svg";
import codexLogo from "./logos/codex.svg";
import geminiLogo from "./logos/gemini.svg";
import "./mcp-page.css";

const clientLogos = {
  claude_code: claudeCodeLogo,
  codex: codexLogo,
  gemini: geminiLogo,
};

function ClientLogo({ client, className }) {
  const logo = clientLogos[client];
  return logo
    ? <img className={className} src={logo} alt="" />
    : <AgentIcon className={className} agent={client} />;
}

export default function McpPage() {
  const { i18n } = useTranslation();
  const lang = i18n.resolvedLanguage === "ru" ? "ru" : "en";
  const ru = lang === "ru";
  const copy = (en, russian) => ru ? russian : en;
  const guideBase = copy("https://branzy.app/use_mcp/", "https://branzy.app/ru/use_mcp/");
  const [copied, setCopied] = useState({ text: "", ok: true });

  async function copyRequest(text) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied({ text, ok: true });
    } catch {
      setCopied({ text, ok: false });
    }
  }

  return (
    <ConnectionPage
      className="mcp-page"
      title={(
        <>
          {copy("Manage your tasks and build reports with", "Управляйте задачами и составляйте отчёты с")}{" "}
          <span className="mcp-hero-brands">
            <span className="mcp-hero-brand"><ClientLogo client="chatgpt" /> ChatGPT</span>{" "}
            <span className="mcp-hero-brand"><ClientLogo client="claude_code" /> Claude Code</span>{" "}
            <span className="mcp-hero-brand"><ClientLogo client="gemini" /> Gemini</span>
          </span>
        </>
      )}
      description={copy("Connect Branzy to your AI agent to work with tasks, documents, teams and chats by text and voice", "Подключите Branzy к своему ИИ-агенту и работайте с задачами, документами, командами и чатами текстом и голосом")}
    >
      <section className="ai-connection-section" aria-labelledby="mcp-connect-title">
        <div className="ai-connection-head">
          <h2 id="mcp-connect-title">{copy("How to connect", "Как подключить")}</h2>
          <p>{copy("Choose your assistant and follow the short guide.", "Выберите ассистента и следуйте короткой инструкции.")}</p>
        </div>
        <div className="mcp-clients">
          {mcpClients.map((client) => (
            <a key={client.slug} className="ai-connection-card mcp-client" href={`${guideBase}${client.slug}/`} target="_blank" rel="noopener noreferrer">
              <span className="ai-connection-mark" aria-hidden="true">
                <ClientLogo className="mcp-client-logo" client={client.slug} />
              </span>
              <b>{client.name}</b>
              <small>{client.summary[lang]}</small>
              <ArrowRightIcon className="mcp-client-arrow" aria-hidden="true" />
            </a>
          ))}
        </div>
      </section>

      <section className="ai-connection-section" aria-labelledby="mcp-examples-title">
        <div className="ai-connection-head">
          <h2 id="mcp-examples-title">{copy("What you can ask", "Что можно попросить")}</h2>
          <p>{copy("Copy a request into your assistant and put in your own names.", "Скопируйте запрос в ассистента и подставьте свои названия.")}</p>
        </div>
        {mcpExampleGroups.map((group) => (
          <div key={group.title.en} className="mcp-request-group">
            <h3>{group.title[lang]}</h3>
            <ul>
              {group.requests.map((request) => {
                const text = request[lang];
                const done = copied.ok && copied.text === text;
                return (
                  <li key={request.en}>
                    <p>{text}</p>
                    <button
                      type="button"
                      className="ai-copy-button mcp-request-copy"
                      onClick={() => copyRequest(text)}
                      aria-label={`${copy("Copy", "Скопировать")}: ${text}`}
                      title={copy("Copy", "Скопировать")}
                    >
                      {done ? <CheckIcon aria-hidden="true" /> : <DocumentDuplicateIcon aria-hidden="true" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
        <p role="status" className={copied.ok ? "sr-only" : "ai-copy-error"}>
          {copied.text && (copied.ok
            ? copy("Copied", "Скопировано")
            : copy("Couldn’t copy. Select the text and copy it manually.", "Не получилось скопировать. Выделите текст и скопируйте вручную."))}
        </p>
      </section>
    </ConnectionPage>
  );
}
