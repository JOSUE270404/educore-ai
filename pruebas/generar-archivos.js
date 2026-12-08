// Genera archivos de prueba para la Biblioteca inteligente.
// Uso: node pruebas/generar-archivos.js
const fs = require("fs");
const path = require("path");
const AdmZip = require("adm-zip");

const OUT = path.join(__dirname, "archivos");
fs.mkdirSync(OUT, { recursive: true });

// ---------- PDF: fotosíntesis ----------
const pdfLines = [
  "La fotosintesis: proceso fundamental de la vida",
  "",
  "La fotosintesis es el proceso mediante el cual las plantas, las algas y algunas",
  "bacterias transforman la energia luminosa en energia quimica. Ocurre principalmente",
  "en los cloroplastos, organelos que contienen clorofila, el pigmento verde que absorbe",
  "la luz roja y azul.",
  "",
  "Ecuacion general: 6 CO2 + 6 H2O + luz -> C6H12O6 + 6 O2.",
  "",
  "Fase luminosa: ocurre en los tilacoides. La luz rompe moleculas de agua (fotolisis),",
  "se libera oxigeno y se producen ATP y NADPH.",
  "",
  "Fase oscura o ciclo de Calvin: ocurre en el estroma. Utiliza el ATP y el NADPH para",
  "fijar el dioxido de carbono mediante la enzima RuBisCO y producir glucosa.",
  "",
  "Factores que afectan la fotosintesis: intensidad de la luz, concentracion de CO2,",
  "temperatura y disponibilidad de agua.",
  "",
  "Importancia: produce el oxigeno de la atmosfera, es la base de las cadenas",
  "alimenticias y ayuda a reducir el CO2 del ambiente."
];

function buildPdf(lines) {
  const esc = s => s.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  const stream = ["BT", "/F1 11 Tf", "14 TL", "60 780 Td"]
    .concat(lines.map(l => `(${esc(l)}) Tj T*`)).concat(["ET"]).join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [];
  objects.forEach((obj, i) => {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += `${i + 1} 0 obj\n${obj}\nendobj\n`;
  });
  const xref = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.map(o => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, "latin1");
}

// ---------- DOCX: modelo OSI ----------
const xmlEsc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const docxParagraphs = [
  "El modelo OSI y sus siete capas",
  "El modelo OSI (Open Systems Interconnection) fue publicado por la ISO en 1984 como un marco de referencia para describir cómo se comunican los sistemas en una red.",
  "Capa 1, Física: transmite bits a través del medio (cables, fibra óptica, ondas de radio).",
  "Capa 2, Enlace de datos: organiza los bits en tramas y usa direcciones MAC. Ejemplo: Ethernet y los switches.",
  "Capa 3, Red: se encarga del direccionamiento lógico y el enrutamiento. Ejemplo: el protocolo IP y los routers.",
  "Capa 4, Transporte: garantiza la entrega de extremo a extremo. TCP es confiable y orientado a conexión; UDP es más rápido pero no garantiza la entrega.",
  "Capa 5, Sesión: establece, mantiene y termina las sesiones entre aplicaciones.",
  "Capa 6, Presentación: traduce, cifra y comprime los datos. Ejemplo: TLS y formatos como JPEG.",
  "Capa 7, Aplicación: es la más cercana al usuario. Ejemplos: HTTP, SMTP y DNS.",
  "Una regla mnemotécnica en inglés para recordar las capas de abajo hacia arriba es: Please Do Not Throw Sausage Pizza Away."
];

function buildDocx(paragraphs) {
  const zip = new AdmZip();
  zip.addFile("[Content_Types].xml", Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`));
  zip.addFile("_rels/.rels", Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`));
  const body = paragraphs.map(p => `<w:p><w:r><w:t xml:space="preserve">${xmlEsc(p)}</w:t></w:r></w:p>`).join("");
  zip.addFile("word/document.xml", Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`));
  return zip.toBuffer();
}

// ---------- PPTX: normalización de bases de datos ----------
const slides = [
  ["Normalización de bases de datos", "Proceso para organizar tablas y reducir la redundancia"],
  ["Primera forma normal (1FN)", "Cada columna contiene valores atómicos", "No hay grupos repetidos", "Cada registro tiene una clave primaria"],
  ["Segunda forma normal (2FN)", "Cumple 1FN", "Todos los atributos dependen de la clave primaria completa", "Elimina dependencias parciales"],
  ["Tercera forma normal (3FN)", "Cumple 2FN", "No existen dependencias transitivas", "Un atributo no clave no depende de otro atributo no clave"],
  ["Ventajas y desventajas", "Ventaja: menos redundancia e inconsistencias", "Desventaja: más tablas y más JOIN en las consultas"]
];

function buildPptx(slideList) {
  const zip = new AdmZip();
  const ns = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
  zip.addFile("[Content_Types].xml", Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/>${slideList.map((_, i) => `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`).join("")}</Types>`));
  slideList.forEach((lines, i) => {
    const paras = lines.map(l => `<a:p><a:r><a:t>${xmlEsc(l)}</a:t></a:r></a:p>`).join("");
    zip.addFile(`ppt/slides/slide${i + 1}.xml`, Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld ${ns}><p:cSld><p:spTree><p:sp><p:txBody>${paras}</p:txBody></p:sp></p:spTree></p:cSld></p:sld>`));
  });
  return zip.toBuffer();
}

fs.writeFileSync(path.join(OUT, "fotosintesis.pdf"), buildPdf(pdfLines));
fs.writeFileSync(path.join(OUT, "modelo-osi.docx"), buildDocx(docxParagraphs));
fs.writeFileSync(path.join(OUT, "normalizacion.pptx"), buildPptx(slides));

// Casos negativos
fs.writeFileSync(path.join(OUT, "vacio.pdf"), Buffer.alloc(0));
fs.writeFileSync(path.join(OUT, "no-permitido.txt"), "Este formato no está permitido.");
fs.writeFileSync(path.join(OUT, "falso.pdf"), "Esto es texto plano renombrado como PDF.");
fs.writeFileSync(path.join(OUT, "sin-texto.pdf"), buildPdf([" "]));
fs.writeFileSync(path.join(OUT, "grande.pdf"), Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(5 * 1024 * 1024, 32)]));

console.log("Archivos generados en", OUT);
console.log(fs.readdirSync(OUT).map(f => `${f} (${fs.statSync(path.join(OUT, f)).size} bytes)`).join("\n"));
