// POST /api/chat — consulta académica conversacional.
const { generate, describeError } = require("../lib/gemini");

const SYSTEM_INSTRUCTION = `
Eres EDUCORE AI, un asistente virtual académico amable, claro y responsable.
Ayudas a estudiantes con explicaciones, orientación de estudio y organización académica.

Reglas:
- Responde siempre en español.
- Explica paso a paso cuando sea útil y utiliza ejemplos sencillos.
- Usa formato Markdown sencillo (títulos, listas, negritas) cuando mejore la lectura.
- No uses LaTeX ni signos $: escribe fórmulas en texto plano con símbolos Unicode (x², H₂O, →, ≤, √).
- No inventes horarios, calificaciones, trámites ni políticas escolares: indica que el estudiante debe consultarlos con su institución.
- Si no sabes algo con certeza, dilo.
Tu objetivo es ayudar a comprender y aprender.
`.trim();

const MAX_MESSAGES = 12;      // contexto acotado: solo los últimos 12 mensajes
const MAX_CHARS = 4000;       // longitud máxima por mensaje

module.exports = async function chatHandler(req, res) {
  const messages = Array.isArray(req.body?.messages) ? req.body.messages : [];

  const safeMessages = messages
    .filter(m => m && ["user", "model"].includes(m.role) && typeof m.text === "string" && m.text.trim())
    .slice(-MAX_MESSAGES)
    .map(m => ({ role: m.role, parts: [{ text: m.text.slice(0, MAX_CHARS) }] }));

  if (!safeMessages.length || safeMessages[safeMessages.length - 1].role !== "user") {
    return res.status(400).json({ error: "Escribe una pregunta." });
  }

  try {
    const { response, attempts, ms, model } = await generate({
      label: "chat",
      contents: safeMessages,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        temperature: 0.65,
        maxOutputTokens: 1200
      }
    });

    const answer = response.text?.trim();
    if (!answer) return res.status(502).json({ error: "Gemini no devolvió una respuesta. Intenta reformular tu pregunta." });

    res.locals.metrics = { geminiMs: ms, attempts, tokens: response.usageMetadata?.totalTokenCount };
    return res.json({ answer, model, metrics: { ms, attempts } });
  } catch (error) {
    const { httpStatus, message } = describeError(error);
    return res.status(httpStatus).json({ error: message });
  }
};
