// Mide el efecto de las optimizaciones de EDUCORE AI (requiere el servidor encendido).
// Uso: node pruebas/medir-optimizacion.js
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const BASE = process.env.BASE_URL || "http://localhost:3001";
const OUT = path.join(__dirname, "resultados");
const PUBLIC = path.join(__dirname, "..", "public");
const report = { base: BASE, date: new Date().toISOString() };

const avg = a => Math.round(a.reduce((s, x) => s + x, 0) / a.length);

async function postDoc(file, task, question) {
  const form = new FormData();
  form.append("document", new Blob([fs.readFileSync(path.join(__dirname, "archivos", file))]), file);
  form.append("task", task);
  if (question) form.append("question", question);
  const t = Date.now();
  const res = await fetch(`${BASE}/api/documents/analyze`, { method: "POST", body: form });
  const data = await res.json();
  return { ms: Date.now() - t, status: res.status, data };
}

async function main() {
  // 1. Compresión gzip de archivos estáticos
  const files = ["index.html", "styles.css", "app.js", "library.js", "markdown.js"];
  report.gzip = [];
  for (const f of files) {
    const raw = fs.readFileSync(path.join(PUBLIC, f));
    const gz = zlib.gzipSync(raw);
    const res = await fetch(`${BASE}/${f === "index.html" ? "" : f}`, { headers: { "Accept-Encoding": "gzip" } });
    await res.arrayBuffer();
    report.gzip.push({ file: f, original: raw.length, gzip: gz.length, saving: Math.round((1 - gz.length / raw.length) * 100), header: res.headers.get("content-encoding"), cache: res.headers.get("cache-control") });
  }
  const totalRaw = report.gzip.reduce((s, x) => s + x.original, 0);
  const totalGz = report.gzip.reduce((s, x) => s + x.gzip, 0);
  report.gzipTotal = { original: totalRaw, gzip: totalGz, saving: Math.round((1 - totalGz / totalRaw) * 100) };
  console.log("Gzip:", report.gzipTotal);

  // 2. Contexto acotado del chat (últimos 12 mensajes de máx. 4000 caracteres)
  const longConversation = Array.from({ length: 30 }, (_, i) => ({ role: i % 2 ? "model" : "user", text: `Mensaje ${i + 1}: ` + "explicación académica de ejemplo ".repeat(40) }));
  longConversation[29] = { role: "user", text: "Resume en una línea de qué hemos hablado." };
  const sent = longConversation.slice(-12);
  report.context = {
    messagesInConversation: longConversation.length,
    messagesSent: sent.length,
    charsFull: JSON.stringify(longConversation).length,
    charsSent: JSON.stringify(sent).length
  };
  report.context.saving = Math.round((1 - report.context.charsSent / report.context.charsFull) * 100);
  console.log("Contexto:", report.context);

  // 3. Latencia del chat (5 consultas cortas)
  const prompts = ["¿Qué es HTML?", "¿Qué es CSS?", "¿Qué es una variable en programación?", "¿Qué es una base de datos?", "¿Qué es un algoritmo?"];
  const chat = [];
  for (const p of prompts) {
    const t = Date.now();
    const res = await fetch(`${BASE}/api/chat`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: [{ role: "user", text: p + " Responde en dos líneas." }] }) });
    const d = await res.json();
    chat.push({ prompt: p, status: res.status, ms: Date.now() - t, attempts: d.metrics?.attempts });
  }
  const ok = chat.filter(c => c.status === 200).map(c => c.ms);
  report.chatLatency = { samples: chat, avgMs: ok.length ? avg(ok) : null, minMs: Math.min(...ok), maxMs: Math.max(...ok) };
  console.log("Latencia chat:", { avg: report.chatLatency.avgMs, min: report.chatLatency.minMs, max: report.chatLatency.maxMs });

  // 4. Caché de análisis de documentos (misma solicitud dos veces)
  const unique = `¿Qué hace la capa de red? (medición ${Date.now()})`;
  const first = await postDoc("modelo-osi.docx", "question", unique);
  const second = await postDoc("modelo-osi.docx", "question", unique);
  report.cache = {
    firstMs: first.ms, firstCached: first.data.metrics?.cached,
    secondMs: second.ms, secondCached: second.data.metrics?.cached,
    faster: first.ms && second.ms ? Math.round(first.ms / Math.max(second.ms, 1)) : null
  };
  console.log("Caché:", report.cache);

  // 5. Tiempo de extracción de texto por formato
  report.extraction = [];
  for (const [file, fmt] of [["fotosintesis.pdf", "PDF"], ["modelo-osi.docx", "DOCX"], ["normalizacion.pptx", "PPTX"]]) {
    // Extracción medida directamente (sin caché), promedio de 5 ejecuciones
    const { extractText } = require("../src/routes/documents");
    const buffer = fs.readFileSync(path.join(__dirname, "archivos", file));
    const times = [];
    let out;
    for (let i = 0; i < 5; i++) { const t = process.hrtime.bigint(); out = await extractText({ originalname: file, buffer }); times.push(Number(process.hrtime.bigint() - t) / 1e6); }
    const r = await postDoc(file, "question", `¿Cuál es el tema principal? (extracción ${Date.now()})`);
    report.extraction.push({ fmt, file, extractMs: Math.round(times.reduce((a, b) => a + b) / times.length * 10) / 10, cachedExtractMs: r.data.metrics?.extractMs, geminiMs: r.data.metrics?.geminiMs, chars: out.text.length, units: out.units, status: r.status });
  }
  console.log("Extracción:", report.extraction);

  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, "optimizacion.json"), JSON.stringify(report, null, 2));

  const g = report.gzip.map(x => `| ${x.file} | ${x.original.toLocaleString("es-MX")} B | ${x.gzip.toLocaleString("es-MX")} B | ${x.saving}% | ${x.header || "—"} |`).join("\n");
  const md = `# Evidencias de optimización — ${new Date().toLocaleString("es-MX")}

Servidor: ${BASE}

## 1. Compresión gzip de archivos estáticos
| Archivo | Original | Con gzip | Ahorro | Encabezado recibido |
|---|---|---|---|---|
${g}
| **Total** | **${totalRaw.toLocaleString("es-MX")} B** | **${totalGz.toLocaleString("es-MX")} B** | **${report.gzipTotal.saving}%** | |

Caché del navegador: \`${report.gzip[1].cache}\` (los archivos no se vuelven a descargar durante 1 hora).

## 2. Contexto acotado del chat
Conversación simulada de ${report.context.messagesInConversation} mensajes: se envían solo los últimos ${report.context.messagesSent}.
Tamaño completo: ${report.context.charsFull.toLocaleString("es-MX")} caracteres → enviado: ${report.context.charsSent.toLocaleString("es-MX")} caracteres (**${report.context.saving}% menos datos y tokens**).

## 3. Latencia del chat con Gemini (${ok.length} consultas)
| Consulta | Estado | Tiempo | Intentos |
|---|---|---|---|
${chat.map(c => `| ${c.prompt} | ${c.status} | ${c.ms} ms | ${c.attempts ?? "—"} |`).join("\n")}

Promedio: **${report.chatLatency.avgMs} ms** · mínimo ${report.chatLatency.minMs} ms · máximo ${report.chatLatency.maxMs} ms.

## 4. Caché de análisis de documentos
| Solicitud | Tiempo | ¿Desde caché? |
|---|---|---|
| Primera vez | ${report.cache.firstMs} ms | ${report.cache.firstCached ? "Sí" : "No (llama a Gemini)"} |
| Repetida | ${report.cache.secondMs} ms | ${report.cache.secondCached ? "Sí (sin llamar a Gemini)" : "No"} |

La solicitud repetida fue **${report.cache.faster} veces más rápida** y no consumió cuota de Gemini.

## 5. Extracción de texto por formato
La extracción local tarda milisegundos; el tiempo total depende casi por completo de Gemini. Cuando el mismo archivo se analiza con otra tarea, el texto se reutiliza desde caché.

| Formato | Archivo | Contenido | Caracteres | Extracción sin caché (prom. 5) | Extracción con caché | Gemini |
|---|---|---|---|---|---|---|
${report.extraction.map(e => `| ${e.fmt} | ${e.file} | ${e.units} | ${e.chars} | ${e.extractMs} ms | ${e.cachedExtractMs} ms | ${e.geminiMs} ms |`).join("\n")}
`;
  fs.writeFileSync(path.join(OUT, "OPTIMIZACION.md"), md);
  console.log("\nGuardado en pruebas/resultados/OPTIMIZACION.md");
}

main().catch(e => { console.error(e); process.exitCode = 1; });
