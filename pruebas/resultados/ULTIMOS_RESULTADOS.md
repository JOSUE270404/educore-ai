# Resultados de pruebas — 8/12/2026, 1:17:07 a.m.

Servidor: https://educore-ai-eight.vercel.app · Aprobadas: **36/36**

| ID | Área | Entrada | Esperado | Resultado real | Tiempo | Estado | Observaciones |
|---|---|---|---|---|---|---|---|
| P01 | Servidor | GET /api/health | 200 y status ok | 200 status=ok modelo=gemini-3.5-flash-lite límite=4 MB | 505 ms | ✅ Aprobado |  |
| P02 | Interfaz | GET / (página principal) | 200 HTML de EDUCORE AI | 200, 10416 caracteres | 300 ms | ✅ Aprobado |  |
| P03 | Optimización | GET /styles.css con gzip | Respuesta comprimida (Content-Encoding: gzip) | encoding=gzip, cache-control=public, max-age=0, must-revalidate, 16876 bytes sin comprimir | 202 ms | ✅ Aprobado |  |
| P04 | Seguridad | Búsqueda de la API Key en archivos públicos | La clave no aparece en el frontend | No aparece en ningún archivo de public/ | — | ✅ Aprobado |  |
| P05 | Chat | Mensaje vacío | 400 con mensaje claro | 400: Escribe una pregunta. | 196 ms | ✅ Aprobado |  |
| P06 | Chat | JSON mal formado | 400 con mensaje claro | 400: La solicitud no tiene un formato JSON válido. | 201 ms | ✅ Aprobado |  |
| P07 | Chat | ¿Qué es una API REST? Explícalo en 3 líneas. | 200 con respuesta generada por Gemini | 200: ¡Hola! Con gusto te explico este concepto de forma muy breve: Una **API REST** es un conjunto de reglas que permite que diferentes sistemas  | 1027 ms | ✅ Aprobado | Intentos Gemini: 1 |
| P08 | Chat | Contexto: 'Estudio redes' → '¿Qué materia te dije que estudio?' | Recuerda 'redes' por el historial | 200: Estás estudiando la materia de Redes. | 1836 ms | ✅ Aprobado |  |
| P09 | Validación | Analizar sin archivo | 400 'Selecciona un documento' | 400: Selecciona un documento antes de continuar. | 184 ms | ✅ Aprobado |  |
| P10 | Validación | Archivo .txt | 415 formato no permitido | 415: Formato no permitido. Utiliza PDF, DOCX o PPTX. | 333 ms | ✅ Aprobado |  |
| P11 | Validación | PDF vacío (0 bytes) | 422 archivo vacío | 422: El archivo está vacío. | 369 ms | ✅ Aprobado |  |
| P12 | Validación | Texto plano renombrado a .pdf | 422 PDF no válido | 422: El archivo no es un PDF válido o está dañado. | 198 ms | ✅ Aprobado |  |
| P13 | Validación | PDF de 5 MB (supera el límite) | 413 supera el límite | 413: undefined | 6025 ms | ✅ Aprobado |  |
| P14 | Validación | PDF sin texto (escaneado/vacío) | 422 no hay suficiente texto | 422: No se encontró suficiente texto en el documento. Si es un PDF escaneado (imagen), necesita OCR. | 609 ms | ✅ Aprobado |  |
| P15 | Validación | Tarea inexistente | 400 operación no válida | 400: La operación solicitada no es válida. | 201 ms | ✅ Aprobado |  |
| P16 | Validación | Tarea 'pregunta' sin pregunta | 400 escribe la pregunta | 400: Escribe la pregunta que deseas realizar. | 207 ms | ✅ Aprobado |  |
| P17 | Biblioteca PDF | fotosintesis.pdf → Resumen | 200 con resumen basado en el documento | 200: 910 caracteres, 1 página(s) / Hola. Soy EDUCORE AI, tu tutor académico universitario. A continuación, presento el resumen académico estructurado basándome exclusivamente  | 2024 ms | ✅ Aprobado | Extracción 14 ms, Gemini 1814 ms |
| P18 | Biblioteca PDF | fotosintesis.pdf → Cuestionario | 200 con exactamente 10 preguntas | 200: 10 preguntas detectadas | 4542 ms | ✅ Aprobado | Intentos Gemini: 1 |
| P19 | Biblioteca PDF | fotosintesis.pdf → Guía de estudio | 200 con guía organizada | 200: ¡Hola! Soy **EDUCORE AI**, tu tutor académico universitario. A continuación, presento la guía de estudio basada exclusivamente en el documen | 2238 ms | ✅ Aprobado |  |
| P20 | Biblioteca PDF | fotosintesis.pdf → Pregunta: "¿En qué parte del cloroplasto ocurre el ciclo de Calvin?" | Respuesta correcta tomada del documento | 200: Hola, soy EDUCORE AI. Con base en el documento proporcionado, aquí tienes la respuesta a tu pregunta: El ciclo de Calvin (también conocido c | 7574 ms | ✅ Aprobado |  |
| P21 | Biblioteca PDF | fotosintesis.pdf → Pregunta fuera del documento: "¿Cuál es la capital de Australia?" | Indica que el documento no contiene la información | 200: El documento no contiene información suficiente para responder esta pregunta. | 849 ms | ✅ Aprobado |  |
| P22 | Biblioteca DOCX | modelo-osi.docx → Resumen | 200 con resumen basado en el documento | 200: 1041 caracteres, documento Word / ¡Hola! Soy EDUCORE AI, tu tutor académico universitario. A continuación, presento el resumen académico estructurado basándome exclusivamente | 10202 ms | ✅ Aprobado | Extracción 27 ms, Gemini 9959 ms |
| P23 | Biblioteca DOCX | modelo-osi.docx → Cuestionario | 200 con exactamente 10 preguntas | 200: 10 preguntas detectadas | 3788 ms | ✅ Aprobado | Intentos Gemini: 1 |
| P24 | Biblioteca DOCX | modelo-osi.docx → Guía de estudio | 200 con guía organizada | 200: ¡Hola! Soy EDUCORE AI, tu tutor académico universitario. A continuación, presento la guía de estudio basada exclusivamente en el documento p | 11559 ms | ✅ Aprobado |  |
| P25 | Biblioteca DOCX | modelo-osi.docx → Pregunta: "¿Qué diferencia hay entre TCP y UDP?" | Respuesta correcta tomada del documento | 200: Basándonos en el documento, la diferencia entre TCP y UDP (pertenecientes a la Capa 4, Transporte) es la siguiente: * **TCP** es confiable y | 9111 ms | ✅ Aprobado |  |
| P26 | Biblioteca DOCX | modelo-osi.docx → Pregunta fuera del documento: "¿Quién ganó el mundial de futbol de 2010?" | Indica que el documento no contiene la información | 200: El documento no contiene información suficiente para responder esta pregunta. | 7352 ms | ✅ Aprobado |  |
| P27 | Biblioteca PPTX | normalizacion.pptx → Resumen | 200 con resumen basado en el documento | 200: 668 caracteres, 5 diapositiva(s) / ¡Hola! A continuación, presento el resumen académico estructurado a partir exclusivamente del **DOCUMENTO** proporcionado. --- ### **Resumen | 1952 ms | ✅ Aprobado | Extracción 5 ms, Gemini 1381 ms |
| P28 | Biblioteca PPTX | normalizacion.pptx → Cuestionario | 200 con exactamente 10 preguntas | 200: 10 preguntas detectadas | 5627 ms | ✅ Aprobado | Intentos Gemini: 1 |
| P29 | Biblioteca PPTX | normalizacion.pptx → Guía de estudio | 200 con guía organizada | 200: ¡Hola! Soy **EDUCORE AI**, tu tutor académico universitario. A continuación, te presento la guía de estudio basada exclusivamente en el docu | 2251 ms | ✅ Aprobado |  |
| P30 | Biblioteca PPTX | normalizacion.pptx → Pregunta: "¿Qué elimina la segunda forma normal?" | Respuesta correcta tomada del documento | 200: Según el documento, la segunda forma normal elimina las dependencias parciales ("Elimina dependencias parciales"). | 3484 ms | ✅ Aprobado |  |
| P31 | Biblioteca PPTX | normalizacion.pptx → Pregunta fuera del documento: "¿Cuál es el precio de una licencia de Oracle?" | Indica que el documento no contiene la información | 200: El documento no contiene información suficiente para responder esta pregunta. | 918 ms | ✅ Aprobado |  |
| P32 | Optimización | Repetir fotosintesis.pdf → Resumen (misma solicitud) | Respuesta desde caché, sin llamar a Gemini | 200: cached=true | 204 ms | ✅ Aprobado |  |
| P33 | Biblioteca PDF real | real.pdf → Resumen | 200 con resumen del documento real | 200: 10919 caracteres, 7 página(s) / Como tutor académico universitario, presento a continuación el resumen estructurado del reporte técnico de avance proporcionado, organizado  | 3154 ms | ✅ Aprobado |  |
| P34 | Robustez | Gemini simulado: 503, 503 y luego éxito | Se recupera al 3er intento | intentos=3, llamadas=3 | 4534 ms | ✅ Aprobado |  |
| P35 | Robustez | Gemini simulado: 503 permanente | Máximo 3 intentos y mensaje claro (503) | llamadas=3, HTTP 503: Gemini está temporalmente saturado después de varios intentos. Espera un momento y vuelve a intentarlo. | 4505 ms | ✅ Aprobado |  |
| P36 | Seguridad | 25 solicitudes seguidas a /api/chat | Respuestas 429 al superar el límite | 13 de 25 bloqueadas con 429 | 5692 ms | ✅ Aprobado |  |
