// Biblioteca inteligente: análisis de documentos PDF, DOCX y PPTX con Gemini.
document.addEventListener("DOMContentLoaded", () => {
  const resources = document.getElementById("resourcesView");
  if (!resources) return;

  const ALLOWED = [".pdf", ".docx", ".pptx"];
  const REQUEST_TIMEOUT_MS = 90000;
  let maxUploadMB = 4;

  const library = document.createElement("section");
  library.className = "library-module";
  library.id = "library";
  library.innerHTML = `
    <div class="library-heading">
      <div>
        <div class="eyebrow">INTELIGENCIA DOCUMENTAL</div>
        <h2>Biblioteca inteligente</h2>
        <p>Estudia tus propios materiales con ayuda de EDUCORE AI.</p>
      </div>
      <div class="library-icon" aria-hidden="true">✧</div>
    </div>

    <form id="documentForm" class="document-form" novalidate>
      <label class="upload-zone" for="documentFile" id="uploadZone">
        <span class="upload-icon" aria-hidden="true">↑</span>
        <strong>Selecciona tu material académico</strong>
        <span>Arrastra aquí o haz clic para elegir un archivo PDF, DOCX o PPTX</span>
        <small id="uploadLimit">Máximo ${maxUploadMB} MB por archivo · PDF con texto seleccionable</small>
        <input id="documentFile" type="file" accept=".pdf,.docx,.pptx">
      </label>

      <div class="selected-file" id="selectedFile">Ningún documento seleccionado</div>

      <label class="document-label" for="documentTask">¿Qué deseas hacer con tu documento?</label>
      <select id="documentTask" class="document-select">
        <option value="summary">Generar resumen académico</option>
        <option value="quiz">Crear cuestionario de 10 preguntas</option>
        <option value="guide">Crear guía de estudio</option>
        <option value="question">Hacer una pregunta sobre el documento</option>
      </select>

      <div id="documentQuestionWrap" class="question-wrap hidden">
        <label class="document-label" for="documentQuestion">Escribe tu pregunta</label>
        <textarea id="documentQuestion" rows="3" maxlength="500"
          placeholder="¿Cuáles son los conceptos principales del documento?"></textarea>
      </div>

      <button class="primary-btn document-submit" id="analyzeDocument" type="submit">
        Analizar documento <span>→</span>
      </button>
    </form>

    <div id="documentStatus" class="document-status" role="status" aria-live="polite"></div>

    <section id="documentResult" class="document-result hidden" aria-labelledby="resultTitle">
      <div class="result-heading">
        <div>
          <div class="eyebrow">RESULTADO DEL ANÁLISIS</div>
          <h3 id="resultTitle">Análisis académico</h3>
        </div>
        <div class="result-actions">
          <button type="button" id="copyDocumentResult" class="secondary-btn">Copiar</button>
          <button type="button" id="downloadDocumentResult" class="secondary-btn">Descargar .md</button>
        </div>
      </div>
      <div id="documentAnswer" class="document-answer md"></div>
      <small id="documentMeta" class="document-meta"></small>
    </section>

    <div class="library-note">
      <strong>Privacidad:</strong> los archivos se procesan en la memoria del servidor solo durante el análisis.
      No se guardan ni se incorporan al historial de chat. Las respuestas se basan únicamente en el contenido del documento.
    </div>
  `;
  resources.appendChild(library);

  const $id = id => document.getElementById(id);
  const fileInput = $id("documentFile");
  const zone = $id("uploadZone");
  const taskSelect = $id("documentTask");
  const questionWrap = $id("documentQuestionWrap");
  const questionInput = $id("documentQuestion");
  const form = $id("documentForm");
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
      ? `📄 ${file.name} · ${file.size < 1024 * 1024 ? `${Math.max(1, Math.round(file.size / 1024))} KB` : `${(file.size / 1024 / 1024).toFixed(2)} MB`}`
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

  taskSelect.addEventListener("change", () => {
    questionWrap.classList.toggle("hidden", taskSelect.value !== "question");
    if (taskSelect.value === "question") questionInput.focus();
  });

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const error = validateFile(selectedFile);
    if (error) return setStatus(error, "error");
    if (taskSelect.value === "question" && !questionInput.value.trim()) {
      questionInput.focus();
      return setStatus("Escribe tu pregunta sobre el documento.", "error");
    }

    const formData = new FormData();
    formData.append("document", selectedFile);
    formData.append("task", taskSelect.value);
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
    result.classList.add("hidden");

    try {
      const response = await fetch("/api/documents/analyze", { method: "POST", body: formData, signal: controller.signal });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "No se pudo analizar el documento.");

      lastMarkdown = data.answer;
      answer.innerHTML = window.renderMarkdown(data.answer);
      $id("resultTitle").textContent = data.title || taskSelect.options[taskSelect.selectedIndex].text;
      const seconds = ((performance.now() - started) / 1000).toFixed(1);
      $id("documentMeta").textContent = [
        data.filename,
        data.units,
        `${data.charactersAnalyzed.toLocaleString("es-MX")} caracteres analizados${data.truncated ? " (documento recortado)" : ""}`,
        data.metrics?.cached ? `respuesta desde caché en ${seconds} s` : `${seconds} s`,
        data.model
      ].filter(Boolean).join(" · ");

      result.classList.remove("hidden");
      setStatus("Documento analizado correctamente.", "success");
      result.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (err) {
      const message = err.name === "AbortError"
        ? "El análisis tardó demasiado. Intenta con un documento más corto o vuelve a intentarlo."
        : err.message === "Failed to fetch" ? "No hay conexión con el servidor de EDUCORE AI." : err.message;
      setStatus(message, "error");
    } finally {
      clearTimeout(timer);
      clearInterval(ticker);
      submit.disabled = false;
      submit.innerHTML = "Analizar documento <span>→</span>";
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
    link.download = `${base}-${taskSelect.value}.md`;
    link.click();
    URL.revokeObjectURL(link.href);
  });
});
