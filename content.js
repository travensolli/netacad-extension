/*
 * content.js — injetado nas páginas do NetAcad.
 * Cria o botão flutuante, o seletor de região, o painel de resposta e o painel
 * de histórico. Usa Shadow DOM para isolar a UI do CSS pesado do site.
 * Depende dos globais QuizStorage (storage.js) e QuizExport (export.js).
 */
(function () {
  if (window.__itEssentialsHelperLoaded) return;
  window.__itEssentialsHelperLoaded = true;

  const REGION_KEY = "questionRegion";
  const POS_KEY = "launcherPos";

  // ---- Shadow host ---------------------------------------------------------
  const host = document.createElement("div");
  host.id = "ite-helper-host";
  host.style.cssText =
    "all:initial; position:fixed; z-index:2147483647; top:0; left:0;";
  (document.documentElement || document.body).appendChild(host);
  const root = host.attachShadow({ mode: "open" });

  root.innerHTML = `
    <style>
      :host { all: initial; }
      * { box-sizing: border-box; font-family: Arial, Helvetica, sans-serif; }
      .launcher {
        position: fixed; right: 16px; top: 16px; display: flex;
        flex-direction: column; gap: 8px; align-items: flex-end; z-index: 10;
      }
      .drag-handle {
        cursor: move; user-select: none; font-size: 11px; color: #fff;
        background: #434343; padding: 4px 10px; border-radius: 10px;
        box-shadow: 0 2px 6px rgba(0,0,0,.25); display: flex; align-items: center;
        gap: 6px; touch-action: none;
      }
      button {
        cursor: pointer; border: none; border-radius: 8px; font-weight: 700;
        font-size: 13px; padding: 10px 14px; color: #1f2d1a;
        background: #6abf4b; box-shadow: 0 2px 8px rgba(0,0,0,.25);
      }
      button:hover { background: #5cad3d; }
      button.secondary { background: #fff; color: #333; border: 2px solid #6abf4b; }
      button.secondary:hover { background: #eef9ea; }
      button:disabled { opacity: .6; cursor: default; }
      .mini { font-size: 12px; padding: 7px 10px; }
      .counter { font-size: 12px; color: #fff; background: #434343; padding: 4px 8px;
        border-radius: 12px; box-shadow: 0 2px 6px rgba(0,0,0,.25); }

      .panel {
        position: fixed; right: 210px; top: 16px; width: 360px; max-width: calc(100vw - 226px);
        max-height: 70vh; overflow: auto; background: #fff; border-radius: 12px;
        box-shadow: 0 6px 24px rgba(0,0,0,.3); padding: 16px; display: none; z-index: 11;
      }
      .panel.show { display: block; }
      .panel h3 { margin: 0 0 8px; font-size: 15px; color: #333; }
      .panel .close { position: absolute; top: 8px; right: 8px; background: transparent;
        color: #888; box-shadow: none; padding: 4px 8px; font-size: 16px; }
      .answer { white-space: pre-wrap; font-size: 14px; line-height: 1.5; color: #1f2d1a;
        background: #f6fff3; border-left: 4px solid #6abf4b; padding: 12px; border-radius: 6px; }
      .status { font-size: 13px; color: #555; }
      .error { color: #b00020; background: #fff3f3; border-left-color: #e2231a; }

      .struct .sec { margin-bottom: 12px; }
      .struct .sec:last-child { margin-bottom: 0; }
      .struct .sec-label { font-size: 11px; font-weight: 700; text-transform: uppercase;
        letter-spacing: .04em; color: #6a6a6a; margin-bottom: 4px; }
      .struct .sec-body { white-space: pre-wrap; font-size: 14px; line-height: 1.5;
        padding: 10px; border-radius: 6px; }
      .struct .sec-q .sec-body { color: #333; background: #f3f4f6;
        border-left: 4px solid #9aa0a6; font-weight: 600; }
      .struct .sec-a .sec-body { color: #1f2d1a; background: #f6fff3;
        border-left: 4px solid #6abf4b; font-weight: 700; }
      .struct .sec-a ol.ans-list { margin: 0; padding: 10px 10px 10px 30px; }
      .struct .sec-a ol.ans-list li { margin: 3px 0; }
      .struct .sec-j .sec-body { color: #444; background: #fafafa;
        border-left: 4px solid #d0d0d0; }
      .struct .sec-warn .sec-body { color: #8a6d00; background: #fff8e1;
        border-left: 4px solid #f0c000; font-size: 13px; }
      .hist-actions { display: flex; gap: 8px; margin-top: 12px; }

      .selstage {
        position: fixed; inset: 0; z-index: 9; background: rgba(0,0,0,.25);
        cursor: crosshair; display: none;
      }
      .selstage.show { display: block; }
      .selhint { position: fixed; top: 16px; left: 50%; transform: translateX(-50%);
        background: #434343; color: #fff; padding: 8px 14px; border-radius: 8px; font-size: 13px; }
      .selrect { position: fixed; border: 2px dashed #6abf4b; background: rgba(106,191,75,.15);
        display: none; }
    </style>

    <div class="launcher" id="launcher">
      <div class="drag-handle" id="dragHandle" title="Arraste para mover">⠿ mover</div>
      <div class="counter" id="counter">0 registradas</div>
      <button id="btnCapture">📷 Responder pergunta</button>
      <button id="btnRegion" class="secondary mini">⛶ Definir região</button>
      <button id="btnHistory" class="secondary mini">🗂 Histórico</button>
    </div>

    <div class="panel" id="answerPanel">
      <button class="close" id="closeAnswer">×</button>
      <h3>Resposta</h3>
      <div id="answerBody" class="status">—</div>
    </div>

    <div class="panel" id="historyPanel">
      <button class="close" id="closeHistory">×</button>
      <h3>Histórico da sessão</h3>
      <div id="historyInfo" class="status">0 perguntas registradas.</div>
      <div class="hist-actions">
        <button id="btnExport">⬇ Exportar documento</button>
        <button id="btnClear" class="secondary">🗑 Limpar</button>
      </div>
    </div>

    <div class="selstage" id="selStage">
      <div class="selhint">Arraste para selecionar a área da pergunta. ESC para cancelar.</div>
      <div class="selrect" id="selRect"></div>
    </div>
  `;

  const $ = (id) => root.getElementById(id);
  const counterEl = $("counter");
  const launcher = $("launcher");
  const dragHandle = $("dragHandle");
  const answerPanel = $("answerPanel");
  const answerBody = $("answerBody");
  const historyPanel = $("historyPanel");
  const historyInfo = $("historyInfo");
  const selStage = $("selStage");
  const selRect = $("selRect");

  // ---- Região --------------------------------------------------------------
  async function getRegion() {
    const data = await chrome.storage.local.get(REGION_KEY);
    return data[REGION_KEY] || null;
  }
  async function saveRegion(region) {
    await chrome.storage.local.set({ [REGION_KEY]: region });
  }

  function startRegionSelection() {
    selStage.classList.add("show");
    let startX = 0,
      startY = 0,
      dragging = false;

    function onDown(e) {
      dragging = true;
      startX = e.clientX;
      startY = e.clientY;
      selRect.style.display = "block";
      updateRect(e);
    }
    function updateRect(e) {
      const x = Math.min(startX, e.clientX);
      const y = Math.min(startY, e.clientY);
      const w = Math.abs(e.clientX - startX);
      const h = Math.abs(e.clientY - startY);
      selRect.style.left = x + "px";
      selRect.style.top = y + "px";
      selRect.style.width = w + "px";
      selRect.style.height = h + "px";
    }
    function onMove(e) {
      if (dragging) updateRect(e);
    }
    async function onUp(e) {
      if (!dragging) return;
      dragging = false;
      const x = Math.min(startX, e.clientX);
      const y = Math.min(startY, e.clientY);
      const w = Math.abs(e.clientX - startX);
      const h = Math.abs(e.clientY - startY);
      cleanup();
      if (w < 10 || h < 10) return; // seleção muito pequena: ignora
      await saveRegion({ x, y, w, h });
      flashStatus("Região salva ✓");
    }
    function onKey(e) {
      if (e.key === "Escape") cleanup();
    }
    function cleanup() {
      selStage.classList.remove("show");
      selRect.style.display = "none";
      selStage.removeEventListener("mousedown", onDown);
      window.removeEventListener("mousemove", onMove, true);
      window.removeEventListener("mouseup", onUp, true);
      window.removeEventListener("keydown", onKey, true);
    }

    selStage.addEventListener("mousedown", onDown);
    window.addEventListener("mousemove", onMove, true);
    window.addEventListener("mouseup", onUp, true);
    window.addEventListener("keydown", onKey, true);
  }

  // ---- Captura / Gemini ----------------------------------------------------
  async function doCapture() {
    const region = await getRegion();
    if (!region) {
      showAnswer("Defina a região da pergunta primeiro (botão ⛶).", true);
      return;
    }
    answerPanel.classList.add("show");
    historyPanel.classList.remove("show");
    showAnswer("Analisando a pergunta…", false, true);

    let result;
    try {
      result = await chrome.runtime.sendMessage({
        type: "capture",
        region,
        dpr: window.devicePixelRatio || 1
      });
    } catch (e) {
      showAnswer("Falha ao falar com a extensão: " + e.message, true);
      return;
    }

    if (!result || !result.ok) {
      showAnswer((result && result.error) || "Erro desconhecido.", true);
      return;
    }

    showAnswer(result.answer, false);
    try {
      await self.QuizStorage.add({
        timestamp: Date.now(),
        imageDataUrl: result.imageDataUrl,
        answerText: result.answer,
        model: result.model
      });
      await refreshCounter();
    } catch (e) {
      // registro falhou, mas a resposta já foi mostrada
      console.warn("Falha ao registrar no histórico:", e);
    }
  }

  // Posiciona os painéis (resposta/histórico) ao lado do launcher, acompanhando
  // a posição atual dele (que pode ser movida pelo usuário).
  function positionPanels() {
    const r = launcher.getBoundingClientRect();
    const pw = 360;
    let left = r.left - pw - 12; // preferencialmente à esquerda do launcher
    if (left < 8) left = r.right + 12; // sem espaço: vai para a direita
    left = Math.max(8, Math.min(left, window.innerWidth - pw - 8));
    const top = Math.max(8, Math.min(r.top, window.innerHeight - 120));
    for (const p of [answerPanel, historyPanel]) {
      p.style.left = left + "px";
      p.style.right = "auto";
      p.style.top = top + "px";
    }
  }

  // Separa o texto do Gemini nos blocos Pergunta / Resposta / Justificativa.
  // Tolera variações nos rótulos (emoji, "Resposta(s)") e linhas de aviso (⚠️).
  function parseAnswer(raw) {
    const acc = { pergunta: [], resposta: [], justificativa: [], warning: [] };
    const labels = [
      { key: "pergunta", re: /^\s*(?:❓\s*)?pergunta\s*:?\s*/i },
      { key: "resposta", re: /^\s*(?:✅\s*)?resposta(?:\(s\)|s)?\s*:?\s*/i },
      { key: "justificativa", re: /^\s*(?:📝\s*)?justificativa\s*:?\s*/i }
    ];
    let cur = null;
    for (const line of String(raw).split("\n")) {
      if (line.trim().startsWith("⚠️")) {
        acc.warning.push(line.trim());
        continue;
      }
      const hit = labels.find((l) => l.re.test(line));
      if (hit) {
        cur = hit.key;
        const rest = line.replace(hit.re, "").trim();
        if (rest) acc[cur].push(rest);
      } else if (cur) {
        acc[cur].push(line);
      }
    }
    return {
      pergunta: acc.pergunta.join("\n").trim(),
      resposta: acc.resposta.join("\n").trim(),
      justificativa: acc.justificativa.join("\n").trim(),
      warning: acc.warning.join("\n").trim()
    };
  }

  // Renderiza a resposta do Gemini em seções (Pergunta / Resposta / Justificativa).
  function renderAnswer(text) {
    const p = parseAnswer(text);
    // Se nada foi reconhecido, cai para texto puro para não esconder a resposta.
    if (!p.resposta && !p.pergunta && !p.justificativa) {
      answerBody.textContent = text;
      answerBody.className = "answer";
      return;
    }
    answerBody.className = "struct";
    answerBody.textContent = "";
    const makeSection = (label, cls) => {
      const sec = document.createElement("div");
      sec.className = "sec " + cls;
      if (label) {
        const h = document.createElement("div");
        h.className = "sec-label";
        h.textContent = label;
        sec.appendChild(h);
      }
      return sec;
    };
    const addSection = (label, body, cls) => {
      if (!body) return;
      const sec = makeSection(label, cls);
      const b = document.createElement("div");
      b.className = "sec-body";
      b.textContent = body;
      sec.appendChild(b);
      answerBody.appendChild(sec);
    };
    // Resposta: quando há mais de uma alternativa correta, mostra como lista
    // numerada (uma por linha), removendo bullets/números que o modelo já tenha posto.
    const addAnswer = (body) => {
      if (!body) return;
      const lines = body
        .split("\n")
        .map((s) => s.replace(/^\s*(?:[-•*]|\d+[.)])\s*/, "").trim())
        .filter(Boolean);
      const sec = makeSection("Resposta", "sec-a");
      if (lines.length > 1) {
        const ol = document.createElement("ol");
        ol.className = "sec-body ans-list";
        for (const ln of lines) {
          const li = document.createElement("li");
          li.textContent = ln;
          ol.appendChild(li);
        }
        sec.appendChild(ol);
      } else {
        const b = document.createElement("div");
        b.className = "sec-body";
        b.textContent = lines[0] || body;
        sec.appendChild(b);
      }
      answerBody.appendChild(sec);
    };
    addSection("Pergunta", p.pergunta, "sec-q");
    addAnswer(p.resposta);
    addSection("Justificativa", p.justificativa, "sec-j");
    addSection("", p.warning, "sec-warn");
  }

  function showAnswer(text, isError, isStatus) {
    positionPanels();
    answerPanel.classList.add("show");
    if (!isError && !isStatus) {
      renderAnswer(text);
      return;
    }
    answerBody.textContent = text;
    answerBody.className = isError ? "answer error" : "status";
  }

  function flashStatus(text) {
    counterEl.textContent = text;
    refreshCounter();
  }

  async function refreshCounter() {
    const n = await self.QuizStorage.count();
    counterEl.textContent = `${n} registrada${n === 1 ? "" : "s"}`;
    historyInfo.textContent = `${n} pergunta${n === 1 ? "" : "s"} registrada${
      n === 1 ? "" : "s"
    } nesta sessão.`;
  }

  // ---- Histórico / Export --------------------------------------------------
  async function openHistory() {
    answerPanel.classList.remove("show");
    historyPanel.classList.add("show");
    await refreshCounter();
  }

  async function doExport() {
    const n = await self.QuizExport.exportDocument();
    if (n === 0) historyInfo.textContent = "Nada para exportar ainda.";
  }

  async function doClear() {
    await self.QuizStorage.clear();
    await refreshCounter();
  }

  // ---- Eventos -------------------------------------------------------------
  $("btnCapture").addEventListener("click", doCapture);
  $("btnRegion").addEventListener("click", startRegionSelection);
  $("btnHistory").addEventListener("click", openHistory);
  $("closeAnswer").addEventListener("click", () =>
    answerPanel.classList.remove("show")
  );
  $("closeHistory").addEventListener("click", () =>
    historyPanel.classList.remove("show")
  );
  $("btnExport").addEventListener("click", doExport);
  $("btnClear").addEventListener("click", doClear);

  // Atalho de teclado (vem do background via comando).
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg && msg.type === "trigger-capture") doCapture();
  });

  // ---- Arrastar o launcher -------------------------------------------------
  function applyLauncherPos(left, top) {
    launcher.style.left = left + "px";
    launcher.style.top = top + "px";
    launcher.style.right = "auto";
  }

  async function restoreLauncherPos() {
    const data = await chrome.storage.local.get(POS_KEY);
    const p = data[POS_KEY];
    if (p && typeof p.left === "number" && typeof p.top === "number") {
      const r = launcher.getBoundingClientRect();
      const left = Math.max(0, Math.min(p.left, window.innerWidth - r.width));
      const top = Math.max(0, Math.min(p.top, window.innerHeight - r.height));
      applyLauncherPos(left, top);
    }
    positionPanels();
  }

  let dragging = false,
    offX = 0,
    offY = 0;

  dragHandle.addEventListener("mousedown", (e) => {
    dragging = true;
    const r = launcher.getBoundingClientRect();
    offX = e.clientX - r.left;
    offY = e.clientY - r.top;
    e.preventDefault();
  });
  window.addEventListener(
    "mousemove",
    (e) => {
      if (!dragging) return;
      const r = launcher.getBoundingClientRect();
      const left = Math.max(0, Math.min(e.clientX - offX, window.innerWidth - r.width));
      const top = Math.max(0, Math.min(e.clientY - offY, window.innerHeight - r.height));
      applyLauncherPos(left, top);
      positionPanels();
    },
    true
  );
  window.addEventListener(
    "mouseup",
    async () => {
      if (!dragging) return;
      dragging = false;
      const r = launcher.getBoundingClientRect();
      await chrome.storage.local.set({ [POS_KEY]: { left: r.left, top: r.top } });
    },
    true
  );

  refreshCounter();
  requestAnimationFrame(restoreLauncherPos);
  window.addEventListener("resize", positionPanels);
})();
