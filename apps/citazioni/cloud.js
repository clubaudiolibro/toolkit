/* Citazioni in Immagine — archivio online e import dal Kobo.
   - All'apertura carica le citazioni dalla tabella Supabase `citazioni` (supabase/citazioni.sql).
   - «Importa dal Kobo» legge il file interno del Kobo (.kobo/KoboReader.sqlite) direttamente nel browser,
     aggiunge all'archivio solo le citazioni nuove e ricarica l'elenco. Nessun file lascia il computer:
     vanno su Supabase solo titolo, autore e testo delle citazioni.
   - Scaricare o copiare un'immagine segna la citazione come «creata»; le già create restano
     nell'archivio e si vedono con «Mostra anche citazioni già create».
   Senza login o senza cloud il caricamento manuale del CSV funziona come prima. */
"use strict";
(function () {
  const TABLE = "citazioni";
  const SQLJS = "https://cdn.jsdelivr.net/npm/sql.js@1.13.0/dist/";
  const RELOGIN_KEY = "citazioni.relogin";
  /* Numero nel nome dei file = ordine di creazione. Regola fissata il 14/12/2026: l'ultima creata
     («La gente si contorce per il terrore…», Un mondo altrove) è la 104, quindi le nuove partono da 105. */
  const FIRST_NEW_NUMBER = 105;
  const $ = id => document.getElementById(id);
  let client = null, userId = null;

  /* ---------- utilità ---------- */
  const slugT = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  const normQ = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "");
  const keyOf = (t, q) => slugT(t) + "|" + normQ(q);
  function say(id, text, cls) { const el = $(id); if (el) { el.textContent = text; if (cls !== undefined) el.className = cls; } }
  function errText(e) { return e && (e.message || e.details) ? String(e.message || e.details) : "errore sconosciuto"; }
  const isAuthError = e => !!e && (e.status === 401 || e.status === 403 || /jwt|token|not authenticated|permission denied/i.test(e.message || ""));
  const missingTable = e => !!e && (e.code === "42P01" || e.code === "PGRST205" || /citazioni.*(does not exist|not find)|schema cache/i.test(e.message || ""));

  async function relogin() {
    try { await Toolbox.signOut(); } catch (e) {}
    try { sessionStorage.setItem(RELOGIN_KEY, String(Date.now())); } catch (e) {}
    location.replace(Toolbox.homeUrl() + "?next=" + encodeURIComponent("apps/citazioni/"));
  }
  function justRelogged() { try { return Date.now() - Number(sessionStorage.getItem(RELOGIN_KEY) || 0) < 60000; } catch (e) { return false; } }

  /* ---------- collegamento ---------- */
  async function connect() {
    if (client && userId) return true;
    if (!window.Toolbox || location.protocol === "file:") return false;
    const c = await Toolbox.getClient();
    if (!c) return false;
    const { data } = await c.auth.getSession();
    if (!data || !data.session) {
      if (navigator.onLine && !justRelogged()) { await relogin(); }
      return false;
    }
    client = c; userId = data.session.user.id;
    return true;
  }

  async function fetchAll() {
    const out = [], size = 1000;
    for (let from = 0; ; from += size) {
      const { data, error } = await client.from(TABLE).select("*").order("numero", { ascending: true }).range(from, from + size - 1);
      if (error) throw error;
      out.push(...data);
      if (data.length < size) break;
    }
    return out;
  }

  /* Ordine: libri dal più recente (ultima evidenziazione o aggiunta), dentro il libro in ordine di lettura */
  function toItems(rows) {
    const books = new Map();
    rows.forEach(r => {
      const k = slugT(r.titolo), d = r.evidenziata_il || r.aggiunta_il || "";
      const b = books.get(k) || { last: "", rows: [] };
      if (d > b.last) b.last = d;
      b.rows.push(r); books.set(k, b);
    });
    const ordered = Array.from(books.values()).sort((a, b) => (a.last < b.last ? 1 : a.last > b.last ? -1 : 0));
    const out = [];
    ordered.forEach(b => {
      b.rows.sort((x, y) => (x.ordine - y.ordine) || (x.numero - y.numero));
      b.rows.forEach(r => out.push({ id: r.id, n: r.num_file != null ? r.num_file : r.numero, nf: r.num_file, k: r.chiave, t: r.titolo, a: r.autore, q: r.testo, c: !!r.creata }));
    });
    return out;
  }

  async function load(note) {
    try {
      if (!(await connect())) {
        say("cloudMsg", "Archivio online non disponibile: accedi dalla home. Intanto puoi caricare un CSV.");
        return false;
      }
      say("cloudMsg", "Caricamento dell'archivio…");
      let rows;
      try { rows = await fetchAll(); }
      catch (e) { if (isAuthError(e) && !justRelogged()) { await relogin(); return false; } throw e; }
      try { sessionStorage.removeItem(RELOGIN_KEY); } catch (e) {}
      API.active = true; API.available = true;
      const items = toItems(rows), done = items.filter(i => i.c).length;
      setItems(items);
      say("cloudMsg", (note ? note + " " : "") + "Archivio: " + items.length + " citazioni, " + (items.length - done) + " da creare, " + done + " già create.");
      return true;
    } catch (e) {
      API.active = false; API.available = false;
      if (missingTable(e)) say("cloudMsg", "Archivio non ancora preparato: va eseguito una volta supabase/citazioni.sql nel SQL Editor di Supabase.");
      else say("cloudMsg", "Archivio online non raggiungibile (" + errText(e) + "). Puoi caricare un CSV.");
      return false;
    }
  }

  async function insertRows(rows) {
    let added = 0;
    for (let i = 0; i < rows.length; i += 500) {
      const part = rows.slice(i, i + 500).map(r => Object.assign({ user_id: userId }, r));
      const { data, error } = await client.from(TABLE).upsert(part, { onConflict: "user_id,chiave", ignoreDuplicates: true }).select("id");
      if (error) throw error;
      added += (data || []).length;
    }
    return added;
  }

  /* ---------- lettura del Kobo ---------- */
  const IDB = {
    open() {
      return new Promise(res => {
        try {
          const r = indexedDB.open("citazioni-kobo", 1);
          r.onupgradeneeded = () => r.result.createObjectStore("h");
          r.onsuccess = () => res(r.result); r.onerror = () => res(null);
        } catch (e) { res(null); }
      });
    },
    async get() { const db = await this.open(); if (!db) return null; return new Promise(res => { try { const q = db.transaction("h").objectStore("h").get("dir"); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); } catch (e) { res(null); } }); },
    async put(v) { const db = await this.open(); if (!db) return; try { db.transaction("h", "readwrite").objectStore("h").put(v, "dir"); } catch (e) {} }
  };

  async function fileFromDir(dir) {
    // va bene sia il Kobo stesso sia la cartella .kobo
    try { const fh = await dir.getFileHandle("KoboReader.sqlite"); return await fh.getFile(); } catch (e) {}
    try { const k = await dir.getDirectoryHandle(".kobo"); const fh = await k.getFileHandle("KoboReader.sqlite"); return await fh.getFile(); } catch (e) {}
    return null;
  }

  function pickFileManually() {
    return new Promise(res => {
      const inp = document.createElement("input");
      inp.type = "file"; inp.accept = ".sqlite,application/octet-stream,application/x-sqlite3";
      inp.onchange = () => res(inp.files[0] || null);
      inp.click();
    });
  }

  async function getKoboFile() {
    if (!window.showDirectoryPicker) {
      say("koboMsg", "Scegli il file KoboReader.sqlite nella cartella .kobo del Kobo.");
      return pickFileManually();
    }
    let dir = await IDB.get();
    if (dir) {
      try {
        const p = await dir.requestPermission({ mode: "read" });
        if (p === "granted") { const f = await fileFromDir(dir); if (f) return f; }
      } catch (e) {}
    }
    say("koboMsg", "Scegli il Kobo (oppure la cartella .kobo al suo interno).");
    try { dir = await window.showDirectoryPicker({ id: "kobo", mode: "read" }); }
    catch (e) { if (e && e.name === "AbortError") return null; say("koboMsg", "Questa cartella non si può aprire: scegli direttamente il file KoboReader.sqlite."); return pickFileManually(); }
    const f = await fileFromDir(dir);
    if (f) { await IDB.put(dir); return f; }
    say("koboMsg", "In questa cartella non c'è KoboReader.sqlite: scegli il file a mano (sta nella cartella .kobo del Kobo).");
    return pickFileManually();
  }

  let SQL = null;
  function loadSqlJs() {
    if (SQL) return Promise.resolve(SQL);
    return new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = SQLJS + "sql-wasm.js";
      s.onload = () => initSqlJs({ locateFile: f => SQLJS + f }).then(m => { SQL = m; res(m); }, rej);
      s.onerror = () => rej(new Error("impossibile scaricare il lettore del database"));
      document.head.appendChild(s);
    });
  }

  /* Evidenziazioni del Kobo: testo solo ripulito degli spazi iniziali e finali (come faceva la formattazione con l'LLM);
     note personali e segnalibri senza testo esclusi. */
  async function readKobo(file) {
    const S = await loadSqlJs();
    const db = new S.Database(new Uint8Array(await file.arrayBuffer()));
    try {
      const cols = new Set((db.exec("PRAGMA table_info(Bookmark)")[0] || { values: [] }).values.map(v => v[1]));
      if (!cols.has("Text")) throw new Error("il file non sembra il database del Kobo");
      const hidden = cols.has("Hidden") ? " AND coalesce(b.Hidden,'false') NOT IN ('true','1')" : "";
      const cp = cols.has("ChapterProgress") ? "b.ChapterProgress" : "0";
      const q = "SELECT b.BookmarkID, b.VolumeID, b.Text, b.DateCreated, " + cp + "," +
        " (SELECT Title FROM content WHERE ContentID = b.VolumeID AND ContentType = 6 LIMIT 1)," +
        " (SELECT Attribution FROM content WHERE ContentID = b.VolumeID AND ContentType = 6 LIMIT 1)," +
        " (SELECT min(VolumeIndex) FROM content WHERE ContentID = b.ContentID)" +
        " FROM Bookmark b WHERE b.Text IS NOT NULL AND trim(b.Text) <> ''" + hidden;
      const res = db.exec(q)[0];
      return (res ? res.values : []).map(v => {
        const vol = String(v[1] || ""), title = String(v[5] || "").trim() ||
          decodeURIComponent(vol.replace(/^.*[\/\\]/, "").replace(/\.(kepub\.)?epub$/i, "")) || "Senza titolo";
        const d = v[3] ? new Date(String(v[3]).replace(" ", "T")) : null;
        return {
          t: title, a: String(v[6] || "").trim(), q: String(v[2]).trim(),
          ordine: (Number(v[7]) || 0) + (Math.min(0.999999, Math.max(0, Number(v[4]) || 0))),
          data: d && !isNaN(d) ? d.toISOString() : null
        };
      });
    } finally { db.close(); }
  }

  /* Doppioni nello stesso libro: testo uguale o contenuto per intero in un altro → resta solo il più lungo */
  function dedupe(list, existing) {
    const byBook = new Map();
    existing.forEach(it => { const k = slugT(it.t); (byBook.get(k) || byBook.set(k, []).get(k)).push(normQ(it.q)); });
    const fresh = new Map();
    list.forEach(it => { const k = slugT(it.t); (fresh.get(k) || fresh.set(k, []).get(k)).push(it); });
    const out = []; let skipped = 0;
    fresh.forEach((arr, k) => {
      const old = byBook.get(k) || [];
      const norm = arr.map(it => normQ(it.q));
      arr.forEach((it, i) => {
        const n = norm[i];
        if (!n) { skipped++; return; }
        const inOld = old.some(o => o.includes(n));
        const inNew = norm.some((m, j) => j !== i && (m.length > n.length ? m.includes(n) : (m === n && j < i)));
        if (inOld || inNew) skipped++; else out.push(it);
      });
    });
    return { out, skipped };
  }

  async function importKobo() {
    const btn = $("koboBtn");
    try {
      const file = await getKoboFile();
      if (!file) { say("koboMsg", ""); return; }
      btn.disabled = true;
      say("koboMsg", "Leggo le evidenziazioni del Kobo…");
      const list = await readKobo(file);
      if (!list.length) { say("koboMsg", "Nel Kobo non ci sono evidenziazioni."); return; }
      const online = await connect() && API.available !== false;
      if (!online) {
        // senza archivio: si caricano in locale, come un CSV
        const { out } = dedupe(list, []);
        API.active = false;
        setItems(out.map((it, i) => ({ n: i + 1, t: it.t, a: it.a, q: it.q, c: false })));
        say("koboMsg", out.length + " citazioni lette dal Kobo (non salvate: archivio online non disponibile).");
        return;
      }
      const existing = await fetchAll();
      const { out, skipped } = dedupe(list, existing.map(r => ({ t: r.titolo, q: r.testo })));
      const rows = out.map(it => ({ chiave: keyOf(it.t, it.q), titolo: it.t, autore: it.a, testo: it.q, origine: "kobo", ordine: it.ordine, evidenziata_il: it.data }));
      const added = rows.length ? await insertRows(rows) : 0;
      const books = new Set(out.map(it => slugT(it.t))).size;
      const note = added ? "Kobo: " + added + " citazioni nuove" + (books ? " da " + books + (books === 1 ? " libro" : " libri") : "") + "." : "Kobo: nessuna citazione nuova.";
      say("koboMsg", note + (skipped ? " " + skipped + " già presenti o doppioni scartati." : ""));
      await load();
    } catch (e) {
      say("koboMsg", "Import non riuscito: " + errText(e) + ".");
    } finally { if (btn) btn.disabled = false; }
  }

  /* CSV caricato a mano → archivio (utile la prima volta, per portare dentro anche le già create) */
  async function saveCsv() {
    const btn = $("cloudSave");
    try {
      if (!(await connect())) { say("cloudMsg", "Accedi dalla home per salvare nell'archivio."); return; }
      btn.disabled = true;
      const its = getItems();
      const now = new Date().toISOString();
      const rows = its.filter(it => it.q).map((it, i) => ({
        chiave: keyOf(it.t, it.q), titolo: it.t, autore: it.a, testo: it.q, origine: "csv",
        creata: !!it.c, creata_il: it.c ? now : null, ordine: i
      }));
      const added = await insertRows(rows);
      await load("Dal file: " + added + " citazioni aggiunte all'archivio" + (rows.length - added ? ", " + (rows.length - added) + " c'erano già" : "") + ".");
      btn.classList.add("hidden");
    } catch (e) {
      say("cloudMsg", "Salvataggio non riuscito: " + errText(e) + ".");
    } finally { if (btn) btn.disabled = false; }
  }

  /* ---------- modifiche dall'app ---------- */
  function report(e) { say("status", "Archivio online: modifica non salvata (" + errText(e) + ").", "hint warn"); }
  async function update(id, patch) {
    if (!client || !id) return;
    const { error } = await client.from(TABLE).update(patch).eq("id", id);
    if (error) report(error);
  }
  const timers = new Map();
  const API = {
    active: false,        // true quando l'elenco viene dall'archivio online
    available: undefined,
    /* Alla prima creazione la citazione prende il numero successivo all'ultimo usato (minimo 105) e lo tiene per sempre */
    assignNumbers(list) {
      if (!this.active) return;
      const all = getItems();
      let next = Math.max(FIRST_NEW_NUMBER, all.reduce((m, it) => (it.nf != null && it.nf > m ? it.nf : m), 0) + 1);
      list.forEach(it => {
        if (!it || !it.id || it.nf != null) return;
        it.nf = it.n = next++;
        update(it.id, { num_file: it.nf });
      });
    },
    setCreated(list, value) {
      if (!this.active) return;
      const ids = list.filter(it => it && it.id).map(it => it.id);
      if (!ids.length) return;
      const patch = { creata: !!value, creata_il: value ? new Date().toISOString() : null };
      client.from(TABLE).update(patch).in("id", ids).then(({ error }) => { if (error) report(error); });
    },
    saveEdit(it) {
      if (!this.active || !it || !it.id) return;
      clearTimeout(timers.get(it.id));
      timers.set(it.id, setTimeout(() => update(it.id, { titolo: it.t, autore: it.a, testo: it.q }), 800));
    },
    async add(it) {
      if (!this.active || !client) return;
      const { data, error } = await client.from(TABLE)
        .insert({ user_id: userId, chiave: "manuale:" + (crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random()), titolo: it.t, autore: it.a, testo: it.q, origine: "manuale", ordine: 1e9 })
        .select("id, numero").single();
      if (error) { report(error); return; }
      it.id = data.id; it.n = data.numero;
    },
    remove(it) {
      if (!this.active || !it || !it.id) return;
      client.from(TABLE).delete().eq("id", it.id).then(({ error }) => { if (error) report(error); });
    },
    csvLoaded() {
      this.active = false;
      const b = $("cloudSave");
      if (b && this.available) b.classList.remove("hidden");
    },
    reload: () => load()
  };
  window.CitCloud = API;

  document.addEventListener("click", e => {
    if (e.target.closest("#koboBtn")) importKobo();
    else if (e.target.closest("#cloudSave")) saveCsv();
    else if (e.target.closest("#cloudReload")) load();
  });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => load()); else load();
})();
