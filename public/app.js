const $ = (s) => document.querySelector(s);
const messagesEl = $("#messages");
const promptInput = $("#promptInput");
const sendBtn = $("#sendBtn");
const welcome = $("#welcome");
const HISTORY_KEY = "educore-history";
const REQUEST_TIMEOUT_MS = 60000;

let conversation = [];
let conversationId = null; // identifica la conversación actual en el historial

const VIEWS = {
  chat: "Asistente IA",
  library: "Biblioteca inteligente",
  subjects: "Materias",
  resources: "Recursos educativos",
  history: "Historial",
  about: "Acerca de"
};

// ---------- Historial (localStorage) ----------
function readHistory() {
  try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]"); } catch { return []; }
}

function saveHistory() {
  if (!conversation.length) return;
  if (!conversationId) conversationId = Date.now();
  const first = conversation.find(m => m.role === "user")?.text || "Nueva conversación";
  const record = { id: conversationId, title: first.slice(0, 75), date: new Date().toLocaleString("es-MX"), messages: conversation };
  const others = readHistory().filter(h => h.id !== conversationId);
  localStorage.setItem(HISTORY_KEY, JSON.stringify([record, ...others].slice(0, 30)));
}

// ---------- Mensajes ----------
function renderMessage(role, text, options = {}) {
  welcome.classList.add("hidden");
  const row = document.createElement("div");
  row.className = `message ${role === "user" ? "user" : "assistant"}${options.error ? " error" : ""}`;
  if (role !== "user") {
    const avatar = document.createElement("div");
    avatar.className = "bot-avatar";
    avatar.textContent = options.error ? "!" : "E";
    row.appendChild(avatar);
  }
  const bubble = document.createElement("div");
  bubble.className = "bubble";
  if (role === "user" || options.error) {
    bubble.textContent = text;
  } else {
    bubble.classList.add("md");
    bubble.innerHTML = window.renderMarkdown(text);
  }
  if (options.retryText) {
    const retry = document.createElement("button");
    retry.type = "button";
    retry.className = "retry-btn";
    retry.textContent = "Reintentar";
    retry.addEventListener("click", () => { row.remove(); sendMessage(options.retryText, { retry: true }); });
    bubble.appendChild(document.createElement("br"));
    bubble.appendChild(retry);
  }
  row.appendChild(bubble);
  messagesEl.appendChild(row);
  row.scrollIntoView({ behavior: "smooth", block: "end" });
  return row;
}

async function sendMessage(text, { retry = false } = {}) {
  const clean = String(text || "").trim();
  if (!clean || sendBtn.disabled) return;

  conversation.push({ role: "user", text: clean });
  if (!retry) renderMessage("user", clean);
  promptInput.value = "";
  promptInput.style.height = "auto";
  sendBtn.disabled = true;

  const typing = document.createElement("div");
  typing.className = "typing";
  typing.innerHTML = '<span class="dots"><i></i><i></i><i></i></span> EDUCORE está preparando una respuesta…';
  messagesEl.appendChild(typing);
  typing.scrollIntoView({ behavior: "smooth", block: "end" });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: conversation }),
      signal: controller.signal
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "No se pudo completar la consulta.");
    conversation.push({ role: "model", text: data.answer });
    renderMessage("model", data.answer);
    saveHistory();
  } catch (error) {
    conversation.pop(); // la pregunta fallida no se envía como contexto la próxima vez
    const message = error.name === "AbortError"
      ? "La respuesta tardó demasiado. Revisa tu conexión e inténtalo de nuevo."
      : error.message === "Failed to fetch" ? "No hay conexión con el servidor de EDUCORE AI." : error.message;
    renderMessage("model", `No pude completar tu consulta. ${message}`, { error: true, retryText: clean });
  } finally {
    clearTimeout(timer);
    typing.remove();
    sendBtn.disabled = false;
    promptInput.focus();
  }
}

function newChat() {
  conversation = [];
  conversationId = null;
  messagesEl.innerHTML = "";
  welcome.classList.remove("hidden");
  showView("chat");
}

