// Genera docs/arquitectura.png (diagrama de arquitectura de EDUCORE AI).
// Uso: node docs/generar-diagrama.js
const fs = require("fs");
const path = require("path");
const { createCanvas } = require("@napi-rs/canvas");

const W = 1600, H = 1000, S = 2;
const canvas = createCanvas(W * S, H * S);
const c = canvas.getContext("2d");
c.scale(S, S);
c.fillStyle = "#ffffff";
c.fillRect(0, 0, W, H);

const C = { navy: "#1b2a4a", purple: "#7357e8", lilac: "#efeaff", blue: "#e8f1fd", green: "#e7f6ef", amber: "#fff4e3", gray: "#5b6276", line: "#9aa1b5" };

function box(x, y, w, h, fill, stroke, title, lines = [], titleColor = C.navy) {
  c.fillStyle = fill; c.strokeStyle = stroke; c.lineWidth = 2;
  c.beginPath(); c.roundRect(x, y, w, h, 14); c.fill(); c.stroke();
  c.fillStyle = titleColor; c.font = "bold 21px Arial"; c.textAlign = "center";
  c.fillText(title, x + w / 2, y + 34);
  c.fillStyle = C.gray; c.font = "16px Arial";
  lines.forEach((l, i) => c.fillText(l, x + w / 2, y + 62 + i * 22));
}

function arrow(x1, y1, x2, y2, label, offset = 0) {
  c.strokeStyle = C.line; c.fillStyle = C.line; c.lineWidth = 2.5;
  c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
  const a = Math.atan2(y2 - y1, x2 - x1);
  c.beginPath(); c.moveTo(x2, y2);
  c.lineTo(x2 - 13 * Math.cos(a - 0.4), y2 - 13 * Math.sin(a - 0.4));
  c.lineTo(x2 - 13 * Math.cos(a + 0.4), y2 - 13 * Math.sin(a + 0.4));
  c.closePath(); c.fill();
  if (label) {
    c.fillStyle = "#454b5e"; c.font = "italic 15px Arial"; c.textAlign = "left";
    c.fillText(label, (x1 + x2) / 2 + 10 + offset, (y1 + y2) / 2 + 5);
  }
}

c.fillStyle = C.navy; c.font = "bold 30px Arial"; c.textAlign = "center";
c.fillText("EDUCORE AI — Arquitectura de la aplicación", W / 2, 48);

// Capa cliente
box(500, 80, 600, 120, C.lilac, C.purple, "NAVEGADOR (Frontend)", ["index.html · styles.css · app.js · library.js · markdown.js", "Chat, Biblioteca, Materias, Recursos, Historial (localStorage), Acerca de"]);

arrow(800, 200, 800, 268, "HTTPS · JSON / multipart (archivo)");

// Plataforma
c.setLineDash([8, 6]); c.strokeStyle = "#b9bfd0"; c.lineWidth = 2;
c.beginPath(); c.roundRect(60, 270, 1480, 520, 18); c.stroke(); c.setLineDash([]);
c.fillStyle = "#8a90a3"; c.font = "bold 16px Arial"; c.textAlign = "left";
c.fillText("Vercel (CDN para public/ + función serverless api/index.js)  ·  Local: server.js en http://localhost:3001", 80, 298);

box(420, 315, 760, 130, C.blue, "#5b8fd6", "EXPRESS — src/app.js", ["Compresión gzip · Caché de estáticos · Límite de solicitudes por IP", "Encabezados de seguridad · Registro de tiempos (sin contenido privado)", "Rutas: POST /api/chat · POST /api/documents/analyze · GET /api/health"]);

arrow(640, 445, 330, 515);
arrow(800, 445, 800, 515);

box(110, 515, 440, 150, C.green, "#3aa57c", "src/routes/chat.js", ["Valida mensajes (vacíos, roles, longitud)", "Contexto acotado: últimos 12 mensajes", "Instrucción de sistema académica"]);
box(580, 515, 440, 240, C.green, "#3aa57c", "src/routes/documents.js", ["multer en memoria · máx. 4 MB", "Valida extensión, firma real y archivo vacío", "Extracción: pdf-parse (PDF) · mammoth (DOCX)", "adm-zip (PPTX) · recorte a 50,000 caracteres", "Caché de texto y de respuestas (SHA-256)", "Cuestionario JSON validado: 10 preguntas"]);
box(1050, 515, 440, 150, C.amber, "#d59a3a", "src/lib/gemini.js", ["Cliente @google/genai reutilizado", "Hasta 3 intentos ante 429/500/502/503/504", "Errores traducidos a mensajes claros"]);

arrow(1020, 600, 1048, 600);
// chat.js → gemini.js (por debajo del bloque de documentos)
c.strokeStyle = C.line; c.lineWidth = 2.5;
c.beginPath(); c.moveTo(330, 665); c.lineTo(330, 782); c.lineTo(1150, 782); c.stroke();
arrow(1150, 782, 1150, 667);
c.fillStyle = "#454b5e"; c.font = "italic 15px Arial"; c.textAlign = "left";
c.fillText("ambas rutas llaman a Gemini mediante gemini.js", 350, 775);

// Gemini
arrow(1270, 665, 1270, 838, "API Key (variable de entorno)", 0);
box(1020, 840, 500, 120, "#f6f0ff", C.purple, "GOOGLE GEMINI API", ["Modelo: GEMINI_MODEL (gemini-3.5-flash-lite)", "generateContent → texto / JSON"], C.purple);

box(80, 840, 880, 120, "#f7f8fb", "#c5c9d6", "Configuración y seguridad", [".env (local) / Variables de entorno (Vercel): GEMINI_API_KEY, GEMINI_MODEL", "La clave nunca llega al navegador · .env excluido de Git y de Vercel"]);

const out = path.join(__dirname, "arquitectura.png");
fs.writeFileSync(out, canvas.toBuffer("image/png"));
console.log("Diagrama guardado en", out);
