// Cliente compartido de Gemini: configuración, reintentos y traducción de errores.
const { GoogleGenAI } = require("@google/genai");

const DEFAULT_MODEL = "gemini-3.5-flash-lite";
const TEMPORARY_STATUS = [429, 500, 502, 503, 504];
const RETRY_DELAYS_MS = [1500, 3000]; // máximo 3 intentos en total

let cachedClient = null;
let cachedKey = null;

function getConfig() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;
  const configured = Boolean(apiKey) && apiKey !== "PEGA_AQUI_TU_API_KEY";
  return { apiKey, model, configured };
}

// Reutiliza la misma instancia del cliente entre peticiones (optimización).
function getClient() {
  const { apiKey, configured } = getConfig();
  if (!configured) return null;
  if (!cachedClient || cachedKey !== apiKey) {
    cachedClient = new GoogleGenAI({ apiKey });
    cachedKey = apiKey;
  }
  return cachedClient;
}

function getErrorStatus(error) {
  return Number(error?.status || error?.code || 0);
}

function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Llama a generateContent con reintentos limitados para errores temporales.
 * Devuelve { response, attempts, ms }.
 */
async function generate({ contents, config, label = "gemini" }) {
  const ai = getClient();
  if (!ai) {
    const error = new Error("Gemini no está configurado.");
    error.status = "NOT_CONFIGURED";
    throw error;
  }

  const { model } = getConfig();
  const started = Date.now();

  for (let attempt = 1; attempt <= RETRY_DELAYS_MS.length + 1; attempt++) {
    try {
      const response = await ai.models.generateContent({ model, contents, config });
      return { response, attempts: attempt, ms: Date.now() - started, model };
    } catch (error) {
      const status = getErrorStatus(error);
      const temporary = TEMPORARY_STATUS.includes(status);
      console.error(`[${label}] intento ${attempt} falló`, { status, message: error.message?.slice(0, 200) });

      if (!temporary || attempt > RETRY_DELAYS_MS.length) throw error;
      await wait(RETRY_DELAYS_MS[attempt - 1]);
    }
  }
}

// Convierte cualquier error de Gemini en { httpStatus, message } claro para el usuario.
function describeError(error) {
  if (error?.status === "NOT_CONFIGURED") {
    return { httpStatus: 503, message: "El servidor no tiene configurada la API Key de Gemini." };
  }
  const status = getErrorStatus(error);
  if (TEMPORARY_STATUS.includes(status)) {
    return {
      httpStatus: 503,
      message: status === 429
        ? "Se alcanzó el límite de solicitudes de Gemini. Espera un minuto y vuelve a intentarlo."
        : "Gemini está temporalmente saturado después de varios intentos. Espera un momento y vuelve a intentarlo."
    };
  }
  if (status === 401 || status === 403) return { httpStatus: 502, message: "La API Key de Gemini es inválida o no tiene permisos." };
  if (status === 404) return { httpStatus: 502, message: "El modelo configurado no está disponible. Revisa GEMINI_MODEL." };
  if (status === 400) return { httpStatus: 400, message: "Gemini rechazó la solicitud. Revisa el contenido enviado." };
  return { httpStatus: 500, message: "Ocurrió un error inesperado al consultar a Gemini." };
}

module.exports = { getConfig, generate, describeError, getErrorStatus };
