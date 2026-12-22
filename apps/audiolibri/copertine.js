/* Diario degli Audiolibri — copertine (sola lettura).
   L'elenco viene dalla tabella `audiolibri_copertine`, le immagini dallo spazio privato `copertine-audiolibri`.
   Le immagini si salvano nella stessa memoria della Libreria (IndexedDB «libreria»): chi le ha già non le riscarica.
   Se manca qualcosa il Diario funziona come prima, senza copertina. */
"use strict";
window.Copertine = (function () {
  const SPAZIO = "copertine-audiolibri", CHIAVE = "adb.covers.v1";
  let versione = "", perPos = new Map(), perTitolo = new Map();

  function usa(o) {
    versione = o.v;
    const voci = o.l.map(([pos, titolo, file, colore]) => ({ pos, titolo, file, colore }));
    perPos = new Map(voci.map(c => [c.pos, c])); perTitolo = new Map(voci.map(c => [c.titolo, c]));
  }
  try { const o = JSON.parse(localStorage.getItem(CHIAVE) || "null"); if (o && Array.isArray(o.l)) usa(o); } catch (e) {}

  /** Copertina di un record del Diario, o null. La posizione vale solo se il titolo coincide. */
  function di(r) {
    const t = r.raw.title, p = perPos.get(r.id + 1), c = p && p.titolo === t ? p : perTitolo.get(t);
    return c && c.file ? c : null;
  }

  /** Aggiorna l'elenco se online è cambiato. → true se ci sono novità */
  async function aggiorna(client, ricorda) {
    const tab = () => client.from("audiolibri_copertine");
    const { data: u, error } = await tab().select("aggiornato_il").order("pos", { ascending: true }).limit(1);
    if (error) throw error;
    if (!u.length || u[0].aggiornato_il === versione) return false;
    const righe = [], passo = 1000;
    for (;;) {
      const { data, error: e } = await tab().select("pos,titolo,file,colore").order("pos", { ascending: true }).range(righe.length, righe.length + passo - 1);
      if (e) throw e;
      righe.push(...data);
      if (data.length < passo) break;
    }
    const o = { v: u[0].aggiornato_il, l: righe.map(c => [c.pos, c.titolo, c.file || "", /^#[0-9a-f]{6}$/i.test(c.colore || "") ? c.colore : ""]) };
    usa(o);
    if (ricorda) try { localStorage.setItem(CHIAVE, JSON.stringify(o)); } catch (e) {}
    return true;
  }

  /* ---------- immagini ---------- */
  let dbP = null;
  function db() {   // stessa versione e stessi archivi di apps/libreria/dati.js
    return dbP ||= new Promise(ok => {
      try {
        const r = indexedDB.open("libreria", 1);
        r.onupgradeneeded = () => ["archivio", "mini", "media"].forEach(n => r.result.createObjectStore(n));
        r.onsuccess = () => ok(r.result);
        r.onerror = r.onblocked = () => ok(null);
      } catch (e) { ok(null); }
    });
  }
  async function idb(nome, modo, fn) {
    const d = await db(); if (!d) return undefined;
    return new Promise(ok => {
      try {
        const t = d.transaction(nome, modo), r = fn(t.objectStore(nome));
        t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => ok(undefined);
      } catch (e) { ok(undefined); }
    });
  }
  const pronte = new Map();   // "mini/file" → Promise dell'indirizzo
  function immagine(misura, file) {
    const k = misura + "/" + file;
    if (!pronte.has(k)) {
      const p = (async () => {
        let buf = await idb(misura, "readonly", s => s.get(file));
        if (!buf) {
          const client = await Toolbox.getClient();
          const { data, error } = await client.storage.from(SPAZIO).download(k + ".webp");
          if (error) throw error;
          buf = await data.arrayBuffer();
          idb(misura, "readwrite", s => s.put(buf, file));
        }
        return URL.createObjectURL(new Blob([buf], { type: "image/webp" }));
      })();
      pronte.set(k, p);
      p.catch(() => pronte.delete(k));   // la prossima volta riprova
    }
    return pronte.get(k);
  }

  /** Riquadro da inserire nella pagina; l'immagine arriva con mostra(). */
  function riquadro(c, misura, alt) {
    return `<span class="cov-box" data-cover="${esc(c.file)}" data-misura="${misura}"${alt ? ` data-alt="${esc(alt)}"` : ""}${c.colore ? ` style="background:${c.colore}"` : ""}></span>`;
  }
  function mostra(dove = document) {
    dove.querySelectorAll("[data-cover]:not([data-pronta])").forEach(b => {
      b.dataset.pronta = "";
      immagine(b.dataset.misura, b.dataset.cover).then(u => {
        const i = new Image(); i.alt = b.dataset.alt || ""; i.src = u;
        b.replaceChildren(i); b.style.background = "none";
      }, () => { if (b.dataset.misura === "media") b.remove(); });
    });
  }
  return { di, aggiorna, riquadro, mostra };
})();
