// POST /api/documents/analyze — Biblioteca inteligente (PDF, DOCX, PPTX).
const crypto = require("crypto");
const path = require("path");
const multer = require("multer");
// pdf-parse 2.x (pdf.js moderno). La versión 1.1.1 mezclaba el texto entre
// documentos PDF sin identificador cuando se procesaban uno tras otro.
// Se carga solo al procesar un PDF: si falla en el servidor, el chat sigue funcionando.
let PDFParse = null;
function loadPdfParser() {
  if (!PDFParse) {
    // Dependencia nativa que pdf.js usa (DOMMatrix); el require explícito
    // también permite que Vercel la incluya en la función serverless.
    try { require("@napi-rs/canvas"); } catch (error) { console.error("[documents] @napi-rs/canvas no disponible:", error.message); }
    PDFParse = require("pdf-parse").PDFParse;
  }
  return PDFParse;
}
const mammoth = require("mammoth");
const AdmZip = require("adm-zip");
const { generate, describeError } = require("../lib/gemini");

const MAX_UPLOAD_MB = Number(process.env.MAX_UPLOAD_MB) || 4;
const MAX_TEXT_CHARS = 50000;
const MAX_QUESTION_CHARS = 500;
const ALLOWED = [".pdf", ".docx", ".pptx"];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_MB * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED.includes(ext)) return cb(new UserError(415, "Formato no permitido. Utiliza PDF, DOCX o PPTX."));
    cb(null, true);
  }
});

class UserError extends Error {
  constructor(httpStatus, message) {
    super(message);
    this.httpStatus = httpStatus;
  }
}

// ---------- Caché en memoria (optimización) ----------
// Evita volver a extraer el texto y volver a llamar a Gemini si se repite
// exactamente la misma solicitud (mismo archivo + misma tarea + misma pregunta).
const CACHE_TTL_MS = 60 * 60 * 1000;
const CACHE_MAX = 40;
const textCache = new Map();
const answerCache = new Map();

function cacheGet(map, key) {
  const item = map.get(key);
  if (!item) return null;
  if (Date.now() - item.time > CACHE_TTL_MS) { map.delete(key); return null; }
  return item.value;
}

function cacheSet(map, key, value) {
  if (map.size >= CACHE_MAX) map.delete(map.keys().next().value);
  map.set(key, { value, time: Date.now() });
}

