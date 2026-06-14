/* options.js — salva/recupera API key e modelo em chrome.storage.local. */
const apiKeyEl = document.getElementById("apiKey");
const modelEl = document.getElementById("model");
const statusEl = document.getElementById("status");

const DEFAULT_MODEL = "gemini-2.5-flash";

async function load() {
  const { geminiApiKey, geminiModel } = await chrome.storage.local.get([
    "geminiApiKey",
    "geminiModel"
  ]);
  if (geminiApiKey) apiKeyEl.value = geminiApiKey;
  modelEl.value = geminiModel || DEFAULT_MODEL;
}

async function save() {
  await chrome.storage.local.set({
    geminiApiKey: apiKeyEl.value.trim(),
    geminiModel: (modelEl.value.trim() || DEFAULT_MODEL)
  });
  statusEl.textContent = "Salvo ✓";
  setTimeout(() => (statusEl.textContent = ""), 2000);
}

document.getElementById("save").addEventListener("click", save);
load();