// ---------- Navegación ----------
function showView(view) {
  Object.keys(VIEWS).forEach(v => {
    const el = document.getElementById(v + "View");
    if (el) el.classList.toggle("hidden", v !== view);
  });
  $("#composerWrap").classList.toggle("hidden", view !== "chat");
  $("#pageTitle").textContent = VIEWS[view];
  document.querySelectorAll(".nav-item").forEach(b => {
    const active = b.dataset.view === view;
    b.classList.toggle("active", active);
    if (active) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
  });
  if (view === "history") renderHistory();
  setMenu(false);
  window.scrollTo({ top: 0 });
}

function renderHistory() {
  const list = $("#historyList");
  const history = readHistory();
  list.innerHTML = "";
  $("#clearHistory").classList.toggle("hidden", !history.length);
  if (!history.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "Todavía no tienes conversaciones guardadas. Tus consultas al asistente aparecerán aquí.";
    list.appendChild(empty);
    return;
  }
  history.forEach(item => {
    const button = document.createElement("button");
    button.className = "history-entry";
    const info = document.createElement("span");
    const title = document.createElement("strong");
    title.textContent = item.title;
    const date = document.createElement("small");
    date.textContent = `${item.date} · ${item.messages?.length || 0} mensajes`;
    info.append(title, date);
    const arrow = document.createElement("span");
    arrow.className = "history-arrow";
    arrow.textContent = "→";
    button.append(info, arrow);
    button.addEventListener("click", () => {
      conversation = item.messages || [];
      conversationId = item.id;
      messagesEl.innerHTML = "";
      showView("chat");
      conversation.forEach(m => renderMessage(m.role, m.text));
    });
    list.appendChild(button);
  });
}

// ---------- Estado del sistema ----------
async function checkHealth() {
  const status = $("#systemStatus");
  try {
    const response = await fetch("/api/health", { cache: "no-store" });
    const data = await response.json();
    const ok = response.ok && data.status === "ok";
    status.className = `status ${ok ? "ok" : "warn"}`;
    status.lastChild.textContent = ok ? " Sistema disponible" : " IA sin configurar";
    status.title = ok ? `Modelo: ${data.model}` : "El servidor no tiene configurada la API Key de Gemini.";
    window.EDUCORE_CONFIG = data;
    document.dispatchEvent(new CustomEvent("educore:config", { detail: data }));
    const modelEl = $("#aboutModel");
    if (modelEl) modelEl.textContent = data.model;
  } catch {
    status.className = "status error";
    status.lastChild.textContent = " Sin conexión con el servidor";
  }
}

// ---------- Eventos ----------
$("#chatForm").addEventListener("submit", e => { e.preventDefault(); sendMessage(promptInput.value); });
promptInput.addEventListener("keydown", e => {
  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(promptInput.value); }
});
promptInput.addEventListener("input", () => { promptInput.style.height = "auto"; promptInput.style.height = Math.min(promptInput.scrollHeight, 130) + "px"; });
$("#newChat").addEventListener("click", newChat);
$("#clearChat").addEventListener("click", newChat);
$("#clearHistory").addEventListener("click", () => {
  if (confirm("¿Borrar todo el historial guardado en este navegador?")) {
    localStorage.removeItem(HISTORY_KEY);
    renderHistory();
  }
});
function setMenu(open) {
  $("#sidebar").classList.toggle("open", open);
  $("#scrim").hidden = !open;
  $("#menuToggle").setAttribute("aria-expanded", String(open));
}
$("#menuToggle").addEventListener("click", () => setMenu(!$("#sidebar").classList.contains("open")));
$("#scrim").addEventListener("click", () => setMenu(false));
document.addEventListener("keydown", e => { if (e.key === "Escape") setMenu(false); });
document.querySelectorAll(".nav-item").forEach(b => b.addEventListener("click", () => showView(b.dataset.view)));
document.querySelectorAll("[data-prompt]").forEach(b => b.addEventListener("click", () => { showView("chat"); sendMessage(b.dataset.prompt); }));
document.querySelectorAll("[data-subject]").forEach(b => b.addEventListener("click", () => {
  showView("chat");
  sendMessage(`Quiero estudiar ${b.dataset.subject}. Dame una explicación introductoria y pregúntame qué tema específico necesito aprender.`);
}));
document.querySelectorAll("[data-goto]").forEach(b => b.addEventListener("click", () => showView(b.dataset.goto)));

checkHealth();
