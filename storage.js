/*
 * storage.js — persistência do histórico de perguntas/respostas em IndexedDB.
 * Carregado como content script (mesmo "isolated world" do content.js), expõe
 * o objeto global `QuizStorage`. IndexedDB é usado em vez de chrome.storage.local
 * porque as imagens PNG das perguntas estouram facilmente o limite de cota.
 */
(function () {
  const DB_NAME = "itessentials_helper";
  const DB_VERSION = 1;
  const STORE = "questions";

  function openDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE, { keyPath: "id", autoIncrement: true });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  function tx(db, mode) {
    return db.transaction(STORE, mode).objectStore(STORE);
  }

  const QuizStorage = {
    /** Salva um item { timestamp, imageDataUrl, answerText, model }. Retorna o id. */
    async add(item) {
      const db = await openDb();
      return new Promise((resolve, reject) => {
        const req = tx(db, "readwrite").add({
          timestamp: item.timestamp || Date.now(),
          imageDataUrl: item.imageDataUrl,
          answerText: item.answerText,
          model: item.model || ""
        });
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
        db.transaction(STORE).oncomplete = () => db.close();
      });
    },

    /** Retorna todos os itens ordenados por id (ordem de inserção). */
    async getAll() {
      const db = await openDb();
      return new Promise((resolve, reject) => {
        const req = tx(db, "readonly").getAll();
        req.onsuccess = () => {
          const items = (req.result || []).sort((a, b) => a.id - b.id);
          resolve(items);
        };
        req.onerror = () => reject(req.error);
      });
    },

    /** Conta quantos itens existem. */
    async count() {
      const db = await openDb();
      return new Promise((resolve, reject) => {
        const req = tx(db, "readonly").count();
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    },

    /** Limpa todo o histórico. */
    async clear() {
      const db = await openDb();
      return new Promise((resolve, reject) => {
        const req = tx(db, "readwrite").clear();
        req.onsuccess = () => resolve(true);
        req.onerror = () => reject(req.error);
      });
    }
  };

  // Expõe no escopo global do content script.
  self.QuizStorage = QuizStorage;
})();
