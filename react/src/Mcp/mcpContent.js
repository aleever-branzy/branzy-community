// Client list from astro_branzy/src/data/mcp.ts. The full setup guides are served by the Astro site.
export const mcpClients = [
  {
    slug: "chatgpt",
    name: "ChatGPT",
    summary: { en: "Add a custom MCP server as a plugin", ru: "Добавьте свой MCP-сервер как плагин" },
  },
  {
    slug: "codex",
    name: "Codex",
    summary: { en: "Add the server to the Codex config", ru: "Добавьте сервер в конфиг Codex" },
  },
  {
    slug: "claude_code",
    name: "Claude Code",
    summary: { en: "One command in the terminal", ru: "Одна команда в терминале" },
  },
  {
    slug: "claude",
    name: "Claude",
    summary: { en: "Add a connector in settings", ru: "Добавьте коннектор в настройках" },
  },
  {
    slug: "gemini",
    name: "Gemini",
    summary: { en: "Connect Gemini CLI", ru: "Подключение Gemini CLI" },
  },
];

// Every request here must be doable with the tools in api/MCPServer/app.py.
export const mcpExampleGroups = [
  {
    title: { en: "Tasks", ru: "Задачи" },
    requests: [
      { en: "Which tasks in the Website project are overdue?", ru: "Какие задачи в проекте «Сайт» просрочены?" },
      { en: "In the Finance project, create a task “Prepare the quarterly report”, assign it to Mark, high priority, due Friday", ru: "В проекте «Финансы» создай задачу «Подготовить квартальный отчёт», назначь Марка, высокий приоритет, срок в пятницу" },
      { en: "In the Research project, create a task “Lumber market” with a plan for comparing suppliers, prices and delivery terms", ru: "В проекте «Исследования» создай задачу «Рынок пиломатериалов» с планом сравнения поставщиков, цен и условий доставки" },
      { en: "Add a document to the Website launch task with the steps before, during and after deployment", ru: "Добавь в задачу «Запуск сайта» документ с порядком выкладки: подготовка, релиз, проверки после него" },
    ],
  },
  {
    title: { en: "Chats", ru: "Чаты" },
    requests: [
      { en: "Summarize the last 20 messages in the Sales chat: what was decided and what happens next", ru: "Что решили в последних 20 сообщениях чата «Продажи» и что делаем дальше?" },
      { en: "Tell the Website launch chat I’ll be on time for the meeting", ru: "Напиши в чат «Запуск сайта», что я буду на встрече вовремя" },
      { en: "Create a chat “Next release” with Anna and Mark and ask them for ideas", ru: "Создай чат «Следующий релиз» с Анной и Марком и спроси у них идеи" },
    ],
  },
  {
    title: { en: "Teams", ru: "Команды" },
    requests: [
      { en: "Create a Marketing team in our company and add Anna Ivanova and Mark Petrov", ru: "Создай в нашей компании команду «Маркетинг» и добавь Анну Иванову и Марка Петрова" },
    ],
  },
];
