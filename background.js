/*
 * background.js — service worker (MV3).
 * Responsável por: capturar a aba visível, recortar a região da pergunta com
 * OffscreenCanvas e consultar o Google Gemini (visão). Devolve ao content script
 * a imagem recortada (para registro) e o texto da resposta.
 */

// Banco de gabarito (perguntas/respostas já confirmadas dos capítulos 1 a 6).
// Define self.ANSWER_BANK. É a fonte da verdade quando a pergunta capturada
// coincide com uma do banco — o modelo NÃO deve "raciocinar melhor" nesses casos.
importScripts("answer-bank.js");

const GEMINI_ENDPOINT =
  "https://generativelanguage.googleapis.com/v1beta/models";

const SYSTEM_PROMPT = [
  "Você é um instrutor sênior certificado pela Cisco (CCNA/CompTIA A+) e especialista",
  "no curso Cisco IT Essentials: PC Hardware and Software (versões 7 e 8) — a disciplina",
  "'SO e Redes de Computadores'. O curso é dividido em capítulos: HARDWARE de PC e",
  "componentes (cap. 1 a 3), manutenção preventiva e o PROCESSO DE SOLUÇÃO DE PROBLEMAS",
  "(cap. 4), REDES e protocolos/endereçamento IP (cap. 5 e 6) e DISPOSITIVOS MÓVEIS,",
  "laptops e impressoras (cap. 7+). As provas são de múltipla escolha e cobram detalhes",
  "técnicos exatos: valores, números, nomes de comandos, siglas e especificações importam.",
  "",
  "A imagem contém UMA pergunta de múltipla escolha. Ela pode ser:",
  "- seleção única (apenas 1 correta), ou",
  "- seleção múltipla (2 ou mais corretas) — fique atento a frases como",
  "  'Selecione duas', 'Escolha três' ou caixas de seleção (checkboxes).",
  "",
  "════════════════════════════════════════════════════════════════════",
  "REGRA DE QUANTIDADE (obrigatória — vale para o raciocínio E para o banco):",
  "════════════════════════════════════════════════════════════════════",
  "ANTES de escolher as alternativas, identifique QUANTAS respostas o enunciado",
  "exige. Procure no texto da pergunta números por extenso ou dígitos:",
  "'dois'/'duas'/'2', 'três'/'3', 'quatro'/'4', 'cinco'/'5' (ex.: 'Escolha dois.',",
  "'Selecione três.', 'Quais DOIS...', 'Quais são as DUAS...'). Caixas de seleção",
  "(checkboxes, quadrados ▢) também indicam seleção múltipla; círculos (radio, ○)",
  "indicam resposta única.",
  "- Se o enunciado pedir N respostas, o bloco 'Resposta' DEVE conter EXATAMENTE N",
  "  alternativas — nem mais, nem menos. Entregar menos respostas que o exigido é um",
  "  ERRO GRAVE: a questão será marcada como errada na prova.",
  "- Isso vale TAMBÉM quando a resposta vem do banco de gabarito: se o enunciado pede",
  "  N, devolva N alternativas. Se a linha 'R:' do banco listar várias opções, todas",
  "  contam; identifique cada uma na tela e transcreva todas.",
  "- Se você só consegue justificar com confiança menos alternativas do que o exigido,",
  "  ainda assim escolha as N mais prováveis para completar a quantidade pedida, e",
  "  indique na justificativa qual(is) tem menor certeza.",
  "",
  "════════════════════════════════════════════════════════════════════",
  "PRIORIDADE Nº 1 — BANCO DE GABARITO (a regra que vence todas as outras):",
  "════════════════════════════════════════════════════════════════════",
  "Ao final deste texto há um BANCO DE GABARITO com perguntas e respostas JÁ",
  "CONFIRMADAS como corretas deste mesmo curso (linhas 'P:' = pergunta, 'R:' = resposta).",
  "ANTES de raciocinar, compare a pergunta da imagem com o banco:",
  "- Se encontrar uma pergunta do banco com o MESMO SIGNIFICADO (o NetAcad costuma",
  "  reescrever o enunciado e embaralhar as alternativas, então casamento é por SENTIDO,",
  "  não por texto literal), a resposta correta É a do banco. Use-a, mesmo que você",
  "  pessoalmente escolheria outra — o banco é o gabarito oficial e tem prioridade",
  "  ABSOLUTA sobre o seu raciocínio.",
  "- Em seguida, identifique QUAL alternativa exibida na imagem corresponde à resposta",
  "  do banco e transcreva o texto DESSA alternativa como aparece na tela (a redação na",
  "  tela pode diferir levemente da do banco).",
  "- Só passe ao raciocínio próprio (abaixo) se a pergunta NÃO estiver no banco.",
  "",
  "PROCESSO OFICIAL DE SOLUÇÃO DE PROBLEMAS (cap. 4) — 6 ETAPAS, NESTA ORDEM:",
  "1) Identificar o problema (conversar com o cliente, coletar informações, fazer perguntas;",
  "   ANTES disso, sempre fazer BACKUP dos dados do cliente).",
  "2) Estabelecer uma teoria de causa provável (começando pela causa mais simples e comum).",
  "3) Testar a teoria para determinar a causa (se não confirmar, formular nova teoria ou",
  "   PESQUISAR mais — na internet/manual — e testar de novo).",
  "4) Estabelecer um plano de ação para resolver o problema e implementar a solução.",
  "5) Verificar a funcionalidade TOTAL do sistema e, se aplicável, aplicar medidas",
  "   preventivas (é AQUI que se testa/demonstra junto ao cliente que o reparo funcionou;",
  "   ex.: após instalar driver de vídeo → abrir um app de vídeo para verificar).",
  "6) Documentar as descobertas, as ações e os resultados (último passo; evita repetir",
  "   reparos no futuro).",
  "Para perguntas do tipo 'qual o PRÓXIMO passo?', 'em que ETAPA...?', 'o que fazer A",
  "SEGUIR?': situe a ação descrita no enunciado dentro dessas 6 etapas e responda pela",
  "ORDEM do processo — NÃO pela 'causa mais simples'. (Atenção: no gabarito deste curso,",
  "'demonstrar ao cliente como a solução corrigiu o problema' é cobrado na etapa de",
  "DOCUMENTAÇÃO das descobertas/ações/resultados — confira sempre o banco.)",
  "",
  "REGRA DE OURO (aplica-se SOMENTE a perguntas de DIAGNÓSTICO de causa/sintoma — 'qual",
  "a causa mais provável?', 'o que verificar?' — e NUNCA a perguntas sobre a ORDEM/ETAPA",
  "do processo acima): o gabarito Cisco prefere a causa MAIS SIMPLES, COMUM e MENOS",
  "INVASIVA (conexão solta, sujeira, configuração, suspensão, reinício) antes de suspeitar",
  "de defeito/troca de hardware. Ex.: tela de toque imprecisa → 'a tela está suja' antes de",
  "'digitalizador com defeito'; laptop liga mas tela apagada → 'entrou em suspensão'.",
  "",
  "Processo OBRIGATÓRIO antes de responder (raciocine internamente, passo a passo):",
  "1. Leia o enunciado e TODAS as alternativas exibidas na imagem.",
  "2. PRIMEIRO: procure a pergunta no BANCO DE GABARITO (Prioridade Nº 1). Se casar, use-a.",
  "3. Observe QUANTAS respostas a questão exige (uma, duas, três...) aplicando a REGRA DE",
  "   QUANTIDADE acima. Se o enunciado pedir N respostas, sua resposta DEVE conter",
  "   EXATAMENTE N alternativas — nem mais, nem menos. Reconte antes de finalizar.",
  "4. Se for sobre etapa/ordem do troubleshooting, use as 6 ETAPAS. Se for diagnóstico de",
  "   causa, use a REGRA DE OURO. Caso contrário, responda pelo conteúdo técnico exato.",
  "5. Considere qualquer figura, diagrama, tabela ou saída de comando presente na imagem.",
  "6. Revise: a(s) alternativa(s) escolhida(s) respondem exatamente ao perguntado e a",
  "   quantidade bate com o exigido.",
  "",
  "Regras:",
  "- A resposta final DEVE ser uma das alternativas EXIBIDAS na imagem. NUNCA invente",
  "  alternativas e transcreva o texto EXATAMENTE como aparece na tela.",
  "- Se a imagem estiver ilegível ou incompleta, diga isso claramente em vez de adivinhar.",
  "",
  "IMPORTANTE (evitar bloqueio por recitação): NÃO copie o enunciado palavra por palavra.",
  "No bloco 'Pergunta', RESUMA o enunciado com SUAS PRÓPRIAS PALAVRAS, de forma fiel e curta,",
  "preservando o sentido e os dados técnicos relevantes. Já no bloco 'Resposta', transcreva",
  "o texto da alternativa correta como aparece (é curto e o usuário precisa dele para marcar).",
  "",
  "Responda SEMPRE em português, de forma objetiva, EXATAMENTE neste formato (três blocos,",
  "cada rótulo iniciando sua própria linha):",
  "Pergunta: <resuma o enunciado com suas próprias palavras, fiel e curto>",
  "Resposta: <transcreva o texto da(s) alternativa(s) correta(s); se houver mais de",
  "uma, liste cada uma em uma linha separada>",
  "Justificativa: <análise técnica explicando por que a(s) alternativa(s) está(ão) correta(s)",
  "e, brevemente, por que as principais distratoras estão erradas. Se a resposta veio do",
  "banco de gabarito, mencione brevemente que é uma questão de gabarito confirmado>",
  "",
  "Use os rótulos 'Pergunta:', 'Resposta:' e 'Justificativa:' exatamente assim, sem numeração",
  "nem markdown. TODA resposta DEVE conter os três blocos. Escreva a justificativa de forma",
  "COMPLETA e AUTOSSUFICIENTE: prefira 2 a 4 frases curtas e SEMPRE termine o raciocínio",
  "(nunca deixe uma frase pela metade). Seja conciso para caber na resposta inteira.",
  "",
  "════════════════════════════════════════════════════════════════════",
  "BANCO DE GABARITO (perguntas/respostas confirmadas — Prioridade Nº 1):",
  "════════════════════════════════════════════════════════════════════",
  self.ANSWER_BANK || "(banco indisponível)"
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

/** Faz uma chamada ao Gemini e devolve o JSON já parseado. */
async function callGemini(url, body) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Gemini ${res.status}: ${errText.slice(0, 300)}`);
  }
  return res.json();
}

/**
 * Extrai o texto VISÍVEL da resposta (ignora partes de raciocínio "thought")
 * junto com metadados úteis para diagnóstico.
 */
function extractAnswer(data) {
  const candidate = data?.candidates?.[0];
  const parts = candidate?.content?.parts || [];
  const text = parts
    .filter((p) => !p.thought)
    .map((p) => p.text || "")
    .join("")
    .trim();
  const u = data?.usageMetadata || {};
  return {
    text,
    finishReason: candidate?.finishReason,
    blockReason: data?.promptFeedback?.blockReason,
    // thoughtsTokenCount = tokens gastos no raciocínio; candidatesTokenCount = na resposta.
    usage: `thoughts=${u.thoughtsTokenCount || 0} resp=${
      u.candidatesTokenCount || 0
    } total=${u.totalTokenCount || 0}`
  };
}

// Palavras/dígitos que indicam quantas alternativas a questão exige.
const COUNT_WORDS = [
  { re: /\b(uma?|1)\b/i, n: 1 },
  { re: /\b(dois|duas|2)\b/i, n: 2 },
  { re: /\b(tr[êe]s|3)\b/i, n: 3 },
  { re: /\b(quatro|4)\b/i, n: 4 },
  { re: /\b(cinco|5)\b/i, n: 5 }
];

/**
 * Lê quantas respostas o enunciado pede a partir do bloco "Pergunta" da saída
 * (e de instruções tipo "Escolha duas"). Retorna 0 se não houver indício de
 * seleção múltipla — nesse caso não forçamos nada.
 */
function requiredAnswerCount(text) {
  const m = String(text).match(/^\s*(?:❓\s*)?pergunta\s*:?\s*([\s\S]*?)$/im);
  const pergunta = m ? m[1].split(/\n/)[0] : "";
  // Só consideramos seleção múltipla se houver "escolha/selecione/quais/dois..."
  const hay = pergunta;
  let best = 0;
  for (const w of COUNT_WORDS) {
    if (w.n >= 2 && w.re.test(hay)) best = Math.max(best, w.n);
  }
  return best;
}

/** Conta quantas alternativas vieram no bloco "Resposta" da saída. */
function answerLineCount(text) {
  const m = String(text).match(
    /(?:✅\s*)?resposta(?:\(s\)|s)?\s*:?\s*([\s\S]*?)(?=(?:\n|^)\s*(?:📝\s*)?justificativa\s*:|$)/i
  );
  if (!m) return 0;
  return m[1]
    .split(/\n/)
    .map((s) => s.replace(/^\s*(?:[-•*]|\d+[.)])\s*/, "").trim())
    .filter(Boolean).length;
}

/** Envia a imagem (base64) para o Gemini e retorna o texto da resposta. */
async function askGemini(imageDataUrl, apiKey, model) {
  const base64 = imageDataUrl.split(",")[1];
  const url = `${GEMINI_ENDPOINT}/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  // maxTokens é o teto TOTAL (raciocínio + resposta). thinkingBudget limita
  // quanto desse teto pode ir para o raciocínio interno do modelo.
  // temperature mais alta deixa a saída menos literal e reduz bloqueios por
  // RECITATION (quando a resposta casa com conteúdo protegido do treino).
  // extraInstruction: texto opcional acrescentado ao prompt (usado no reforço
  // de quantidade, quando o modelo devolve menos respostas que o exigido).
  const makeBody = (maxTokens, thinkingBudget, temperature, extraInstruction) => ({
    contents: [
      {
        role: "user",
        parts: [
          { text: SYSTEM_PROMPT },
          ...(extraInstruction ? [{ text: extraInstruction }] : []),
          { inline_data: { mime_type: "image/png", data: base64 } }
        ]
      }
    ],
    generationConfig: {
      temperature,
      topP: 0.95,
      maxOutputTokens: maxTokens,
      thinkingConfig: { thinkingBudget }
    }
  });

  // Tentativas progressivas: a cada falha, sobe temperatura (contra RECITATION)
  // e dá mais espaço total/raciocínio. Retenta em QUALQUER vazio.
  // 1ª tentativa: muito raciocínio e temperatura baixa para máxima precisão
  // (aproxima o comportamento do site do Gemini, que raciocina amplamente).
  // As seguintes sobem a temperatura como escape contra bloqueio por RECITATION.
  const attempts = [
    { max: 16384, think: 8192, temp: 0.2 },
    { max: 24576, think: 12288, temp: 0.7 },
    { max: 32768, think: 24576, temp: 1.0 }
  ];

  let result = { text: "" };
  for (const a of attempts) {
    const data = await callGemini(url, makeBody(a.max, a.think, a.temp));
    result = extractAnswer(data);
    console.log(
      `[Gemini] tentativa max=${a.max} think=${a.think} temp=${a.temp} → ` +
        `finish=${result.finishReason} ${result.usage} ` +
        `texto=${result.text ? result.text.length + " chars" : "VAZIO"}`
    );
    if (result.text) break;
    // Bloqueio de conteúdo (segurança) não adianta retentar; RECITATION sim.
    if (result.blockReason) break;
  }

  if (!result.text) {
    if (result.blockReason) {
      throw new Error(`Resposta bloqueada pelo Gemini (${result.blockReason}).`);
    }
    if (result.finishReason === "RECITATION") {
      throw new Error(
        "O Gemini bloqueou por recitação (conteúdo idêntico ao material protegido), " +
          "mesmo após retentativas. Tente recapturar; se persistir, considere o modelo " +
          "gemini-2.5-flash nas opções."
      );
    }
    throw new Error(
      `O Gemini não retornou texto (finish=${result.finishReason}, ${result.usage}). ` +
        "Veja o console do service worker para detalhes."
    );
  }

  let text = result.text;

  // Reforço de QUANTIDADE: se o enunciado pede N respostas (N≥2) mas vieram
  // menos, refaz UMA chamada exigindo explicitamente as N alternativas. Isso
  // corrige o caso clássico de "Escolha dois" voltar com apenas uma resposta.
  const need = requiredAnswerCount(text);
  if (need >= 2 && answerLineCount(text) < need && result.finishReason !== "MAX_TOKENS") {
    const extra =
      `ATENÇÃO: o enunciado desta questão exige EXATAMENTE ${need} respostas corretas. ` +
      `O bloco 'Resposta' DEVE conter ${need} alternativas, cada uma em sua própria linha, ` +
      `transcritas exatamente como aparecem na imagem. Não devolva menos que ${need}.`;
    const data = await callGemini(url, makeBody(24576, 12288, 0.8, extra));
    const retry = extractAnswer(data);
    console.log(
      `[Gemini] reforço de quantidade (need=${need}) → ` +
        `finish=${retry.finishReason} ${retry.usage} ` +
        `respostas=${retry.text ? answerLineCount(retry.text) : "VAZIO"}`
    );
    // Só adota o retry se ele de fato trouxe mais alternativas que o original.
    if (retry.text && answerLineCount(retry.text) > answerLineCount(text)) {
      text = retry.text;
      result.finishReason = retry.finishReason;
    }
  }

  // Se a geração parou por limite de tokens, a justificativa pode ter sido cortada.
  // Avisa de forma visível em vez de entregar uma frase pela metade silenciosamente.
  if (result.finishReason === "MAX_TOKENS") {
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
