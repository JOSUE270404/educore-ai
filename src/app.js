// Aplicación Express compartida por el servidor local (server.js) y Vercel (api/index.js).
require("dotenv").config();

const path = require("path");
const express = require("express");
const compression = require("compression");

const chatHandler = require("./routes/chat");
const documentsHandler = require("./routes/documents");
const { getConfig } = require("./lib/gemini");

const app = express();
const PUBLIC_DIR = path.join(__dirname, "..", "public");

app.disable("x-powered-by");
app.use(compression()); // Optimización: respuestas comprimidas con gzip

// Encabezados básicos de seguridad
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options", "DENY");
  next();
});

// Registro de rendimiento: método, ruta, estado y tiempo (sin contenido privado)
app.use("/api", (req, res, next) => {
  const started = process.hrtime.bigint();
  res.on("finish", () => {
    const ms = Number(process.hrtime.bigint() - started) / 1e6;
    const m = res.locals.metrics;
    const extra = m ? ` | gemini=${m.geminiMs ?? "-"}ms intentos=${m.attempts ?? "-"} tokens=${m.tokens ?? "-"}` : "";
    console.log(`[api] ${req.method} ${req.originalUrl} -> ${res.statusCode} en ${ms.toFixed(0)} ms${extra}`);
  });
  next();
});

// Límite de solicitudes por IP (protege la cuota de Gemini)
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX = Number(process.env.RATE_LIMIT_PER_MIN) || 20;
const hits = new Map();
function rateLimit(req, res, next) {
  const ip = (req.headers["x-forwarded-for"] || req.socket.remoteAddress || "local").split(",")[0].trim();
  const now = Date.now();
  const entry = hits.get(ip) || { count: 0, start: now };
  if (now - entry.start > RATE_WINDOW_MS) { entry.count = 0; entry.start = now; }
  entry.count++;
  hits.set(ip, entry);
  if (hits.size > 5000) hits.clear();
  if (entry.count > RATE_MAX) {
    return res.status(429).json({ error: "Has realizado demasiadas solicitudes. Espera un minuto e inténtalo de nuevo." });
  }
  next();
}

app.use(express.json({ limit: "200kb" }));

app.get("/api/health", (_req, res) => {
  const { configured, model } = getConfig();
  res.json({
    status: configured ? "ok" : "sin-configurar",
    model,
    maxUploadMB: documentsHandler.MAX_UPLOAD_MB,
    time: new Date().toISOString()
  });
});

app.post("/api/chat", rateLimit, chatHandler);
app.post("/api/documents/analyze", rateLimit, documentsHandler);

app.all("/api/*", (_req, res) => res.status(404).json({ error: "Ruta de API no encontrada." }));

// Archivos estáticos con caché del navegador (en Vercel los sirve su CDN)
app.use(express.static(PUBLIC_DIR, { maxAge: "1h", etag: true }));
app.get("*", (_req, res) => res.sendFile(path.join(PUBLIC_DIR, "index.html")));

// Errores no controlados (por ejemplo, JSON mal formado)
app.use((err, _req, res, _next) => {
  if (err.type === "entity.parse.failed") return res.status(400).json({ error: "La solicitud no tiene un formato JSON válido." });
  if (err.type === "entity.too.large") return res.status(413).json({ error: "La solicitud es demasiado grande." });
  console.error("[app] error no controlado:", err.message);
  res.status(500).json({ error: "Error interno del servidor." });
});

module.exports = app;
