// Biblioteca inteligente: análisis de documentos PDF, DOCX y PPTX con Gemini.
document.addEventListener("DOMContentLoaded", () => {
  const view = document.getElementById("libraryView");
  if (!view) return;

  const ALLOWED = [".pdf", ".docx", ".pptx"];
  const REQUEST_TIMEOUT_MS = 90000;
  let maxUploadMB = 4;
  const TASKS = [
    ["summary", "Resumen académico", "Ideas clave, conceptos y conclusiones"],
    ["quiz", "Cuestionario", "10 preguntas de opción múltiple con respuestas"],
    ["guide", "Guía de estudio", "Temas, definiciones y preguntas de repaso"],
    ["question", "Preguntar", "Respuestas usando solo el documento"]
  ];

  const library = document.createElement("div");
  library.className = "library-module";
  library.id = "library";
  library.innerHTML = `
    <div class="section-heading">
      <h1>Biblioteca inteligente</h1>
      <p>Sube tus apuntes, lecturas o diapositivas y EDUCORE los convierte en material de estudio.</p>
    </div>
    <div class="library-layout">
      <form id="documentForm" class="document-form panel" novalidate>
        <label class="upload-zone" for="documentFile" id="uploadZone">
          <svg class="upload-icon" aria-hidden="true"><use href="#i-upload"/></svg>
          <strong>Elige o arrastra tu archivo</strong>
          <span>PDF, DOCX o PPTX</span>
          <small id="uploadLimit">Máximo ${maxUploadMB} MB · el PDF debe tener texto seleccionable</small>
          <input id="documentFile" type="file" accept=".pdf,.docx,.pptx">
        </label>
        <div class="selected-file" id="selectedFile">Ningún documento seleccionado</div>

        <fieldset class="task-group">
          <legend>¿Qué quieres obtener?</legend>
          ${TASKS.map(([value, label, hint], i) => `
            <label class="task-option">
              <input type="radio" name="documentTask" value="${value}" data-label="${label}"${i === 0 ? " checked" : ""}>
              <span><strong>${label}</strong><small>${hint}</small></span>
            </label>`).join("")}
        </fieldset>

        <div id="documentQuestionWrap" class="question-wrap hidden">
          <label class="document-label" for="documentQuestion">Escribe tu pregunta</label>
          <textarea id="documentQuestion" rows="3" maxlength="500"
            placeholder="¿Cuáles son los conceptos principales del documento?"></textarea>
        </div>

        <button class="primary-btn document-submit" id="analyzeDocument" type="submit">
          Analizar documento <svg><use href="#i-arrow"/></svg>
        </button>
        <div id="documentStatus" class="document-status" role="status" aria-live="polite"></div>
      </form>

      <section class="result-page" aria-labelledby="resultTitle">
        <div id="resultEmpty" class="result-empty">
          <h3>Aquí aparecerá tu material</h3>
          <p>Elige un archivo y lo que quieres obtener. El resultado se puede copiar o descargar en Markdown.</p>
          <div class="ghost-lines" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
        </div>
        <div id="documentResult" class="document-result hidden">
          <div class="result-heading">
            <h3 id="resultTitle">Análisis académico</h3>
            <div class="result-actions">
              <button type="button" id="copyDocumentResult" class="secondary-btn">Copiar</button>
              <button type="button" id="downloadDocumentResult" class="secondary-btn">Descargar .md</button>
            </div>
          </div>
          <small id="documentMeta" class="document-meta"></small>
          <div id="documentAnswer" class="document-answer md"></div>
        </div>
      </section>
    </div>
    <p class="library-note"><strong>Privacidad:</strong> los archivos se procesan en la memoria del servidor solo durante el análisis; no se guardan ni pasan al historial del chat.</p>
  `;
  view.appendChild(library);

  const $id = id => document.getElementById(id);
  const fileInput = $id("documentFile");
  const zone = $id("uploadZone");
  const questionWrap = $id("documentQuestionWrap");
  const questionInput = $id("documentQuestion");
  const form = $id("documentForm");
  const taskInputs = [...form.querySelectorAll('input[name="documentTask"]')];
  const currentTask = () => taskInputs.find(i => i.checked) || taskInputs[0];
  const submit = $id("analyzeDocument");
  const status = $id("documentStatus");
  const result = $id("documentResult");
  const answer = $id("documentAnswer");
  let selectedFile = null;
  let lastMarkdown = "";

  function setStatus(text, type = "info") {
    status.textContent = text;
    status.className = `document-status ${type}`;
  }

  function validateFile(file) {
    if (!file) return "Selecciona un documento primero.";
    const ext = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
    if (!ALLOWED.includes(ext)) return "Formato no permitido. Utiliza PDF, DOCX o PPTX.";
    if (file.size === 0) return "El archivo está vacío.";
    if (file.size > maxUploadMB * 1024 * 1024) return `El archivo supera el límite de ${maxUploadMB} MB.`;
    return null;
  }

  function selectFile(file) {
    selectedFile = file || null;
    const error = file ? validateFile(file) : null;
    $id("selectedFile").textContent = file
      ? `${file.name} · ${file.size < 1024 * 1024 ? `${Math.max(1, Math.round(file.size / 1024))} KB` : `${(file.size / 1024 / 1024).toFixed(2)} MB`}`
      : "Ningún documento seleccionado";
    zone.classList.toggle("has-file", Boolean(file) && !error);
    if (error) setStatus(error, "error"); else setStatus("");
  }

  // Límite real configurado en el servidor
  document.addEventListener("educore:config", event => {
    maxUploadMB = Number(event.detail?.maxUploadMB) || maxUploadMB;
    $id("uploadLimit").textContent = `Máximo ${maxUploadMB} MB por archivo · PDF con texto seleccionable`;
  });
  if (window.EDUCORE_CONFIG?.maxUploadMB) maxUploadMB = window.EDUCORE_CONFIG.maxUploadMB;

  fileInput.addEventListener("change", () => selectFile(fileInput.files[0]));

  // Arrastrar y soltar
  ["dragenter", "dragover"].forEach(type => zone.addEventListener(type, event => {
    event.preventDefault();
    zone.classList.add("dragging");
  }));
  ["dragleave", "drop"].forEach(type => zone.addEventListener(type, event => {
    event.preventDefault();
    zone.classList.remove("dragging");
  }));
  zone.addEventListener("drop", event => selectFile(event.dataTransfer.files[0]));

  taskInputs.forEach(input => input.addEventListener("change", () => {
    const isQuestion = currentTask().value === "question";
    questionWrap.classList.toggle("hidden", !isQuestion);
    if (isQuestion) questionInput.focus();
  }));

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const error = validateFile(selectedFile);
    if (error) return setStatus(error, "error");
    if (currentTask().value === "question" && !questionInput.value.trim()) {
      questionInput.focus();
      return setStatus("Escribe tu pregunta sobre el documento.", "error");
    }

    const formData = new FormData();
    formData.append("document", selectedFile);
    formData.append("task", currentTask().value);
    formData.append("question", questionInput.value.trim());

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    const started = performance.now();
    const steps = ["Subiendo el documento…", "Extrayendo el texto…", "EDUCORE está analizando el contenido…", "Generando el resultado, casi listo…"];
    let step = 0;
    setStatus(steps[0], "loading");
    const ticker = setInterval(() => { step = Math.min(step + 1, steps.length - 1); setStatus(steps[step], "loading"); }, 3500);

    submit.disabled = true;
    submit.innerHTML = '<span class="spinner" aria-hidden="true"></span> Analizando…';

    try {
      const response = await fetch("/api/documents/analyze", { method: "POST", body: formData, signal: controller.signal });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "No se pudo analizar el documento.");

      lastMarkdown = data.answer;
      answer.innerHTML = window.renderMarkdown(data.answer);
      $id("resultTitle").textContent = data.title || currentTask().dataset.label;
      const seconds = ((performance.now() - started) / 1000).toFixed(1);
      $id("documentMeta").textContent = [
        data.filename,
        data.units,
        `${data.charactersAnalyzed.toLocaleString("es-MX")} caracteres analizados${data.truncated ? " (documento recortado)" : ""}`,
        data.metrics?.cached ? `respuesta desde caché en ${seconds} s` : `${seconds} s`,
        data.model
      ].filter(Boolean).join(" · ");

      result.classList.remove("hidden");
      $id("resultEmpty").classList.add("hidden");
      setStatus("Documento analizado correctamente.", "success");
      if (window.matchMedia("(max-width: 1000px)").matches) result.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (err) {
      const message = err.name === "AbortError"
        ? "El análisis tardó demasiado. Intenta con un documento más corto o vuelve a intentarlo."
        : err.message === "Failed to fetch" ? "No hay conexión con el servidor de EDUCORE AI." : err.message;
      setStatus(message, "error");
    } finally {
      clearTimeout(timer);
      clearInterval(ticker);
      submit.disabled = false;
      submit.innerHTML = 'Analizar documento <svg><use href="#i-arrow"/></svg>';
    }
  });

  $id("copyDocumentResult").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(lastMarkdown);
      setStatus("Resultado copiado al portapapeles.", "success");
    } catch {
      setStatus("No se pudo copiar automáticamente el resultado.", "error");
    }
  });

  $id("downloadDocumentResult").addEventListener("click", () => {
    const blob = new Blob([lastMarkdown], { type: "text/markdown;charset=utf-8" });
    const link = document.createElement("a");
    const base = (selectedFile?.name || "documento").replace(/\.[^.]+$/, "");
    link.href = URL.createObjectURL(blob);
    link.download = `${base}-${currentTask().value}.md`;
    link.click();
    URL.revokeObjectURL(link.href);
  });
});
