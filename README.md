# EDUCORE AI — Asistente Académico Inteligente

Aplicación web que integra **Google Gemini** para apoyar el estudio: un chat académico con contexto y una **Biblioteca inteligente** que analiza documentos PDF, DOCX y PPTX para generar resúmenes, cuestionarios de 10 preguntas, guías de estudio y respuestas basadas únicamente en el documento.

**Aplicación publicada:** https://educore-ai-eight.vercel.app · **Código:** https://github.com/JOSUE270404/educore-ai

Proyecto de la asignatura *Desarrollo de Aplicaciones Web Inteligentes* — Josué Nahum Alcántara Granados, ITGAM.

## Funcionalidades

| Módulo | Qué hace | Estado |
|---|---|---|
| Asistente IA | Chat con Gemini; envía los últimos 12 mensajes como contexto; respuestas con formato | Probado |
| Biblioteca inteligente | Sección propia en el menú. PDF, DOCX y PPTX → resumen, cuestionario (exactamente 10 preguntas), guía de estudio o pregunta sobre el documento | Probado (3 formatos × 4 tareas) |
| Materias | Accesos rápidos que inician una consulta por área | Funcional |
| Recursos educativos | Rutas de aprendizaje y recomendaciones generadas por la IA | Funcional |
| Historial | Conversaciones guardadas en el navegador (localStorage) | Funcional |
| Acerca de | Información del proyecto, tecnologías, privacidad y créditos | Funcional |

## Arquitectura

```
Navegador (HTML, CSS, JS)
   │  fetch JSON / multipart
   ▼
Express (src/app.js) ── gzip, límite de solicitudes, registro de tiempos
   ├── POST /api/chat               → src/routes/chat.js
   ├── POST /api/documents/analyze  → src/routes/documents.js
   │        multer (memoria) → validación → extracción (pdf-parse / mammoth / adm-zip) → caché
   └── GET  /api/health
   │
   ▼
src/lib/gemini.js  ── cliente @google/genai reutilizado, 3 intentos ante 429/5xx, errores claros
   │
   ▼
Google Gemini API (modelo definido en GEMINI_MODEL)
```

- **Local:** `server.js` arranca la app de `src/app.js`.
- **Vercel:** `api/index.js` exporta la misma app como función serverless; `public/` se sirve desde la CDN.

```
├── server.js             # servidor local
├── api/index.js          # entrada serverless (Vercel)
├── src/
│   ├── app.js            # Express: middlewares y rutas
│   ├── lib/gemini.js     # cliente Gemini, reintentos y errores
│   └── routes/
│       ├── chat.js       # POST /api/chat
│       └── documents.js  # POST /api/documents/analyze
├── public/               # interfaz (index.html, styles.css, app.js, library.js, markdown.js)
├── pruebas/              # pruebas automáticas, archivos de prueba y resultados
├── vercel.json
└── .env.example
```

## Requisitos

- Node.js 20.16 o superior (probado con Node 24).
- Una API Key de Gemini de [Google AI Studio](https://aistudio.google.com/apikey).

## Instalación local (Windows / PowerShell)

> En PowerShell usa `npm.cmd` si la política de ejecución bloquea `npm`.

```powershell
cd "$HOME\Desktop\EDUCORE_AI_CON_API_GEMINI"
npm.cmd install
Copy-Item .env.example .env
```

Abre `.env` y reemplaza `PEGA_AQUI_TU_API_KEY` por tu clave. **Nunca subas `.env` a GitHub ni lo compartas.**

```env
GEMINI_API_KEY=tu_clave_privada
GEMINI_MODEL=gemini-3.5-flash-lite
PORT=3001
```

Inicia el servidor y abre http://localhost:3001:

```powershell
npm.cmd run dev
```

## Pruebas

Con el servidor encendido, en otra terminal:

```powershell
node pruebas/generar-archivos.js   # crea los archivos de prueba
npm.cmd test                       # 36 pruebas integrales
node pruebas/medir-optimizacion.js # mediciones de rendimiento
```

Los resultados se guardan en `pruebas/resultados/` (`ULTIMOS_RESULTADOS.md` y `OPTIMIZACION.md`).
Para probar contra el sitio publicado: `$env:BASE_URL="https://tu-app.vercel.app"; npm.cmd test`.

## Despliegue en Vercel

```powershell
npx.cmd vercel login
npx.cmd vercel link
npx.cmd vercel env add GEMINI_API_KEY production
npx.cmd vercel env add GEMINI_MODEL production
npx.cmd vercel --prod
```

- `vercel env add` pide el valor en la terminal; escribe la clave tú mismo (no queda en el código).
- En Vercel el límite de archivo es **4 MB** (límite de las funciones serverless).

## Variables de entorno

| Variable | Obligatoria | Valor por defecto | Descripción |
|---|---|---|---|
| `GEMINI_API_KEY` | Sí | — | Clave privada de Gemini (solo en el servidor) |
| `GEMINI_MODEL` | No | `gemini-3.5-flash-lite` | Modelo de Gemini |
| `PORT` | No | `3001` | Puerto local |
| `MAX_UPLOAD_MB` | No | `4` | Tamaño máximo de documento |
| `RATE_LIMIT_PER_MIN` | No | `20` | Solicitudes por minuto por IP |

## Seguridad y privacidad

- La API Key solo vive en el servidor (`.env` o variables de Vercel); `.env` está en `.gitignore` y `.vercelignore`.
- Los documentos se procesan en memoria y no se guardan en disco.
- Se valida la extensión, la firma real del archivo (`%PDF` / ZIP), el tamaño, los archivos vacíos y los que no tienen texto.
- Límite de solicitudes por IP, encabezados de seguridad y respuestas de error sin detalles internos.
- Los registros guardan ruta, estado y tiempos, nunca el contenido de las preguntas o de los documentos.

## Limitaciones

- Los PDF escaneados (solo imagen) necesitan OCR y no se procesan.
- Se analizan como máximo 50,000 caracteres por documento.
- El historial vive solo en el navegador; no hay cuentas de usuario.
- Las respuestas de la IA son orientativas y deben verificarse con fuentes oficiales.
