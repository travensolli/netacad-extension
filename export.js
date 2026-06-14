/*
 * export.js — gera o documento HTML final da sessão (imagem da pergunta + resposta).
 * Carregado como content script; expõe o objeto global `QuizExport`.
 * O HTML é autocontido (imagens embutidas em base64) e estilizado para imprimir bem,
 * permitindo "Imprimir → Salvar como PDF".
 */
(function () {
  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function fmtDate(ts) {
    try {
      return new Date(ts).toLocaleString("pt-BR");
    } catch (e) {
      return "";
    }
  }

  function buildHtml(items) {
    const now = new Date();
    const sections = items
      .map((item, i) => {
        const answer = escapeHtml(item.answerText).replace(/\n/g, "<br>");
        return `
      <section class="q">
        <h2>Pergunta ${i + 1} <span class="meta">${escapeHtml(
          fmtDate(item.timestamp)
        )}${item.model ? " · " + escapeHtml(item.model) : ""}</span></h2>
        <img src="${item.imageDataUrl}" alt="Pergunta ${i + 1}">
        <div class="answer">${answer}</div>
      </section>`;
      })
      .join("\n");

    return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<title>IT Essentials — Gabarito da sessão</title>
<style>
  body { font-family: Arial, Helvetica, sans-serif; color: #222; margin: 32px; }
  header { border-bottom: 3px solid #6abf4b; padding-bottom: 12px; margin-bottom: 24px; }
  header h1 { margin: 0 0 4px; font-size: 22px; }
  header p { margin: 0; color: #666; font-size: 13px; }
  section.q { page-break-inside: avoid; margin-bottom: 28px; border: 1px solid #ddd;
              border-radius: 8px; padding: 16px; }
  section.q h2 { font-size: 16px; margin: 0 0 10px; }
  section.q h2 .meta { font-weight: normal; color: #888; font-size: 12px; }
  section.q img { max-width: 100%; height: auto; border: 1px solid #eee; border-radius: 4px; }
  .answer { margin-top: 12px; padding: 12px 14px; background: #f6fff3;
            border-left: 4px solid #6abf4b; border-radius: 4px; font-size: 14px; line-height: 1.5; }
  @media print { body { margin: 12px; } section.q { border-color: #ccc; } }
</style>
</head>
<body>
  <header>
    <h1>IT Essentials — Gabarito da sessão</h1>
    <p>Gerado em ${escapeHtml(now.toLocaleString("pt-BR"))} · ${items.length} pergunta(s)</p>
  </header>
  ${sections || "<p>Nenhuma pergunta registrada.</p>"}
</body>
</html>`;
  }

  function triggerDownload(html) {
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const d = new Date();
    const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(d.getDate()).padStart(2, "0")}`;
    const a = document.createElement("a");
    a.href = url;
    a.download = `gabarito-it-essentials-${stamp}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  const QuizExport = {
    /** Lê o histórico e baixa o documento HTML. Retorna a quantidade exportada. */
    async exportDocument() {
      const items = await self.QuizStorage.getAll();
      const html = buildHtml(items);
      triggerDownload(html);
      return items.length;
    }
  };

  self.QuizExport = QuizExport;
})();
