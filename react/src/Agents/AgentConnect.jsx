import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { MdFileDownload, MdOpenInNew, MdRefresh } from "react-icons/md";
import AgentIcon from "./AgentIcon";
import Button from "../Components/Button";
import CopyConnectionValue from "../AI/CopyConnectionValue";
import { appDownloadsFor } from "../AppConfig";
import PixelBuddy, { AVATARS, setAvatar, useAvatar } from "./PixelBuddy";
import { AGENTS, useChosenAgent, setActiveAgent, useBridgeStatus, useAgentConnection, checkMcp, startLogin, cancelLogin, logoutAgent } from "./agentBridge";
import "./agent-page.css";

const INSTALL_GUIDES = {
  claude: "https://code.claude.com/docs/en/quickstart#step-1-install-claude-code",
  codex: "https://learn.chatgpt.com/docs/codex/cli#install-codex",
};
const MCP_URL = "https://branzy.app/mcp";
// --scope user: иначе сервер виден только в той папке, где его добавили, и мост его не найдёт.
const MCP_COMMANDS = {
  claude: [`claude mcp add --transport http --scope user branzy ${MCP_URL}`],
  codex: [`codex mcp add branzy --url ${MCP_URL}`, "codex mcp login branzy"],
};
const MCP_TITLES = {
  checking: ["agentMcpChecking", "Checking Branzy MCP…"],
  ok: ["agentMcpOk", "Branzy MCP is connected"],
  missing: ["agentMcpMissing", "Branzy MCP is not added"],
  auth: ["agentMcpAuth", "Branzy MCP needs sign-in"],
  failed: ["agentMcpFailed", "Branzy MCP is not responding"],
  unknown: ["agentMcpUnknown", "Couldn’t check Branzy MCP"],
};

// Последний шаг перед чатом: есть ли у выбранного агента Branzy MCP.
function McpStep({ agent, state, onNavigate }) {
  const { t } = useTranslation();
  const title = MCP_TITLES[state];
  if (!title) return null;
  const broken = state !== "ok" && state !== "checking";
  return (
    <div className="agent-bridge-notice agent-mcp-step" role="status" data-state={state === "ok" ? "ok" : broken ? "off" : "loading"}>
      <strong><span className="agent-bridge-dot" aria-hidden="true" />{t(title[0], title[1])}</strong>
      {broken && (
        <>
          <p>{agent === "codex"
            ? t("agentMcpStepsCodex", "Run these commands in the terminal, sign in to Branzy in the browser, then press Refresh.")
            : t("agentMcpStepsClaude", "Run this command in the terminal, then run claude, type /mcp and sign in to Branzy. Then press Refresh.")}</p>
          {MCP_COMMANDS[agent].map((command) => <CopyConnectionValue key={command} value={command} label={command} />)}
          <div className="agent-actions">
            <Button rounded="lg" size="sm" onClick={() => checkMcp(agent)}>{t("agentMcpRefresh", "Refresh")}</Button>
            <Link className="agent-help-link" to="/web_app/ai" onClick={onNavigate}>{t("agentMcpGuide", "Branzy MCP instructions")}</Link>
          </div>
        </>
      )}
    </div>
  );
}

const AVATAR_NAMES = {
  robot: ["agentAvatarRobot", "Robot"],
  owl: ["agentAvatarOwl", "Owl"],
  cube: ["agentAvatarCube", "Cube"],
};

