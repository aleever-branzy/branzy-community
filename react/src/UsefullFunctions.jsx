import parse from "html-react-parser";

// Функция для очистки строки от HTML тегов
export const parseHtml = (html) => {
  const safeHtml =
    typeof html === "string"
      ? html.replace(/\scontenteditable\s*=\s*["']?(true|false)["']?/gi, "")
      : html;
  const result = parse(safeHtml);
  return result;
};

// Функция для очистки строки от HTML тегов, меняем &lt;div&gt; &lt;p&gt; &lt;li&gt; на \n и удаляем все остальные теги
// делаю это без parse
export const stripHtml = (html) => {
  const result = html
    .replace(/<(div|p|li)>/gi, "\n")
    .replace("&nbsp;", " ")
    .replace(/<[^>]*>/g, "")
    .trim();
  return result;
};

/**
 * Идентификатор попытки создания сущности (ключ идемпотентности).
 *
 * Отправляется на сервер как clientId. Сервер по нему отличает повтор одного и
 * того же действия от нового: если запрос уже дошёл, но ответ потерялся, повтор
 * вернёт созданную сущность вместо того, чтобы создать вторую.
 *
 * Ключ должен быть стабильным на всё время попытки — генерировать его на каждый
 * клик бессмысленно, защита от дубля тогда не работает.
 */
export const createClientId = () => {
  try {
    if (typeof crypto !== "undefined" && crypto.randomUUID) {
      return crypto.randomUUID();
    }
  } catch (_e) {
    // ignore
  }
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
};

// События Google Analytics 4. gtag появляется только после согласия на
// аналитику (index.html). Авторизация даёт согласие уже после своих событий,
// поэтому до загрузки GA события копятся в очереди, а загрузчик их сливает;
// при явном отказе ("necessary") события просто отбрасываются.
export const trackGaEvent = (name, params) => {
  if (typeof window === "undefined" || !name) return;
  if (typeof window.gtag === "function") {
    window.gtag("event", name, params || {});
    return;
  }
  try {
    if (window.localStorage.getItem("branzy.cookie_consent.v2") === "necessary") return;
  } catch (error) {
    // Без хранилища отказа нет — событие ставим в очередь.
  }
  var queue = (window.__branzyGaQueue = window.__branzyGaQueue || []);
  if (queue.length < 50) queue.push([name, params || {}]);
};

// Регистрация как конверсия Meta Pixel (CompleteRegistration). Пиксель
// загружается из index.html только после согласия на аналитику; без него
// fbq не определён и вызов ничего не делает.
export const trackMetaRegistration = (method) => {
  if (typeof window === "undefined") return;
  if (typeof window.fbq !== "function") return;
  window.fbq("track", "CompleteRegistration", {
    content_name: "signup",
    status: true,
    method: method || "email",
  });
};

export const transliterate = (text) => {
  var engToRusMap = {
    а: "a",
    б: "b",
    в: "v",
    г: "g",
    д: "d",
    е: "e",
    ё: "yo",
    ж: "zh",
    з: "z",
    и: "i",
    й: "y",
    к: "k",
    л: "l",
    м: "m",
    н: "n",
    о: "o",
    п: "p",
    р: "r",
    с: "s",
    т: "t",
    у: "u",
    ф: "f",
    х: "kh",
    ц: "ts",
    ч: "ch",
    ш: "sh",
    щ: "shch",
    ъ: "",
    ы: "y",
    ь: "",
    э: "e",
    ю: "yu",
    я: "ya",
    a: "а",
    b: "б",
    c: "к",
    d: "д",
    e: "е",
    f: "ф",
    g: "г",
    h: "х",
    i: "и",
    j: "дж",
    k: "к",
    l: "л",
    m: "м",
    n: "н",
    o: "о",
    p: "п",
    q: "к",
    r: "р",
    s: "с",
    t: "т",
    u: "у",
    v: "в",
    w: "в",
    x: "кс",
    y: "й",
    z: "з",
  };

  return text.replace(/[а-яёa-z]/g, function (char) {
    return engToRusMap[char] || char;
  });
};
