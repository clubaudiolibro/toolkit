/* Citazioni in Immagine — archivio online e import dal Kobo.
   - All'apertura carica le citazioni dalla tabella Supabase `citazioni` (supabase/citazioni.sql).
   - «Importa dal Kobo» legge il file interno del Kobo (.kobo/KoboReader.sqlite) direttamente nel browser,
     aggiunge all'archivio solo le citazioni nuove e ricarica l'elenco. Nessun file lascia il computer:
     vanno su Supabase solo titolo, autore e testo delle citazioni.
   - Scaricare o copiare un'immagine segna la citazione come «creata»; le già create restano
     nell'archivio e si vedono con «Mostra anche citazioni già create».
   - Copertine: arrivano da Notion (tabella `audiolibri_copertine` e spazio file `copertine-audiolibri`, le stesse di
     Postcard e Libreria), abbinate per titolo. Restano nel browser; una copertina caricata a mano non viene sostituita.
   - «Sostituisci l'archivio con questo file» (dicembre 2026): scarica una copia di sicurezza, svuota l'archivio e lo
     riscrive dal file; le citazioni create prendono i numeri 1, 2, 3… nell'ordine del file.
   - Kobo dopo la sostituzione: alla prima importazione riconosce sul Kobo le citazioni già in archivio e fissa una data
     (l'ultima evidenziazione riconosciuta); da lì in poi entrano solo le evidenziazioni successive. Così le citazioni vecchie
     scartate o modificate a mano non rientrano come doppioni. La data sta nella tabella `citazioni_stato`.
   - «Elimina citazione» (dicembre 2026): le citazioni venute dal Kobo o da file non si cancellano ma restano nell'archivio
     con origine «scartata», nascoste dall'elenco: così l'import dal Kobo le riconosce e non le fa rientrare.
     Quelle scritte a mano si cancellano davvero. Nessuna modifica alla tabella: basta il campo `origine` già esistente.
   - Le evidenziazioni del Kobo di 1 o 2 parole (di solito parole da cercare sul dizionario) vengono ignorate.
   Senza login o senza cloud il caricamento manuale del CSV funziona come prima. */
