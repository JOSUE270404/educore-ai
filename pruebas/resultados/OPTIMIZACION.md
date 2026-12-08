# Evidencias de optimización — 8/12/2026, 12:45:32 a.m.

Servidor: http://localhost:3001

## 1. Compresión gzip de archivos estáticos
| Archivo | Original | Con gzip | Ahorro | Encabezado recibido |
|---|---|---|---|---|
| index.html | 10,551 B | 3,813 B | 64% | gzip |
| styles.css | 16,877 B | 5,044 B | 70% | gzip |
| app.js | 8,704 B | 3,061 B | 65% | gzip |
| library.js | 9,559 B | 3,514 B | 63% | gzip |
| markdown.js | 3,436 B | 1,206 B | 65% | gzip |
| **Total** | **49,127 B** | **16,638 B** | **66%** | |

Caché del navegador: `public, max-age=3600` (los archivos no se vuelven a descargar durante 1 hora).

## 2. Contexto acotado del chat
Conversación simulada de 30 mensajes: se envían solo los últimos 12.
Tamaño completo: 39,455 caracteres → enviado: 15,011 caracteres (**62% menos datos y tokens**).

## 3. Latencia del chat con Gemini (5 consultas)
| Consulta | Estado | Tiempo | Intentos |
|---|---|---|---|
| ¿Qué es HTML? | 200 | 6359 ms | 1 |
| ¿Qué es CSS? | 200 | 921 ms | 1 |
| ¿Qué es una variable en programación? | 200 | 8093 ms | 1 |
| ¿Qué es una base de datos? | 200 | 814 ms | 1 |
| ¿Qué es un algoritmo? | 200 | 9219 ms | 1 |

Promedio: **5081 ms** · mínimo 814 ms · máximo 9219 ms.

## 4. Caché de análisis de documentos
| Solicitud | Tiempo | ¿Desde caché? |
|---|---|---|
| Primera vez | 6550 ms | No (llama a Gemini) |
| Repetida | 6 ms | Sí (sin llamar a Gemini) |

La solicitud repetida fue **1092 veces más rápida** y no consumió cuota de Gemini.

## 5. Extracción de texto por formato
La extracción local tarda milisegundos; el tiempo total depende casi por completo de Gemini. Cuando el mismo archivo se analiza con otra tarea, el texto se reutiliza desde caché.

| Formato | Archivo | Contenido | Caracteres | Extracción sin caché (prom. 5) | Extracción con caché | Gemini |
|---|---|---|---|---|---|---|
| PDF | fotosintesis.pdf | 1 página(s) | 910 | 26.2 ms | 0 ms | 6278 ms |
| DOCX | modelo-osi.docx | documento Word | 1041 | 7.6 ms | 0 ms | 4978 ms |
| PPTX | normalizacion.pptx | 5 diapositiva(s) | 668 | 2.3 ms | 0 ms | 895 ms |
