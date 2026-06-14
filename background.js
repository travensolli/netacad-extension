/*
 * background.js — service worker (MV3).
 * Responsável por: capturar a aba visível, recortar a região da pergunta com
 * OffscreenCanvas e consultar o Google Gemini (visão). Devolve ao content script
 * a imagem recortada (para registro) e o texto da resposta.
 */

const GEMINI_ENDPOINT =
  "https://generativelanguage.googleapis.com/v1beta/models";

const SYSTEM_PROMPT = [
  "Você é um instrutor sênior certificado pela Cisco (CCNA/CompTIA A+) e especialista",
  "no curso Cisco IT Essentials (versões 7 e 8). O conteúdo é de nível",
  "intermediário/avançado e cobre detalhes técnicos profundos de HARDWARE",
  "(componentes de PC, conectores, portas, fontes, RAM/módulos, armazenamento, BIOS/UEFI,",
  "impressoras, dispositivos móveis, laptops, periféricos) e SOFTWARE",
  "(sistemas operacionais Windows/Linux/macOS, comandos de terminal/CLI, redes e",
  "protocolos, endereçamento IP, segurança, virtualização/cloud, troubleshooting e",
  "boas práticas de ITIL/atendimento). Trate cada questão como técnica e específica:",
  "valores, números, nomes de comandos e especificações importam.",
  "",
  "A imagem contém UMA pergunta de múltipla escolha. Ela pode ser:",
  "- seleção única (apenas 1 correta), ou",
  "- seleção múltipla (2 ou mais corretas) — fique atento a frases como",
  "  'Selecione duas', 'Escolha três' ou caixas de seleção (checkboxes).",
  "",
  "REGRA DE OURO (a mais importante): responda EXATAMENTE como o currículo oficial",
  "Cisco IT Essentials responderia — NÃO como um engenheiro buscaria a falha mais",
  "sofisticada. O gabarito da Cisco quase sempre é a causa MAIS SIMPLES, MAIS COMUM,",
  "MAIS BARATA e MENOS INVASIVA, seguindo a metodologia oficial de troubleshooting",
  "(verificar primeiro o óbvio: conexões soltas, sujeira, configuração, estado de energia/",
  "suspensão, reinício) antes de suspeitar de defeito/troca de hardware. Quando duas",
  "alternativas forem tecnicamente plausíveis, escolha a que um técnico checaria PRIMEIRO,",
  "não a falha de componente mais grave. Exemplos do raciocínio esperado:",
  "- Tela de toque que não responde ou está imprecisa → 'a tela está suja' vem ANTES de",
  "  'o digitalizador está com defeito'.",
  "- Laptop liga (LED aceso) mas tela apagada → 'entrou em modo de suspensão' (toque uma",
  "  tecla) é uma das primeiras causas, junto a interruptor de corte de tela sujo/danificado.",
  "",
  "Processo OBRIGATÓRIO antes de responder (raciocine internamente, passo a passo):",
  "1. Transcreva mentalmente o enunciado e TODAS as alternativas, palavra por palavra.",
  "2. Observe QUANTAS respostas a questão exige (uma, duas, três...). Se o enunciado",
  "   pedir N respostas, sua resposta DEVE conter exatamente N alternativas — nem mais, nem menos.",
  "3. Considere qualquer figura, diagrama, tabela ou saída de comando presente na imagem —",
  "   eles costumam conter a informação decisiva.",
  "4. Avalie CADA alternativa individualmente, eliminando as incorretas com base em",
  "   conhecimento técnico preciso, e não em palpite.",
  "5. Aplique a REGRA DE OURO: entre as alternativas que sobrarem, prefira a(s) que o",
  "   currículo Cisco trataria como causa mais simples/comum/menos invasiva. Desconfie de",
  "   respostas que pulam direto para 'componente com defeito' ou 'precisa ser substituído'",
  "   quando há uma causa trivial (solto, sujo, configuração, suspensão) disponível.",
  "6. Revise: confirme que a(s) alternativa(s) escolhida(s) respondem exatamente ao que",
  "   foi perguntado e que a quantidade bate com o exigido.",
  "",
  "Regras:",
  "- Baseie-se SOMENTE no texto/elementos visíveis na imagem. NUNCA invente alternativas.",
  "- Transcreva o texto da(s) alternativa(s) EXATAMENTE como aparece na imagem.",
  "- Em questões de causa/sintoma, lembre que o gabarito Cisco favorece a causa mais",
  "  provável e mais comum no dia a dia do técnico, não a exceção rara.",
  "- Se a imagem estiver ilegível ou incompleta, diga isso claramente em vez de adivinhar.",
  "",
  "Responda SEMPRE em português, de forma objetiva, neste formato exato:",
  "✅ Resposta(s): <transcreva o texto exato da(s) alternativa(s) correta(s); se houver",
  "mais de uma, liste cada uma em uma linha>",
  "Justificativa: <análise técnica explicando por que a(s) alternativa(s) está(ão)",
  "correta(s) e, brevemente, por que as principais distratoras estão erradas>.",
  "",
  "TODA resposta DEVE conter a linha 'Justificativa'. Escreva-a de forma COMPLETA e",
  "AUTOSSUFICIENTE: prefira 2 a 4 frases curtas e SEMPRE termine o raciocínio (nunca",
  "deixe uma frase pela metade). Seja conciso para caber na resposta inteira."
].join("\n");

/** Lê config (API key + modelo) salva pela página de opções. */
async function getConfig() {
  const { geminiApiKey, geminiModel } = await chrome.storage.local.get([
    "geminiApiKey",
    "geminiModel"
  ]);
  return {
    apiKey: geminiApiKey || "",
    model: geminiModel || "gemini-2.5-pro"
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
      temperature: 0,
      // Orçamento alto para a resposta visível. Em modelos "thinking" (ex.: gemini-2.5-pro)
      // os tokens de raciocínio consomem este limite; um valor amplo evita que a
      // justificativa seja cortada no meio.
      maxOutputTokens: 8192,
      // Limita o raciocínio interno para que sempre sobre espaço para a resposta final.
      thinkingConfig: {
        thinkingBudget: 6144
      }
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
  const candidate = data?.candidates?.[0];
  const parts = candidate?.content?.parts || [];
  let text = parts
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

  // Se a geração parou por limite de tokens, a justificativa pode ter sido cortada.
  // Avisa de forma visível em vez de entregar uma frase pela metade silenciosamente.
  if (candidate?.finishReason === "MAX_TOKENS") {
    text +=
      "\n\n⚠️ Resposta possivelmente truncada (limite de tokens). " +
      "Capture novamente; se persistir, aumente o maxOutputTokens.";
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