"use strict";
(function () {
  const TABLE = "citazioni";
  const SQLJS = "https://cdn.jsdelivr.net/npm/sql.js@1.13.0/dist/";
  const RELOGIN_KEY = "citazioni.relogin";
  /* Numero nel nome dei file e sulla carta = ordine di creazione: ultimo numero usato + 1.
     Dal ripristino del 18/12/2026 dall'Excel le citazioni create sono numerate 1, 2, 3… nell'ordine del file. */
  const FIRST_NEW_NUMBER = 1;
  const STATE = "citazioni_stato";
  const SPAZIO = "copertine-audiolibri";
  const $ = id => document.getElementById(id);
  let client = null, userId = null, retePersa = false;   // retePersa: accesso non verificabile per colpa della connessione

  /* ---------- utilità ---------- */
  const slugT = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  const normQ = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "");
  const keyOf = (t, q) => slugT(t) + "|" + normQ(q);
  const SCARTATA = "scartata";
  /* Evidenziazione troppo breve per essere una citazione (1 o 2 parole, di solito da cercare sul dizionario) */
  const MIN_PAROLE = 3;
  const tooShort = q => String(q || "").trim().split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w)).length < MIN_PAROLE;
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
    retePersa = false;
    const { data, error } = await c.auth.getSession();
    if (!data || !data.session) {
      if (!navigator.onLine || (error && Toolbox.hasLocalSession())) retePersa = true;   // connessione instabile: non si esce
      else if (!justRelogged()) { await relogin(); }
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
    rows.filter(r => r.origine !== SCARTATA).forEach(r => {
      const k = slugT(r.titolo), d = r.evidenziata_il || r.aggiunta_il || "";
      const b = books.get(k) || { last: "", rows: [] };
      if (d > b.last) b.last = d;
      b.rows.push(r); books.set(k, b);
    });
    const ordered = Array.from(books.values()).sort((a, b) => (a.last < b.last ? 1 : a.last > b.last ? -1 : 0));
    const out = [];
    ordered.forEach(b => {
      b.rows.sort((x, y) => (x.ordine - y.ordine) || (x.numero - y.numero));
      b.rows.forEach(r => out.push({ id: r.id, o: r.origine, n: r.num_file != null ? r.num_file : r.numero, nf: r.num_file, k: r.chiave, t: r.titolo, a: r.autore, q: r.testo, c: !!r.creata }));
    });
    return out;
  }

  async function load(note) {
    try {
      if (!(await connect())) {
        say("cloudMsg", retePersa ? "La connessione non risponde: riprova tra poco con «Ricarica archivio». Intanto puoi caricare un CSV."
          : "Archivio online non disponibile: accedi dalla home. Intanto puoi caricare un CSV.");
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
      Covers.start(items.map(i => i.t));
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

  /* Il database del Kobo è in modalità WAL: le modifiche recenti (evidenziazioni nuove comprese) possono stare ancora
     in KoboReader.sqlite-wal, che qui non viene letto. Se quel file c'è e non è vuoto, l'import avvisa prima di partire. */
  async function walSize(folder) {
    try { const w = await (await folder.getFileHandle("KoboReader.sqlite-wal")).getFile(); return w.size; } catch (e) { return 0; }
  }
  async function fileFromDir(dir) {
    // va bene sia il Kobo stesso sia la cartella .kobo
    for (const get of [async () => dir, async () => dir.getDirectoryHandle(".kobo")]) {
      try {
        const folder = await get();
        const f = await (await folder.getFileHandle("KoboReader.sqlite")).getFile();
        f.koboWal = await walSize(folder);
        return f;
      } catch (e) {}
    }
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

  /* ---------- data di partenza del Kobo (tabella citazioni_stato) ---------- */
  async function getState() {
    const { data, error } = await client.from(STATE).select("kobo_dal, ripristino_il").eq("user_id", userId).maybeSingle();
    if (error) throw error;
    return data || { kobo_dal: null, ripristino_il: null };
  }
  async function setState(patch) {
    const { error } = await client.from(STATE).upsert(Object.assign({ user_id: userId }, patch), { onConflict: "user_id" });
    if (error) throw error;
  }
  const missingState = e => !!e && (e.code === "42P01" || e.code === "PGRST205" || /citazioni_stato/i.test(e.message || ""));

  /* Una evidenziazione del Kobo è «già in archivio» se il testo coincide, è contenuto in una citazione dell'archivio
     (o la contiene), oppure ne condivide l'inizio: le citazioni dell'Excel a volte sono accorciate o ritoccate. */
  function makeMatcher(existing) {
    const olds = existing.map(r => normQ(r.testo || r.q)).filter(Boolean);
    return n => {
      if (!n) return true;
      return olds.some(o => o === n || o.includes(n) || n.includes(o) ||
        (Math.min(o.length, n.length) >= 40 && (n.includes(o.slice(0, 40)) || o.includes(n.slice(0, 40)) ||
          n.includes(o.slice(-40)) || o.includes(n.slice(-40)))));
    };
  }
  const fmtDay = iso => { try { return new Date(iso).toLocaleString("it-IT", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }); } catch (e) { return iso; } };

  async function importKobo() {
    const btn = $("koboBtn");
    try {
      const file = await getKoboFile();
      if (!file) { say("koboMsg", ""); return; }
      if (file.koboWal > 0 && !confirm("Il Kobo non ha ancora salvato le ultime evidenziazioni nel suo database: le citazioni più recenti potrebbero non essere lette.\n\nConsiglio: scollega il Kobo, ricollegalo e premi di nuovo «Importa dal Kobo».\n\nVuoi importare comunque adesso?")) {
        say("koboMsg", "Import annullato: il Kobo non aveva ancora salvato le ultime evidenziazioni. Scollegalo, ricollegalo e premi di nuovo «Importa dal Kobo».");
        return;
      }
      btn.disabled = true;
      say("koboMsg", "Leggo le evidenziazioni del Kobo…");
      const all = await readKobo(file);
      if (!all.length) { say("koboMsg", "Nel Kobo non ci sono evidenziazioni."); return; }
      const list = all.filter(it => !tooShort(it.q)), brevi = all.length - list.length;
      const notaBrevi = brevi ? " " + (brevi === 1 ? "1 evidenziazione di 1 o 2 parole ignorata" : brevi + " evidenziazioni di 1 o 2 parole ignorate") + "." : "";
      if (!list.length) { say("koboMsg", "Nel Kobo non ci sono citazioni:" + notaBrevi); return; }
      const online = await connect() && API.available !== false;
      if (!online) {
        // senza archivio: si caricano in locale, come un CSV
        const { out } = dedupe(list, []);
        API.active = false;
        setItems(out.map((it, i) => ({ n: i + 1, t: it.t, a: it.a, q: it.q, c: false })));
        say("koboMsg", out.length + " citazioni lette dal Kobo (non salvate: archivio online non disponibile)." + notaBrevi);
        return;
      }
      let state;
      try { state = await getState(); }
      catch (e) {
        if (missingState(e)) { say("koboMsg", "Prima di importare va rilanciato una volta supabase/citazioni.sql nel SQL Editor di Supabase (aggiunge la tabella citazioni_stato)."); return; }
        throw e;
      }
      const existing = await fetchAll();
      const known = makeMatcher(existing);
      let note = "";
      /* prima importazione dopo la sostituzione dell'archivio: la data di partenza è l'ultima evidenziazione già in archivio */
      if (!state.kobo_dal) {
        // le citazioni evidenziate nel Lettore ePub sono recenti: qui non contano, sposterebbero in avanti la data
        const knownOld = makeMatcher(existing.filter(r => r.origine !== "epub"));
        const matched = list.filter(it => it.data && knownOld(normQ(it.q)));
        const last = matched.reduce((m, it) => (it.data > m ? it.data : m), "");
        const dal = last || state.ripristino_il || new Date().toISOString();
        await setState({ kobo_dal: dal });
        state.kobo_dal = dal;
        note = "Prima importazione: " + matched.length + " evidenziazioni del Kobo riconosciute nell'archivio. Da ora entrano solo quelle fatte dopo il " + fmtDay(dal) + ". ";
      }
      const dalMs = Date.parse(state.kobo_dal);
      const fresh = list.filter(it => it.data && Date.parse(it.data) > dalMs && !known(normQ(it.q)));
      const old = list.length - fresh.length;
      const { out, skipped } = dedupe(fresh, existing.map(r => ({ t: r.titolo, q: r.testo })));
      const rows = out.map(it => ({ chiave: keyOf(it.t, it.q), titolo: it.t, autore: it.a, testo: it.q, origine: "kobo", ordine: it.ordine, evidenziata_il: it.data }));
      const added = rows.length ? await insertRows(rows) : 0;
      const books = new Set(out.map(it => slugT(it.t))).size;
      note += added ? "Kobo: " + added + " citazioni nuove" + (books ? " da " + books + (books === 1 ? " libro" : " libri") : "") + "." : "Kobo: nessuna citazione nuova.";
      const ign = old + skipped;
      say("koboMsg", note + (ign ? " " + (ign === 1 ? "1 evidenziazione ignorata" : ign + " evidenziazioni ignorate") + " (già in archivio, scartate, precedenti o doppioni)." : "") + notaBrevi);
      await load();
    } catch (e) {
      say("koboMsg", "Import non riuscito: " + errText(e) + ".");
    } finally { if (btn) btn.disabled = false; }
  }

  /* ---------- sostituzione dell'archivio con il file caricato ---------- */
  async function replaceArchive() {
    const btn = $("cloudReplace");
    try {
      if (!(await connect())) { say("cloudMsg", "Accedi dalla home per modificare l'archivio."); return; }
      const its = getItems().filter(it => it.q);
      if (!its.length) { say("cloudMsg", "Il file caricato non contiene citazioni."); return; }
      const nDone = its.filter(it => it.c).length;
      if (!confirm("Sostituire TUTTO l'archivio online con il file caricato?\n\n" + its.length + " citazioni (" + nDone + " già create, numerate da 1 a " + nDone + " nell'ordine del file).\n\nPrima scarico una copia di sicurezza dell'archivio attuale. Le citazioni che non sono nel file spariscono dall'archivio.")) return;
      btn.disabled = true;
      // 1. copia di sicurezza (stesso formato del backup globale)
      say("cloudMsg", "Copia di sicurezza dell'archivio attuale…");
      const old = await fetchAll();
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
      const backup = new Blob([JSON.stringify({ app: "citazioni", format: 1, exported_at: new Date().toISOString(), data: old.map(r => { const o = Object.assign({}, r); delete o.user_id; return o; }) }, null, 1)], { type: "application/json" });
      const a = document.createElement("a"); a.href = URL.createObjectURL(backup); a.download = "citazioni-archivio-prima-del-ripristino-" + stamp + ".json";
      document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      // 2. la tabella di stato deve esistere prima di cancellare qualcosa
      try { await getState(); }
      catch (e) { if (missingState(e)) { say("cloudMsg", "Prima va rilanciato una volta supabase/citazioni.sql nel SQL Editor di Supabase (aggiunge la tabella citazioni_stato). L'archivio non è stato toccato."); return; } throw e; }
      // 3. righe nuove: create numerate 1..N nell'ordine del file; l'ordine del file decide anche l'elenco
      const base = Date.now() - its.length * 1000, now = new Date().toISOString(), seen = new Map();
      let num = 0;
      const rows = its.map((it, i) => {
        let k = keyOf(it.t, it.q); const dup = seen.get(k) || 0; seen.set(k, dup + 1); if (dup) k += "#" + (dup + 1);
        return { user_id: userId, chiave: k, titolo: it.t, autore: it.a, testo: it.q, origine: "csv", ordine: i,
          creata: !!it.c, creata_il: it.c ? now : null, num_file: it.c ? ++num : null, aggiunta_il: new Date(base + i * 1000).toISOString() };
      });
      say("cloudMsg", "Svuoto l'archivio…");
      { const { error } = await client.from(TABLE).delete().eq("user_id", userId); if (error) throw error; }
      say("cloudMsg", "Scrivo " + rows.length + " citazioni…");
      for (let i = 0; i < rows.length; i += 500) {
        const { error } = await client.from(TABLE).insert(rows.slice(i, i + 500));
        if (error) throw new Error(error.message + " — l'archivio potrebbe essere incompleto: ricarica il file e ripeti, oppure ripristina la copia di sicurezza appena scaricata dal backup della home");
      }
      await setState({ kobo_dal: null, ripristino_il: now });
      btn.classList.add("hidden"); $("cloudSave").classList.add("hidden");
      await load("Archivio sostituito: " + rows.length + " citazioni, " + num + " create (numeri 1–" + num + "). Copia di sicurezza scaricata.");
      say("koboMsg", "Alla prossima importazione dal Kobo entreranno solo le evidenziazioni successive all'ultima citazione del file.");
    } catch (e) {
      say("cloudMsg", "Sostituzione non riuscita: " + errText(e) + ".");
    } finally { if (btn) btn.disabled = false; }
  }

  /* ---------- copertine da Notion ---------- */
  const Covers = (function () {
    let wanted = null, ready = Promise.resolve();   // chiave libro -> nome file
    const cmsg = t => { const b = $("coverMsg"); if (b) b.textContent = t; };
    async function fetchCopertine() {
      const out = [], size = 1000;
      for (let from = 0; ; from += size) {
        const { data, error } = await client.from("audiolibri_copertine").select("titolo,file").range(from, from + size - 1);
        if (error) throw error;
        out.push(...data);
        if (data.length < size) return out;
      }
    }
    /* abbina i titoli delle citazioni ai titoli di Notion: uguali, oppure uno è l'inizio dell'altro (es. sottotitolo) */
    const headOf = t => bookKey(String(t || "").split(/[:.]|\s[-–—]\s/)[0]);
    function match(keys, cop, titles) {
      const heads = new Map(titles.map(t => [bookKey(t), headOf(t)]));
      const byKey = new Map(cop.filter(c => c.file).map(c => [bookKey(c.titolo), c.file]));
      const out = new Map();
      keys.forEach(k => {
        if (byKey.has(k)) { out.set(k, byKey.get(k)); return; }
        let best = null;
        byKey.forEach((f, nk) => { if (nk.length >= 5 && k.length >= 5 && (k.startsWith(nk + "-") || nk.startsWith(k + "-")) && (!best || nk.length > best[0].length)) best = [nk, f]; });
        if (best) { out.set(k, best[1]); return; }
        // ultima prova: stessa parte prima di «:», «.» o « - » (es. «Rabbits. Gioca…» = «Rabbits: gioca…»), se è unica in Notion
        const h = heads.get(k);
        if (h && h.length >= 5) { const hit = cop.filter(c => c.file && headOf(c.titolo) === h); if (hit.length === 1) out.set(k, hit[0].file); }
      });
      return out;
    }
    const needs = k => wanted && wanted.has(k) && (!coverBlobs.has(k) || (k in autoCovers && autoCovers[k] !== wanted.get(k)));
    async function fetchOne(k) {
      const file = wanted.get(k);
      const { data, error } = await client.storage.from(SPAZIO).download("media/" + file + ".webp");
      if (error) throw error;
      await setCover(k, data, true, true);
      autoCovers[k] = file;
    }
    async function run(keys, sayFn) {
      keys = [...new Set(keys)].filter(needs);
      if (!keys.length) return 0;
      let done = 0, fail = 0, i = 0;
      const worker = async () => {
        while (i < keys.length) {
          const k = keys[i++];
          try { await fetchOne(k); done++; } catch (e) { fail++; }
          (sayFn || cmsg)("Copertine da Notion: " + (done + fail) + " di " + keys.length + "…");
        }
      };
      await Promise.all(Array.from({ length: Math.min(6, keys.length) }, worker));
      saveAuto();
      renderList(); drawPreview();
      return fail;
    }
    function start(titles) {
      ready = (async () => {
        await coversLoaded;
        const keys = [...new Set(titles.map(bookKey))];
        let cop;
        try { cop = await fetchCopertine(); }
        catch (e) { cmsg("Copertine di Notion non disponibili (" + errText(e) + "): puoi caricarle a mano."); return; }
        wanted = match(keys, cop, [...new Set(titles)]);
        const fail = await run(keys);
        const have = keys.filter(k => coverBlobs.has(k)).length, miss = keys.length - have;
        cmsg(have + " libri su " + keys.length + " con copertina" + (fail ? " (" + fail + " non scaricate: riprova più tardi)" : "")
          + (miss ? ". " + (miss === 1 ? "1 libro non trovato" : miss + " libri non trovati") + " in Notion: la copertina si carica a mano" : "") + ".");
      })();
      return ready;
    }
    /* prima di creare un foglio: aspetta lo scaricamento in corso e prende quelle che mancano ancora */
    async function ensure(titles, sayFn) {
      try { await ready; } catch (e) {}
      if (wanted) await run(titles.filter(Boolean).map(bookKey), sayFn);
    }
    return { start, ensure };
  })();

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
  /* Assegna i numeri senza doppioni anche con due dispositivi o schede aperti insieme: legge l'ultimo numero
     dall'archivio, scrive solo dove il numero manca ancora, poi rilegge. Se un'altra citazione ha preso lo stesso
     numero nello stesso momento lo lascia e riprova: chi scrive per ultimo vede sempre l'altro. */
  async function reserveNumbers(todo) {
    const ask = async q => { const { data, error } = await q; if (error) throw error; return data || []; };
    const blocks = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, (i + 1) * n));
    const table = () => client.from(TABLE);
    let base = FIRST_NEW_NUMBER;
    for (let giro = 0; todo.length; giro++) {
      if (giro === 10) throw new Error("un altro dispositivo sta creando carte");
      if (giro) await new Promise(r => setTimeout(r, 150 + Math.random() * 500));
      // già numerate da un altro dispositivo dopo l'apertura di questa pagina: si tiene quel numero
      const known = new Map();
      for (const b of blocks(todo, 100)) (await ask(table().select("id,num_file").in("id", b.map(it => it.id)))).forEach(r => known.set(r.id, r.num_file));
      todo.forEach(it => {
        if (!known.has(it.id)) throw new Error("la citazione non è più nell'archivio: ricarica la pagina");
        if (known.get(it.id) != null) it.nf = it.n = known.get(it.id);
      });
      todo = todo.filter(it => it.nf == null);
      if (!todo.length) return;
      // al primo giro si parte dal numero dopo l'ultimo; ai successivi si riempiono i numeri lasciati liberi, così non restano buchi
      const used = new Set((await ask(table().select("num_file").not("num_file", "is", null).order("num_file", { ascending: false }).limit(1000))).map(r => r.num_file));
      if (!giro) base = Math.max(FIRST_NEW_NUMBER, Math.max(0, ...used) + 1);
      let next = base;
      const free = () => { while (used.has(next)) next++; return next++; };
      const mine = new Map();
      for (const b of blocks(todo.map(it => [it, free()]), 10))
        await Promise.all(b.map(async ([it, n]) => { if ((await ask(table().update({ num_file: n }).eq("id", it.id).is("num_file", null).select("id"))).length) mine.set(it, n); }));
      for (const b of blocks([...mine], 100)) {
        const uses = new Map();
        (await ask(table().select("id,num_file").in("num_file", b.map(x => x[1])))).forEach(r => uses.set(r.num_file, (uses.get(r.num_file) || 0) + 1));
        for (const [it, n] of b) {
          if (uses.get(n) > 1) await ask(table().update({ num_file: null }).eq("id", it.id).eq("num_file", n).select("id"));
          else it.nf = it.n = n;
        }
      }
      todo = todo.filter(it => it.nf == null);
    }
  }
  const timers = new Map();
  const API = {
    active: false,        // true quando l'elenco viene dall'archivio online
    available: undefined,
    /* Numero provvisorio mostrato in anteprima: quello definitivo lo dà assignNumbers alla creazione */
    nextNumber() {
      return Math.max(FIRST_NEW_NUMBER, getItems().reduce((m, it) => (it.nf != null && it.nf > m ? it.nf : m), 0) + 1);
    },
    ensureCovers: (titles, sayFn) => Covers.ensure(titles, sayFn),
    /* Alla prima creazione la citazione prende il numero successivo all'ultimo usato NELL'ARCHIVIO e lo tiene per sempre.
       Va aspettata prima di disegnare la carta: se non riesce lancia un errore e la carta non si crea. */
    async assignNumbers(list) {
      if (!this.active) return;
      const todo = list.filter(it => it && it.id && it.nf == null);
      if (!todo.length) return;
      try { await reserveNumbers(todo); }
      catch (e) { throw new Error("numero non assegnato (" + errText(e) + "). Controlla la connessione e riprova"); }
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
      it.id = data.id; it.n = data.numero; it.o = "manuale";
    },
    /* Scritte a mano: cancellate. Dal Kobo o da file: restano come «scartate» (nascoste, senza numero e non create),
       così l'import dal Kobo non le fa rientrare. */
    remove(it) {
      if (!this.active || !it || !it.id) return;
      const q = it.o === "manuale"
        ? client.from(TABLE).delete().eq("id", it.id)
        : client.from(TABLE).update({ origine: SCARTATA, creata: false, creata_il: null, num_file: null }).eq("id", it.id);
      q.then(({ error }) => { if (error) report(error); });
    },
    csvLoaded() {
      this.active = false;
      ["cloudSave", "cloudReplace"].forEach(id => { const b = $(id); if (b && this.available) b.classList.remove("hidden"); });
    },
    reload: () => load()
  };
  window.CitCloud = API;

  document.addEventListener("click", e => {
    if (e.target.closest("#koboBtn")) importKobo();
    else if (e.target.closest("#cloudSave")) saveCsv();
    else if (e.target.closest("#cloudReplace")) replaceArchive();
    else if (e.target.closest("#cloudReload")) load();
  });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => load()); else load();
})();