// ---------- Extracción de texto ----------
function cleanText(text) {
  return String(text || "")
    .replace(/\u0000/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function decodeXml(text) {
  return text
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function checkSignature(buffer, ext) {
  const head = buffer.subarray(0, 4).toString("latin1");
  if (ext === ".pdf" && !head.startsWith("%PDF")) throw new UserError(422, "El archivo no es un PDF válido o está dañado.");
  if ((ext === ".docx" || ext === ".pptx") && !head.startsWith("PK")) {
    throw new UserError(422, `El archivo no es un ${ext.slice(1).toUpperCase()} válido o está dañado.`);
  }
}

async function extractText(file) {
  const ext = path.extname(file.originalname).toLowerCase();
  checkSignature(file.buffer, ext);

  try {
    if (ext === ".pdf") {
      const Parser = loadPdfParser();
      const parser = new Parser({ data: file.buffer });
      try {
        const result = await parser.getText();
        const text = result.text.replace(/^\s*-- \d+ of \d+ --\s*$/gm, ""); // quita separadores de página
        return { text: cleanText(text), units: `${result.total} página(s)` };
      } finally {
        await parser.destroy();
      }
    }

    if (ext === ".docx") {
      const result = await mammoth.extractRawText({ buffer: file.buffer });
      return { text: cleanText(result.value), units: "documento Word" };
    }

    // .pptx
    const zip = new AdmZip(file.buffer);
    const slides = zip.getEntries()
      .filter(entry => /^ppt\/slides\/slide\d+\.xml$/i.test(entry.entryName))
      .sort((a, b) => Number(a.entryName.match(/slide(\d+)/i)[1]) - Number(b.entryName.match(/slide(\d+)/i)[1]));

    if (!slides.length) throw new UserError(422, "La presentación no contiene diapositivas legibles.");

    const content = slides.map((slide, index) => {
      const xml = slide.getData().toString("utf8");
      const paragraphs = xml.split(/<\/a:p>/).map(p =>
        [...p.matchAll(/<a:t>([\s\S]*?)<\/a:t>/g)].map(m => decodeXml(m[1])).join("")
      ).filter(Boolean);
      return `DIAPOSITIVA ${index + 1}\n${paragraphs.join("\n")}`;
    });
    return { text: cleanText(content.join("\n\n")), units: `${slides.length} diapositiva(s)` };
  } catch (error) {
    if (error instanceof UserError) throw error;
    console.error("[documents] error de extracción:", error.message?.slice(0, 200));
    throw new UserError(422, "No se pudo leer el contenido del archivo. Verifica que no esté dañado ni protegido con contraseña.");
  }
}

// ---------- Instrucciones por tarea ----------
const SYSTEM_INSTRUCTION = `
Eres EDUCORE AI, un tutor académico universitario.
Responde en español, con claridad, estructura y rigor, usando formato Markdown.
No uses LaTeX ni signos $: escribe fórmulas en texto plano con subíndices Unicode (por ejemplo, 6 CO₂ + 6 H₂O → C₆H₁₂O₆ + 6 O₂).
El DOCUMENTO proporcionado es tu única fuente: no agregues datos que no aparezcan en él.
Si el documento no contiene la información necesaria, dilo explícitamente.
`.trim();

const TASKS = {
  summary: {
    title: "Resumen académico",
    prompt: "Elabora un resumen académico organizado con: ideas principales, conceptos clave (con una breve definición) y una conclusión.",
    maxOutputTokens: 2500
  },
  quiz: {
    title: "Cuestionario de 10 preguntas",
    prompt: "Crea un cuestionario de EXACTAMENTE 10 preguntas de opción múltiple sobre el documento. Cada pregunta debe tener 4 opciones, una sola correcta, y una explicación breve basada en el documento.",
    maxOutputTokens: 5000,
    json: true
  },
  guide: {
    title: "Guía de estudio",
    prompt: "Crea una guía de estudio organizada por temas, con conceptos importantes, definiciones, puntos que el estudiante debe repasar y 3 sugerencias de estudio.",
    maxOutputTokens: 3000
  },
  question: {
    title: "Respuesta sobre el documento",
    prompt: q => `Responde la siguiente pregunta usando únicamente el documento. Cita o parafrasea la parte del documento que respalda tu respuesta. Si el documento no contiene la respuesta, responde exactamente: "El documento no contiene información suficiente para responder esta pregunta." y no inventes nada.\n\nPREGUNTA: ${q}`,
    maxOutputTokens: 1500
  }
};

const QUIZ_SCHEMA = {
  type: "object",
  properties: {
    preguntas: {
      type: "array",
      minItems: 10,
      maxItems: 10,
      items: {
        type: "object",
        properties: {
          pregunta: { type: "string" },
          opciones: { type: "array", items: { type: "string" }, minItems: 4, maxItems: 4 },
          respuestaCorrecta: { type: "string", description: "Letra de la opción correcta: A, B, C o D" },
          explicacion: { type: "string" }
        },
        required: ["pregunta", "opciones", "respuestaCorrecta", "explicacion"]
      }
    }
  },
  required: ["preguntas"]
};

function quizToMarkdown(questions) {
  const letters = ["A", "B", "C", "D"];
  return questions.map((q, i) => [
    `### ${i + 1}. ${q.pregunta}`,
    ...q.opciones.map((o, j) => `- **${letters[j]})** ${String(o).replace(/^[A-D][\).:-]\s*/i, "")}`),
    "",
    `**Respuesta correcta:** ${String(q.respuestaCorrecta).trim().charAt(0).toUpperCase()}`,
    "",
    `*${q.explicacion}*`
  ].join("\n")).join("\n\n");
}

async function runTask(taskKey, question, documentText) {
  const task = TASKS[taskKey];
  const instruction = typeof task.prompt === "function" ? task.prompt(question) : task.prompt;
  const contents = `DOCUMENTO:\n"""\n${documentText}\n"""\n\nTAREA:\n${instruction}`;
  const config = {
    systemInstruction: SYSTEM_INSTRUCTION,
    temperature: task.json ? 0.4 : 0.5,
    maxOutputTokens: task.maxOutputTokens
  };

  if (!task.json) {
    const result = await generate({ label: `doc:${taskKey}`, contents, config });
    return { ...result, answer: result.response.text?.trim() };
  }

  // Cuestionario: salida JSON validada para garantizar exactamente 10 preguntas.
  config.responseMimeType = "application/json";
  config.responseJsonSchema = QUIZ_SCHEMA;
  let lastResult;
  for (let attempt = 1; attempt <= 2; attempt++) {
    lastResult = await generate({ label: "doc:quiz", contents, config });
    try {
      const data = JSON.parse(lastResult.response.text);
      const valid = Array.isArray(data.preguntas) && data.preguntas.length === 10 &&
        data.preguntas.every(q => q.pregunta && Array.isArray(q.opciones) && q.opciones.length === 4);
      if (valid) return { ...lastResult, answer: quizToMarkdown(data.preguntas), questionCount: 10 };
      console.error(`[doc:quiz] intento ${attempt}: cuestionario con ${data.preguntas?.length} preguntas, se repite.`);
    } catch {
      console.error(`[doc:quiz] intento ${attempt}: JSON inválido, se repite.`);
    }
  }
  throw new UserError(502, "No se pudo generar un cuestionario válido de 10 preguntas. Intenta de nuevo.");
}

// ---------- Handler ----------
module.exports = function documentsHandler(req, res) {
  upload.single("document")(req, res, async uploadError => {
    try {
      if (uploadError) {
        if (uploadError.code === "LIMIT_FILE_SIZE") throw new UserError(413, `El archivo supera el límite de ${MAX_UPLOAD_MB} MB.`);
        if (uploadError instanceof UserError) throw uploadError;
        throw new UserError(400, "No se pudo recibir el archivo. Intenta de nuevo.");
      }
      if (!req.file) throw new UserError(400, "Selecciona un documento antes de continuar.");
      if (!req.file.size) throw new UserError(422, "El archivo está vacío.");

      const taskKey = String(req.body.task || "summary");
      const question = String(req.body.question || "").trim().slice(0, MAX_QUESTION_CHARS);
      if (!TASKS[taskKey]) throw new UserError(400, "La operación solicitada no es válida.");
      if (taskKey === "question" && !question) throw new UserError(400, "Escribe la pregunta que deseas realizar.");

      const started = Date.now();
      const fileHash = crypto.createHash("sha256").update(req.file.buffer).digest("hex");
      const answerKey = `${fileHash}:${taskKey}:${question.toLowerCase()}`;

      const cachedAnswer = cacheGet(answerCache, answerKey);
      if (cachedAnswer) {
        return res.json({ ...cachedAnswer, filename: req.file.originalname, metrics: { ...cachedAnswer.metrics, totalMs: Date.now() - started, cached: true } });
      }

      // Extracción (también cacheada por archivo para reutilizarla entre tareas)
      const extractStart = Date.now();
      let extracted = cacheGet(textCache, fileHash);
      if (!extracted) {
        extracted = await extractText(req.file);
        cacheSet(textCache, fileHash, extracted);
      }
      const extractMs = Date.now() - extractStart;

      if (!extracted.text || extracted.text.length < 20) {
        throw new UserError(422, "No se encontró suficiente texto en el documento. Si es un PDF escaneado (imagen), necesita OCR.");
      }

      const truncated = extracted.text.length > MAX_TEXT_CHARS;
      const documentText = extracted.text.slice(0, MAX_TEXT_CHARS);

      const result = await runTask(taskKey, question, documentText);
      if (!result.answer) throw new UserError(502, "Gemini no generó una respuesta. Intenta de nuevo.");

      const payload = {
        answer: result.answer,
        title: TASKS[taskKey].title,
        task: taskKey,
        model: result.model,
        charactersAnalyzed: documentText.length,
        truncated,
        units: extracted.units,
        questionCount: result.questionCount,
        metrics: { extractMs, geminiMs: result.ms, attempts: result.attempts, tokens: result.response.usageMetadata?.totalTokenCount }
      };
      cacheSet(answerCache, answerKey, payload);
      res.locals.metrics = payload.metrics;

      return res.json({ ...payload, filename: req.file.originalname, metrics: { ...payload.metrics, totalMs: Date.now() - started, cached: false } });
    } catch (error) {
      if (error instanceof UserError) return res.status(error.httpStatus).json({ error: error.message });
      const { httpStatus, message } = describeError(error);
      return res.status(httpStatus).json({ error: message });
    }
  });
};

module.exports.MAX_UPLOAD_MB = MAX_UPLOAD_MB;
module.exports.extractText = extractText;
