// Pruebas integrales de EDUCORE AI contra un servidor en ejecución.
// Uso (con el servidor encendido):  npm.cmd test
// Variables opcionales: BASE_URL (por defecto http://localhost:3001), REAL_PDF (ruta a un PDF real).
const fs = require("fs");
const path = require("path");

const BASE = process.env.BASE_URL || "http://localhost:3001";
const FILES = path.join(__dirname, "archivos");
const RESULTS_DIR = path.join(__dirname, "resultados");
const results = [];

function file(name) {
  return path.join(FILES, name);
}

// El servidor limita a RATE_LIMIT_PER_MIN solicitudes por minuto (protección probada aparte).
// Si una prueba funcional choca con ese límite, se espera a que se libere la ventana y se repite una vez,
// para medir la función y no el limitador.
async function withRateWait(send) {
  let result = await send();
  if (result.status === 429) {
    console.log("  [límite de solicitudes alcanzado: se espera 61 s y se repite]");
    await new Promise(r => setTimeout(r, 61000));
    result = await send();
  }
  return result;
}

function postDocument({ filePath, filename, task, question }) {
  return withRateWait(async () => {
    const form = new FormData();
    if (filePath) form.append("document", new Blob([fs.readFileSync(filePath)]), filename || path.basename(filePath));
    if (task) form.append("task", task);
    if (question) form.append("question", question);
    const t = Date.now();
    const res = await fetch(`${BASE}/api/documents/analyze`, { method: "POST", body: form });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data, ms: Date.now() - t };
  });
}

