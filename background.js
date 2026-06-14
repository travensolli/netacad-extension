/*
 * background.js — service worker (MV3).
 * Responsável por: capturar a aba visível, recortar a região da pergunta com
 * OffscreenCanvas e consultar o Google Gemini (visão). Devolve ao content script
 * a imagem recortada (para registro) e o texto da resposta.
 */

const GEMINI_ENDPOINT =
  "https://generativelanguage.googleapis.com/v1beta/models";

const SYSTEM_PROMPT = [
  "Você é um especialista no curso Cisco IT Essentials (versão 7/8).",
  "A imagem contém uma pergunta de múltipla escolha, que pode ser de seleção única",
  "ou de seleção múltipla (várias respostas corretas).",
  "Tarefa:",
  "1. Leia a pergunta e TODAS as alternativas exibidas na imagem.",
  "2. Determine a(s) alternativa(s) CORRETA(S).",
  "Responda SEMPRE em português, de forma objetiva, neste formato:",
  "✅ Resposta(s): <transcreva o texto exato da(s) alternativa(s) correta(s)>",
  "Justificativa: <uma frase curta explicando o porquê>.",
  "Se houver mais de uma correta, liste todas. Não invente alternativas que não",
  "aparecem na imagem."
].join("\n");

/** Lê config (API key + modelo) salva pela página de opções. */
async function getConfig() {
  const { geminiApiKey, geminiModel } = await chrome.storage.local.get([
    "geminiApiKey",
    "geminiModel"
  ]);
  return {
    apiKey: geminiApiKey || "",
    model: geminiModel || "gemini-2.5-flash"
  };
}

/**
 * Captura a aba visível e recorta a região informada.
 * region: {x, y, w, h} em CSS px (relativo ao viewport); dpr = devicePixelRatio.
 * Retorna um dataURL PNG do recorte.
 */
async function captureAndCrop(region, dpr) {
  const fullDataUrl = await chrome.tabs.captureVisibleTab(null, {
    format: "png"
  });

  const ratio = dpr && dpr > 0 ? dpr : 1;
  const sx = Math.round(region.x * ratio);
  const sy = Math.round(region.y * ratio);
  const sw = Math.round(region.w * ratio);
  const sh = Math.round(region.h * ratio);

  const resp = await fetch(fullDataUrl);
  const blob = await resp.blob();
  const bitmap = await createImageBitmap(blob);

  // Garante que o recorte fica dentro dos limites da imagem capturada.
  const cropW = Math.max(1, Math.min(sw, bitmap.width - sx));
  const cropH = Math.max(1, Math.min(sh, bitmap.height - sy));

  const canvas = new OffscreenCanvas(cropW, cropH);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(bitmap, sx, sy, cropW, cropH, 0, 0, cropW, cropH);
  bitmap.close();

  const outBlob = await canvas.convertToBlob({ type: "image/png" });
  return await blobToDataUrl(outBlob);
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** Envia a imagem (base64) para o Gemini e retorna o texto da resposta. */
async function askGemini(imageDataUrl, apiKey, model) {
  const base64 = imageDataUrl.split(",")[1];
  const url = `${GEMINI_ENDPOINT}/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const body = {
    contents: [
      {
        role: "user",
        parts: [
          { text: SYSTEM_PROMPT },
          { inline_data: { mime_type: "image/png", data: base64 } }
        ]
      }
    ],
    generationConfig: {
      temperature: 0.1,
      maxOutputTokens: 1024
    }
  };

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Gemini ${res.status}: ${errText.slice(0, 300)}`);
  }

  const data = await res.json();
  const parts = data?.candidates?.[0]?.content?.parts || [];
  const text = parts
    .map((p) => p.text || "")
    .join("")
    .trim();

  if (!text) {
    const blockReason = data?.promptFeedback?.blockReason;
    throw new Error(
      blockReason
        ? `Resposta bloqueada pelo Gemini (${blockReason}).`
        : "O Gemini não retornou texto."
    );
  }
  return text;
}

/** Fluxo completo: captura → recorta → pergunta ao Gemini. */
async function handleCapture(region, dpr) {
  const { apiKey, model } = await getConfig();
  if (!apiKey) {
    return {
      ok: false,
      error:
        "API key do Gemini não configurada. Abra as opções da extensão e cole sua chave."
    };
  }

  const imageDataUrl = await captureAndCrop(region, dpr);
  const answer = await askGemini(imageDataUrl, apiKey, model);
  return { ok: true, imageDataUrl, answer, model };
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg && msg.type === "capture") {
    handleCapture(msg.region, msg.dpr)
      .then((result) => sendResponse(result))
      .catch((err) =>
        sendResponse({ ok: false, error: String(err && err.message ? err.message : err) })
      );
    return true; // resposta assíncrona
  }
});

// Atalho de teclado → avisa o content script da aba ativa para iniciar a captura.
chrome.commands.onCommand.addListener(async (command) => {
  if (command !== "capture-question") return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab && tab.id) {
    chrome.tabs.sendMessage(tab.id, { type: "trigger-capture" }).catch(() => {});
  }
});