// Шаги до чата: мост, вход в CLI, Branzy MCP.
export default function AgentConnect({ onNavigate }) {
  const connection = useAgentConnection();
  const { t, i18n } = useTranslation();
  const { loading, bridge, refresh } = useBridgeStatus(2500);
  const active = useChosenAgent();
  const [busy, setBusy] = useState(null);
  const ru = i18n.resolvedLanguage === "ru";
  const text = (key, en, russian) => t(`agents.${key}`, ru ? russian : en);

  async function login(id) {
    setBusy(id);
    try { await startLogin(id); } catch { /* The bridge status reports the next sign-in state. */ }
    setTimeout(() => {
      setBusy(null);
      refresh();
    }, 1500);
  }

  async function logout(id) {
    try { await logoutAgent(id); } catch { /* Refresh the bridge status if the request fails. */ }
    if (active === id) setActiveAgent(null);
    refresh();
  }

  function connectionStatus(status) {
    if (loading) return text("statusLoading", "Checking connection…", "Проверяем подключение…");
    if (!status) return text("statusUnknown", "Status unavailable", "Статус недоступен");
    if (!status.installed) return text("statusNotInstalled", "Agent is not installed", "Агент не установлен");
    if (!status.loggedIn) return text("statusLoggedOut", "Not signed in", "Вход не выполнен");
    return text("statusReady", "Signed in", "Вход выполнен");
  }

  return (
    <>
      <div className="agent-bridge-notice" role="status" data-state={loading ? "loading" : bridge ? "ok" : "off"}>
        <strong>
          <span className="agent-bridge-dot" aria-hidden="true" />
          {loading
            ? text("statusLoading", "Checking connection…", "Проверяем подключение…")
            : bridge
              ? t("agentBridgeConnected", "Branzy Bridge is connected")
              : text("bridgeUnavailable", "Branzy Bridge is offline", "Branzy Bridge не в сети")}
        </strong>
        {!loading && !bridge && (
          <>
            <ol className="agent-steps">
              <li>
                <span className="agent-step-number" aria-hidden="true">1</span>
                <div>
                  <p>{t("agentBridgeStepCli", "Make sure Codex or Claude Code is installed on your computer.")}</p>
                  <div className="agent-step-links">
                    {AGENTS.map((agent) => (
                      <a className="agent-step-chip" key={agent.id} href={INSTALL_GUIDES[agent.id]} target="_blank" rel="noopener noreferrer">
                        <AgentIcon agent={agent.id} />
                        {agent.id === "codex" ? "Codex" : agent.name}
                        <MdOpenInNew aria-hidden="true" />
                      </a>
                    ))}
                  </div>
                </div>
              </li>
              <li>
                <span className="agent-step-number" aria-hidden="true">2</span>
                <div>
                  <p>{t("agentBridgeStepInstall", "Install the Branzy app and open it.")}</p>
                  <div className="agent-step-links">
                    {appDownloadsFor(navigator.userAgentData?.platform || navigator.platform).map((file) => (
                      <a className="agent-step-download" key={file.id} href={file.url} target="_blank" rel="noopener noreferrer">
                        <MdFileDownload aria-hidden="true" />
                        <span>
                          {t("agentBridgeDownload", "Download Branzy")}
                          <small>{file.label}</small>
                        </span>
                      </a>
                    ))}
                  </div>
                </div>
              </li>
              <li>
                <span className="agent-step-number" aria-hidden="true">3</span>
                <div><p>{t("agentBridgeStepRefresh", "Press “Refresh”.")}</p></div>
              </li>
            </ol>
            <div className="agent-actions agent-actions-center">
              <Button rounded="full" size="base" onClick={refresh}><MdRefresh className="h-4 w-4" aria-hidden="true" />{t("agentMcpRefresh", "Refresh")}</Button>
            </div>
          </>
        )}
      </div>

      {bridge && <div className="agent-cards">
        {AGENTS.map((agent) => {
          const status = bridge?.agents?.[agent.id];
          const isActive = active === agent.id;
          const signingIn = bridge?.login?.[agent.id];
          return (
            <article className="ai-connection-card agent-card" key={agent.id} data-active={isActive || undefined}>
              <span className="ai-connection-mark" aria-hidden="true">{agent.mark}</span>
              <h3>{agent.id === "codex" ? "Codex (ChatGPT)" : agent.name}</h3>
              <small>{connectionStatus(status)}{status?.loggedIn && status.account && ` · ${status.account}`}</small>

              {status && !status.installed && (
                <a className="agent-help-link" href={INSTALL_GUIDES[agent.id]} target="_blank" rel="noopener noreferrer">
                  {text("installGuide", "Installation guide", "Инструкция по установке")}
                </a>
              )}

              {status?.installed && !status.loggedIn && (
                <div className="agent-actions">
                  <Button rounded="lg" size="sm" onClick={() => login(agent.id)} disabled={busy === agent.id}>
                    {signingIn ? text("retrySignIn", "Try again", "Повторить вход") : text("signIn", "Sign in", "Войти")}
                  </Button>
                  {signingIn && (
                    <Button rounded="lg" size="sm" variant="ghost" onClick={() => cancelLogin(agent.id).then(refresh, refresh)}>
                      {text("cancelSignIn", "Cancel", "Отменить")}
                    </Button>
                  )}
                </div>
              )}

              {status?.loggedIn && (
                <div className="agent-actions">
                  <Button rounded="lg" size="sm" variant={isActive ? "active" : "primary"} onClick={() => setActiveAgent(isActive ? null : agent.id)}>
                    {isActive ? text("deactivate", "Deactivate", "Отключить") : text("activate", "Activate", "Выбрать агента")}
                  </Button>
                  <Button rounded="lg" size="sm" variant="ghost" onClick={() => logout(agent.id)}>
                    {text("signOut", "Sign out", "Выйти")}
                  </Button>
                </div>
              )}
            </article>
          );
        })}
      </div>}

      {connection.agent && <McpStep agent={connection.agent} state={connection.mcp} onNavigate={onNavigate} />}
    </>
  );
}

// Выбор персонажа — отдельный экран окна.
export function AvatarPicker() {
  const { t } = useTranslation();
  const avatar = useAvatar(useChosenAgent());
  return (
    <fieldset className="agent-avatars">
      <legend className="sr-only">{t("agentAvatarTitle", "Avatar")}</legend>
      {AVATARS.map((id) => (
        <button type="button" key={id} className="agent-avatar" aria-pressed={avatar === id} onClick={() => setAvatar(id)}>
          <PixelBuddy avatar={id} className="h-[68px] w-16" />
          <span>{t(AVATAR_NAMES[id][0], AVATAR_NAMES[id][1])}</span>
        </button>
      ))}
    </fieldset>
  );
}