async function sendChat(body, raw = false) {
  const t = Date.now();
  const res = await fetch(`${BASE}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: raw ? body : JSON.stringify(body)
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data, ms: Date.now() - t };
}

function postChat(body, raw = false) {
  return withRateWait(() => sendChat(body, raw));
}

async function test(id, area, input, expected, fn) {
  process.stdout.write(`${id} ${input} ... `);
  try {
    const { pass, actual, ms, note } = await fn();
    results.push({ id, area, input, expected, actual, pass, ms, note: note || "" });
    console.log(pass ? "APROBADO" : "FALLIDO", ms != null ? `(${ms} ms)` : "", pass ? "" : `-> ${actual}`);
  } catch (error) {
    results.push({ id, area, input, expected, actual: `Excepción: ${error.message}`, pass: false, ms: null, note: "" });
    console.log("FALLIDO (excepción)", error.message);
  }
}

const short = s => String(s || "").replace(/\s+/g, " ").slice(0, 140);
const countQuestions = md => (String(md).match(/^###\s+\d+\./gm) || []).length;

async function main() {
  console.log(`Probando ${BASE}\n`);

  // ---------- Servidor e interfaz ----------
  await test("P01", "Servidor", "GET /api/health", "200 y status ok", async () => {
    const t = Date.now();
    const r = await fetch(`${BASE}/api/health`);
    const d = await r.json();
    return { pass: r.status === 200 && d.status === "ok", actual: `${r.status} status=${d.status} modelo=${d.model} límite=${d.maxUploadMB} MB`, ms: Date.now() - t };
  });

  await test("P02", "Interfaz", "GET / (página principal)", "200 HTML de EDUCORE AI", async () => {
    const t = Date.now();
    const r = await fetch(`${BASE}/`);
    const html = await r.text();
    return { pass: r.status === 200 && html.includes("EDUCORE"), actual: `${r.status}, ${html.length} caracteres`, ms: Date.now() - t };
  });

  await test("P03", "Optimización", "GET /styles.css con gzip", "Respuesta comprimida (Content-Encoding: gzip)", async () => {
    const t = Date.now();
    const r = await fetch(`${BASE}/styles.css`, { headers: { "Accept-Encoding": "gzip" } });
    const body = await r.text();
    const enc = r.headers.get("content-encoding");
    return { pass: enc === "gzip", actual: `encoding=${enc}, cache-control=${r.headers.get("cache-control")}, ${body.length} bytes sin comprimir`, ms: Date.now() - t };
  });

  await test("P04", "Seguridad", "Búsqueda de la API Key en archivos públicos", "La clave no aparece en el frontend", async () => {
    const key = (fs.readFileSync(path.join(__dirname, "..", ".env"), "utf8").match(/^GEMINI_API_KEY=(.*)$/m) || [])[1]?.trim();
    const pub = path.join(__dirname, "..", "public");
    const leaked = fs.readdirSync(pub).some(f => key && fs.readFileSync(path.join(pub, f), "utf8").includes(key));
    return { pass: Boolean(key) && !leaked, actual: leaked ? "LA CLAVE APARECE EN public/" : "No aparece en ningún archivo de public/", ms: null };
  });

  // ---------- Chat ----------
  await test("P05", "Chat", "Mensaje vacío", "400 con mensaje claro", async () => {
    const r = await postChat({ messages: [] });
    return { pass: r.status === 400, actual: `${r.status}: ${r.data.error}`, ms: r.ms };
  });

  await test("P06", "Chat", "JSON mal formado", "400 con mensaje claro", async () => {
    const r = await postChat("{esto no es json", true);
    return { pass: r.status === 400, actual: `${r.status}: ${r.data.error}`, ms: r.ms };
  });

  await test("P07", "Chat", "¿Qué es una API REST? Explícalo en 3 líneas.", "200 con respuesta generada por Gemini", async () => {
    const r = await postChat({ messages: [{ role: "user", text: "¿Qué es una API REST? Explícalo en 3 líneas." }] });
    return { pass: r.status === 200 && /API|REST/i.test(r.data.answer || ""), actual: `${r.status}: ${short(r.data.answer || r.data.error)}`, ms: r.ms, note: `Intentos Gemini: ${r.data.metrics?.attempts}` };
  });

  await test("P08", "Chat", "Contexto: 'Estudio redes' → '¿Qué materia te dije que estudio?'", "Recuerda 'redes' por el historial", async () => {
    const r = await postChat({ messages: [
      { role: "user", text: "Hola, estoy estudiando la materia de Redes." },
      { role: "model", text: "¡Excelente! ¿En qué tema de Redes te ayudo?" },
      { role: "user", text: "¿Qué materia te dije que estoy estudiando? Responde en una línea." }
    ] });
    return { pass: r.status === 200 && /redes/i.test(r.data.answer || ""), actual: `${r.status}: ${short(r.data.answer || r.data.error)}`, ms: r.ms };
  });

  // ---------- Validaciones de documentos ----------
  await test("P09", "Validación", "Analizar sin archivo", "400 'Selecciona un documento'", async () => {
    const r = await postDocument({ task: "summary" });
    return { pass: r.status === 400, actual: `${r.status}: ${r.data.error}`, ms: r.ms };
  });

  await test("P10", "Validación", "Archivo .txt", "415 formato no permitido", async () => {
    const r = await postDocument({ filePath: file("no-permitido.txt"), task: "summary" });
    return { pass: r.status === 415, actual: `${r.status}: ${r.data.error}`, ms: r.ms };
  });

  await test("P11", "Validación", "PDF vacío (0 bytes)", "422 archivo vacío", async () => {
    const r = await postDocument({ filePath: file("vacio.pdf"), task: "summary" });
    return { pass: r.status === 422, actual: `${r.status}: ${r.data.error}`, ms: r.ms };
  });

  await test("P12", "Validación", "Texto plano renombrado a .pdf", "422 PDF no válido", async () => {
    const r = await postDocument({ filePath: file("falso.pdf"), task: "summary" });
    return { pass: r.status === 422, actual: `${r.status}: ${r.data.error}`, ms: r.ms };
  });

  await test("P13", "Validación", "PDF de 5 MB (supera el límite)", "413 supera el límite", async () => {
    const r = await postDocument({ filePath: file("grande.pdf"), task: "summary" });
    return { pass: r.status === 413, actual: `${r.status}: ${r.data.error}`, ms: r.ms };
  });

  await test("P14", "Validación", "PDF sin texto (escaneado/vacío)", "422 no hay suficiente texto", async () => {
    const r = await postDocument({ filePath: file("sin-texto.pdf"), task: "summary" });
    return { pass: r.status === 422, actual: `${r.status}: ${r.data.error}`, ms: r.ms };
  });

  await test("P15", "Validación", "Tarea inexistente", "400 operación no válida", async () => {
    const r = await postDocument({ filePath: file("fotosintesis.pdf"), task: "hackear" });
    return { pass: r.status === 400, actual: `${r.status}: ${r.data.error}`, ms: r.ms };
  });

  await test("P16", "Validación", "Tarea 'pregunta' sin pregunta", "400 escribe la pregunta", async () => {
    const r = await postDocument({ filePath: file("fotosintesis.pdf"), task: "question" });
    return { pass: r.status === 400, actual: `${r.status}: ${r.data.error}`, ms: r.ms };
  });

  // ---------- Biblioteca: 3 formatos x 4 tareas ----------
  const docs = [
    { name: "fotosintesis.pdf", fmt: "PDF", ask: "¿En qué parte del cloroplasto ocurre el ciclo de Calvin?", expect: /estroma/i, absent: "¿Cuál es la capital de Australia?" },
    { name: "modelo-osi.docx", fmt: "DOCX", ask: "¿Qué diferencia hay entre TCP y UDP?", expect: /TCP[\s\S]*UDP|UDP[\s\S]*TCP/i, absent: "¿Quién ganó el mundial de futbol de 2010?" },
    { name: "normalizacion.pptx", fmt: "PPTX", ask: "¿Qué elimina la segunda forma normal?", expect: /dependencias? parcial/i, absent: "¿Cuál es el precio de una licencia de Oracle?" }
  ];
  let n = 17;
  const id = () => `P${String(n++).padStart(2, "0")}`;

  for (const d of docs) {
    await test(id(), `Biblioteca ${d.fmt}`, `${d.name} → Resumen`, "200 con resumen basado en el documento", async () => {
      const r = await postDocument({ filePath: file(d.name), task: "summary" });
      return { pass: r.status === 200 && r.data.answer?.length > 100, actual: `${r.status}: ${r.data.charactersAnalyzed} caracteres, ${r.data.units} | ${short(r.data.answer || r.data.error)}`, ms: r.ms, note: `Extracción ${r.data.metrics?.extractMs} ms, Gemini ${r.data.metrics?.geminiMs} ms` };
    });
    await test(id(), `Biblioteca ${d.fmt}`, `${d.name} → Cuestionario`, "200 con exactamente 10 preguntas", async () => {
      const r = await postDocument({ filePath: file(d.name), task: "quiz" });
      const count = countQuestions(r.data.answer);
      return { pass: r.status === 200 && count === 10, actual: `${r.status}: ${count} preguntas detectadas`, ms: r.ms, note: `Intentos Gemini: ${r.data.metrics?.attempts}` };
    });
    await test(id(), `Biblioteca ${d.fmt}`, `${d.name} → Guía de estudio`, "200 con guía organizada", async () => {
      const r = await postDocument({ filePath: file(d.name), task: "guide" });
      return { pass: r.status === 200 && r.data.answer?.length > 100, actual: `${r.status}: ${short(r.data.answer || r.data.error)}`, ms: r.ms };
    });
    await test(id(), `Biblioteca ${d.fmt}`, `${d.name} → Pregunta: "${d.ask}"`, "Respuesta correcta tomada del documento", async () => {
      const r = await postDocument({ filePath: file(d.name), task: "question", question: d.ask });
      return { pass: r.status === 200 && d.expect.test(r.data.answer || ""), actual: `${r.status}: ${short(r.data.answer || r.data.error)}`, ms: r.ms };
    });
    await test(id(), `Biblioteca ${d.fmt}`, `${d.name} → Pregunta fuera del documento: "${d.absent}"`, "Indica que el documento no contiene la información", async () => {
      const r = await postDocument({ filePath: file(d.name), task: "question", question: d.absent });
      return { pass: r.status === 200 && /no contiene informaci[oó]n suficiente/i.test(r.data.answer || ""), actual: `${r.status}: ${short(r.data.answer || r.data.error)}`, ms: r.ms };
    });
  }

  // ---------- Optimización: caché ----------
  await test(id(), "Optimización", "Repetir fotosintesis.pdf → Resumen (misma solicitud)", "Respuesta desde caché, sin llamar a Gemini", async () => {
    const r = await postDocument({ filePath: file("fotosintesis.pdf"), task: "summary" });
    return { pass: r.status === 200 && r.data.metrics?.cached === true, actual: `${r.status}: cached=${r.data.metrics?.cached}`, ms: r.ms };
  });

  // ---------- Documento real ----------
  if (process.env.REAL_PDF && fs.existsSync(process.env.REAL_PDF)) {
    await test(id(), "Biblioteca PDF real", `${path.basename(process.env.REAL_PDF)} → Resumen`, "200 con resumen del documento real", async () => {
      const r = await postDocument({ filePath: process.env.REAL_PDF, filename: "documento-real.pdf", task: "summary" });
      return { pass: r.status === 200 && r.data.answer?.length > 100, actual: `${r.status}: ${r.data.charactersAnalyzed} caracteres, ${r.data.units} | ${short(r.data.answer || r.data.error)}`, ms: r.ms };
    });
  }

  // ---------- Reintentos ante errores temporales (prueba unitaria con Gemini simulado) ----------
  await test(id(), "Robustez", "Gemini simulado: 503, 503 y luego éxito", "Se recupera al 3er intento", async () => {
    const { generate, attemptsLog } = loadGeminiWithFake([503, 503, "ok"]);
    const t = Date.now();
    const r = await generate({ contents: "x", label: "simulado" });
    return { pass: r.attempts === 3 && r.response.text === "ok", actual: `intentos=${r.attempts}, llamadas=${attemptsLog.length}`, ms: Date.now() - t };
  });

  await test(id(), "Robustez", "Gemini simulado: 503 permanente", "Máximo 3 intentos y mensaje claro (503)", async () => {
    const { generate, describeError, attemptsLog } = loadGeminiWithFake([503, 503, 503, 503]);
    const t = Date.now();
    try {
      await generate({ contents: "x", label: "simulado" });
      return { pass: false, actual: "No lanzó error" };
    } catch (e) {
      const d = describeError(e);
      return { pass: attemptsLog.length === 3 && d.httpStatus === 503, actual: `llamadas=${attemptsLog.length}, HTTP ${d.httpStatus}: ${d.message}`, ms: Date.now() - t };
    }
  });

  // ---------- Límite de solicitudes (al final: bloquea por un minuto) ----------
  await test(id(), "Seguridad", "25 solicitudes seguidas a /api/chat", "Respuestas 429 al superar el límite", async () => {
    const t = Date.now();
    const statuses = [];
    for (let i = 0; i < 25; i++) statuses.push((await sendChat({ messages: [] })).status);
    const blocked = statuses.filter(s => s === 429).length;
    return { pass: blocked > 0, actual: `${blocked} de 25 bloqueadas con 429`, ms: Date.now() - t };
  });

  // ---------- Guardar resultados ----------
  fs.mkdirSync(RESULTS_DIR, { recursive: true });
  const passed = results.filter(r => r.pass).length;
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const isLocal = /localhost|127.0.0.1/.test(BASE);
  fs.writeFileSync(path.join(RESULTS_DIR, isLocal ? `resultados-${stamp}.json` : "produccion.json"), JSON.stringify({ base: BASE, date: new Date().toISOString(), passed, total: results.length, results }, null, 2));

  const md = [
    `# Resultados de pruebas — ${new Date().toLocaleString("es-MX")}`,
    "", `Servidor: ${BASE} · Aprobadas: **${passed}/${results.length}**`, "",
    "| ID | Área | Entrada | Esperado | Resultado real | Tiempo | Estado | Observaciones |",
    "|---|---|---|---|---|---|---|---|",
    ...results.map(r => `| ${r.id} | ${r.area} | ${r.input.replace(/\|/g, "/")} | ${r.expected} | ${String(r.actual).replace(/\|/g, "/")} | ${r.ms != null ? r.ms + " ms" : "—"} | ${r.pass ? "✅ Aprobado" : "❌ Fallido"} | ${r.note} |`)
  ].join("\n");
  fs.writeFileSync(path.join(RESULTS_DIR, "ULTIMOS_RESULTADOS.md"), md + "\n");

  console.log(`\nAprobadas: ${passed}/${results.length}. Resultados en pruebas/resultados/`);
  process.exitCode = passed === results.length ? 0 : 1;
}

