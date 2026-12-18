const QUOTE_API = "https://dummyjson.com/quotes/random";
const JOKE_API = "https://v2.jokeapi.dev/joke/Programming?type=twopart&blacklistFlags=nsfw,religious,political,racist,sexist,explicit";
const FAV_KEY = "quote-generator-favorites";

const BACKUP_QUOTES = [
  { quote: "The only way to do great work is to love what you do.", author: "Steve Jobs" },
  { quote: "Simplicity is the soul of efficiency.", author: "Austin Freeman" },
  { quote: "First, solve the problem. Then, write the code.", author: "John Johnson" }
];
const BACKUP_JOKES = [
  { setup: "Why do programmers prefer dark mode?", punchline: "Because light attracts bugs." },
  { setup: "Why did the developer go broke?", punchline: "Because he used up all his cache." }
];

let mode = "quote";
let current = null;

const $ = id => document.getElementById(id);
const random = list => list[Math.floor(Math.random() * list.length)];

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

function setStatus(text, isError = false) {
  $("status").textContent = text; $("status").className = "status" + (isError ? " error" : "");
  clearTimeout(setStatus.timer); if (text) setStatus.timer = setTimeout(() => { $("status").textContent = ""; }, 3000);
}

async function getQuote() {
  try {
    const res = await fetch(QUOTE_API, { cache: "no-store" });
    if (!res.ok) throw new Error(res.status);
    const data = await res.json();
    return { text: data.quote, author: data.author, offline: false };
  } catch {
    const q = random(BACKUP_QUOTES);
    return { text: q.quote, author: q.author, offline: true };
  }
}

async function getJoke() {
  try {
    const res = await fetch(JOKE_API, { cache: "no-store" });
    if (!res.ok) throw new Error(res.status);
    const data = await res.json();
    return { setup: data.setup, punchline: data.delivery, offline: false };
  } catch {
    const j = random(BACKUP_JOKES);
    return { setup: j.setup, punchline: j.punchline, offline: true };
  }
}

const TIMEOUT_MS = 6000;
const lastShown = { quote: "", joke: "" };

const mainText = (forMode, item) => forMode === "quote" ? item.text : item.setup;

function isValid(forMode, item) {
  if (!item) return false;
  return forMode === "quote" ? Boolean(item.text && item.author) : Boolean(item.setup && item.punchline);
}

function withTimeout(promise, ms) {
  return Promise.race([promise, new Promise(resolve => setTimeout(() => resolve(null), ms))]);
}

function backupFor(forMode) {
  const list = forMode === "quote"
    ? BACKUP_QUOTES.map(q => ({ text: q.quote, author: q.author }))
    : BACKUP_JOKES.map(j => ({ setup: j.setup, punchline: j.punchline }));
  const others = list.filter(item => mainText(forMode, item) !== lastShown[forMode]);
  return { ...random(others.length ? others : list), offline: true };
}

async function load(forMode) {
  const get = forMode === "quote" ? getQuote : getJoke;
  let result = await withTimeout(get(), TIMEOUT_MS);
  if (isValid(forMode, result) && mainText(forMode, result) === lastShown[forMode]) {
    result = await withTimeout(get(), TIMEOUT_MS);
  }
  if (!isValid(forMode, result)) return backupFor(forMode);
  if (result.offline) return backupFor(forMode);
  return result;
}

function showQuote(q) {
  $("box").innerHTML = `
    <div class="text">“${escapeHtml(q.text)}”</div>
    <div class="author">— ${escapeHtml(q.author)}</div>
    ${q.offline ? `<div class="offline">Нет связи с API, показана цитата из запаса</div>` : ""}`;
}

function showJoke(j) {
  $("box").innerHTML = `
    <div class="text">${escapeHtml(j.setup)}</div>
    <button class="reveal" id="revealBtn">Показать ответ</button>
    <div class="punchline" id="punchline" hidden>${escapeHtml(j.punchline)}</div>
    ${j.offline ? `<div class="offline">Нет связи с API, показана шутка из запаса</div>` : ""}`;
  $("revealBtn").addEventListener("click", () => {
    $("punchline").hidden = false;
    $("revealBtn").remove();
  });
}

function currentText() {
  if (!current) {
    setStatus("Подождите, загрузка ещё идёт", true);
    return "";
  }
  return mode === "quote" ? `"${current.text}" — ${current.author}` : `${current.setup} — ${current.punchline}`;
}

let requestId = 0;

async function generate() {
  const id = ++requestId;
  const forMode = mode;
  current = null;
  $("newBtn").disabled = true;
  $("box").innerHTML = `<div class="text">Загрузка...</div>`;
  setStatus("");
  const result = await load(forMode);
  if (id !== requestId) return;
  current = result;
  lastShown[forMode] = mainText(forMode, result);
  forMode === "quote" ? showQuote(result) : showJoke(result);
  $("newBtn").disabled = false;
}

function getFavorites() {
  try {
    const list = JSON.parse(localStorage.getItem(FAV_KEY));
    return Array.isArray(list) ? list.filter(item => typeof item === "string") : [];
  } catch { return []; }
}

function saveFavorites(list) {
  try { localStorage.setItem(FAV_KEY, JSON.stringify(list)); } catch {}
}

function renderFavorites() {
  const list = getFavorites();
  $("favorites").innerHTML = list.length === 0
    ? `<li class="empty">Здесь будут цитаты и шутки, которые вы сохраните</li>`
    : list.map((text, i) => `
      <li><span>${escapeHtml(text)}</span><button class="remove" data-index="${i}" title="Удалить">✕</button></li>`).join("");
}

$("favBtn").addEventListener("click", () => {
  const text = currentText();
  if (!text) return;
  const list = getFavorites();
  if (list.includes(text)) return setStatus("Уже есть в избранном");
  saveFavorites([text, ...list]);
  renderFavorites();
  setStatus("Добавлено в избранное");
});

$("favorites").addEventListener("click", e => {
  if (!e.target.classList.contains("remove")) return;
  const list = getFavorites();
  list.splice(Number(e.target.dataset.index), 1);
  saveFavorites(list);
  renderFavorites();
  setStatus("Удалено из избранного");
});

function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
  return new Promise((resolve, reject) => {
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    ok ? resolve() : reject();
  });
}

$("copyBtn").addEventListener("click", async () => {
  const text = currentText();
  if (!text) return;
  try {
    await copyText(text);
    setStatus("Скопировано");
  } catch {
    setStatus("Не удалось скопировать", true);
  }
});

document.querySelectorAll(".tabs button").forEach(btn => {
  btn.addEventListener("click", () => {
    if (btn.dataset.mode === mode) return;
    document.querySelectorAll(".tabs button").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    mode = btn.dataset.mode;
    $("newBtn").textContent = mode === "quote" ? "Новая цитата" : "Новая шутка";
    generate();
  });
});

$("newBtn").addEventListener("click", generate);

renderFavorites();
generate();
