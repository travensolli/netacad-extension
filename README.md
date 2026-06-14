# IT Essentials Helper (NetAcad)

Extensão de navegador (Chrome/Edge, Manifest V3) **híbrida, com humano no controle**, para os
testes de conhecimento do **Cisco IT Essentials** no NetAcad.

Você avança as perguntas normalmente; quando quiser, clica num botão e a extensão:

1. Tira um **screenshot** da aba — funciona mesmo com a pergunta dentro de um iframe cross-origin;
2. **Recorta** a região da pergunta (você desenha uma vez e ela fica memorizada);
3. Envia a imagem ao **Google Gemini** (visão) com um prompt especializado em IT Essentials;
4. Mostra a(s) alternativa(s) correta(s) num painel sobreposto;
5. **Registra** imagem + resposta para você **exportar um gabarito** ao final da sessão.

> A interface fica no **canto inferior esquerdo** da página.

---

## Requisitos

- Google Chrome ou Microsoft Edge (Manifest V3).
- Uma **API key do Google Gemini** (gratuita, com cota) — https://aistudio.google.com/apikey

## Instalação

1. Gere a **API key** do Gemini em https://aistudio.google.com/apikey
2. Abra `chrome://extensions` (ou `edge://extensions`).
3. Ative o **Modo desenvolvedor** (canto superior direito).
4. Clique em **Carregar sem compactação** (*Load unpacked*) e selecione esta pasta.
5. Abra as **Opções** da extensão, cole a API key e (opcional) ajuste o modelo. **Salve.**

> Sempre que você editar arquivos da extensão (ou as permissões), volte em
> `chrome://extensions` e clique em **recarregar (↻)** no card, depois atualize a página do NetAcad.

## Uso

1. Abra o teste de IT Essentials no NetAcad.
2. Clique em **⛶ Definir região** e arraste um retângulo sobre a área onde a pergunta aparece.
   Faça isso **uma vez** — a região fica salva e é reutilizada.
3. Clique em **📷 Responder pergunta** (ou use o atalho **Ctrl+Shift+Y**).
   O painel mostra a(s) resposta(s) correta(s) com uma justificativa curta.
4. Avance para a próxima pergunta e repita o passo 3.
5. Ao final: **🗂 Histórico → ⬇ Exportar documento** baixa um HTML com a **imagem de cada
   pergunta + a resposta**. Para PDF, abra o HTML e use **Imprimir → Salvar como PDF**.

### Botões da interface

| Botão | Ação |
|---|---|
| 📷 **Responder pergunta** | Captura, recorta e consulta o Gemini (atalho `Ctrl+Shift+Y`) |
| ⛶ **Definir região** | Redesenha a área da pergunta a ser capturada |
| 🗂 **Histórico** | Abre o painel com o contador e as ações de exportar/limpar |
| ⬇ **Exportar documento** | Baixa o gabarito HTML da sessão (imagens + respostas) |
| 🗑 **Limpar** | Apaga o histórico da sessão |

## Configuração (Opções)

- **API key do Gemini** — fica salva apenas localmente, no `chrome.storage.local`.
- **Modelo** — padrão `gemini-2.5-flash` (rápido/barato). Para mais precisão, use um modelo
  "pro" com visão (ex.: `gemini-2.5-pro`). Se sua conta usar outro nome de modelo, basta trocar aqui.

## Solução de problemas

| Sintoma | Causa / solução |
|---|---|
| `Either the '<all_urls>' or 'activeTab' permission is required` | A permissão de captura não foi aplicada. Recarregue a extensão em `chrome://extensions` (↻) e atualize a página. |
| "API key do Gemini não configurada" | Abra as **Opções** e salve sua chave. |
| `Gemini 400/403` | Chave inválida/sem cota, ou nome de modelo incorreto nas Opções. |
| "Defina a região da pergunta primeiro" | Clique em **⛶ Definir região** e desenhe o retângulo. |
| Recorte sai torto / cortado | Redesenhe a região. Em monitores HiDPI/zoom, o recorte ajusta pelo `devicePixelRatio`; se mudar o zoom da página, redesenhe. |
| Resposta vazia ou bloqueada | O Gemini pode ter bloqueado a imagem; tente novamente ou ajuste a região. |

## Arquivos

| Arquivo | Função |
|---|---|
| `manifest.json` | Configuração MV3 (permissões, content scripts, atalho) |
| `background.js` | Captura a aba, recorta a região (OffscreenCanvas) e chama o Gemini |
| `content.js` / `content.css` | Botão flutuante, seletor de região e painéis (Shadow DOM) |
| `storage.js` | Histórico em IndexedDB (`add` / `getAll` / `count` / `clear`) |
| `export.js` | Gera o documento HTML final |
| `options.html` / `options.js` | API key + modelo do Gemini |
| `icons/` | Ícones da extensão |

## Notas técnicas

- A pergunta fica num **iframe cross-origin** → ler o HTML é bloqueado pelo navegador. Por isso
  usamos **captura de pixels** (`chrome.tabs.captureVisibleTab`), que independe da origem.
- A região é salva em **CSS px** relativa ao viewport; o recorte ajusta pelo `devicePixelRatio`
  (importante em telas HiDPI / com zoom).
- A UI usa **Shadow DOM** para não conflitar com o CSS pesado do NetAcad.
- O histórico usa **IndexedDB** porque imagens PNG estouram a cota do `chrome.storage.local`.

## Privacidade

- A **API key** e o **histórico** ficam somente no seu navegador (`chrome.storage.local` e IndexedDB).
- As imagens das perguntas são enviadas ao **Google Gemini** apenas no momento da consulta, para
  obter a resposta. Nada é enviado a nenhum outro servidor.

## Aviso

Ferramenta de apoio ao estudo. Use de acordo com as regras da sua instituição/curso.