// Carga src/lib/gemini.js sustituyendo el SDK por uno falso que falla según "plan".
function loadGeminiWithFake(plan) {
  const sdkPath = require.resolve("@google/genai", { paths: [path.join(__dirname, "..")] });
  const geminiPath = require.resolve("../src/lib/gemini");
  const attemptsLog = [];
  const originalSdk = require.cache[sdkPath];
  require.cache[sdkPath] = {
    id: sdkPath, filename: sdkPath, loaded: true,
    exports: {
      GoogleGenAI: class {
        constructor() {
          this.models = {
            generateContent: async () => {
              const step = plan[attemptsLog.length];
              attemptsLog.push(step);
              if (typeof step === "number") { const e = new Error(`Simulado ${step}`); e.status = step; throw e; }
              return { text: step };
            }
          };
        }
      }
    }
  };
  delete require.cache[geminiPath];
  const prevKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "clave-simulada";
  const mod = require(geminiPath);
  process.env.GEMINI_API_KEY = prevKey;
  // Restaurar para no afectar otras pruebas
  delete require.cache[geminiPath];
  if (originalSdk) require.cache[sdkPath] = originalSdk; else delete require.cache[sdkPath];
  // La clave simulada debe seguir activa durante la llamada:
  return {
    attemptsLog,
    describeError: mod.describeError,
    generate: async args => {
      const saved = process.env.GEMINI_API_KEY;
      process.env.GEMINI_API_KEY = "clave-simulada";
      try { return await mod.generate(args); } finally { process.env.GEMINI_API_KEY = saved; }
    }
  };
}

main();
