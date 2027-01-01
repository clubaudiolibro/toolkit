/* Libreria — dati e copertine.
   - I libri arrivano dalla tabella `audiolibri` (copia di Notion), le copertine da `audiolibri_copertine`
     e dallo spazio file privato `copertine-audiolibri` (vedi supabase/libreria.sql).
   - Tutto resta anche sul telefono (IndexedDB «libreria»): l'app si apre subito con l'ultima copia,
     anche senza rete, e intanto controlla se online c'è qualcosa di nuovo.
   - I preferiti (filtri e ordine con un nome) stanno in localStorage e, se esiste la tabella
     `libreria_preferiti` (supabase/libreria-preferiti.sql), anche su Supabase per gli altri dispositivi.
   - I grafici di lettura arrivano da ABK Player, tabella `andamento_letture` (supabase/andamento-letture.sql).
   Libri e copertine sono in sola lettura: qui si scrivono solo i preferiti e il libro abbinato a mano a un grafico. */
"use strict";
window.Dati = (function () {
  const SPAZIO = "copertine-audiolibri", FORMATO = 2;   // FORMATO: aumentarlo se cambia la forma dei libri salvati
  const senzaAccenti = s => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

  /* ---------- memoria del telefono ---------- */
  let dbP = null;
  function db() {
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
    const d = await db();
    if (!d) return undefined;
    return new Promise(ok => {
      try {
        const t = d.transaction(nome, modo), r = fn(t.objectStore(nome));
        t.oncomplete = () => ok(r && r.result);
        t.onerror = t.onabort = () => ok(undefined);   // memoria piena o negata: si continua senza copia locale
      } catch (e) { ok(undefined); }
    });
  }

  /* ---------- righe → libri ---------- */
  const lista = s => String(s || "").split(",").map(x => x.trim()).filter(Boolean);
  const uno = s => { s = String(s || "").trim(); return s === "/" ? "" : s; };     // in Notion "/" vuol dire «nessuno»
  const senzaBarra = s => lista(s).filter(x => x !== "/");
  const giorno = s => (String(s || "").match(/\d{4}-\d{2}-\d{2}/) || [""])[0];
  const numero = s => { const n = parseFloat(String(s || "").replace(",", ".")); return isFinite(n) ? n : null; };
  const sino = s => /^(yes|true|s[iì])$/i.test(String(s || "").trim()) ? "Sì" : "No";
  function minuti(s) { const m = String(s || "").match(/(\d+)\s*[:h.]\s*(\d+)?/); return m ? +m[1] * 60 + +(m[2] || 0) : null; }

  function libri(righe, copertine) {
    const perPos = new Map(copertine.map(c => [c.pos, c])), perTitolo = new Map(copertine.map(c => [c.titolo, c]));
    return righe.map(r => {
      const p = perPos.get(r.pos), c = (p && p.titolo === r.titolo ? p : perTitolo.get(r.titolo)) || {};
      const b = {
        id: c.pagina_id || "r" + r.pos, pos: r.pos, num: numero(r.numero), t: r.titolo || "Senza titolo",
        a: lista(r.autore), n: lista(r.narratore), d: minuti(r.durata), g: lista(r.genere), od: sino(r.onedrive), ep: sino(r.epub),
        s: uno(r.serie), vol: uno(r.volume), st: uno(r.stato), co: lista(r.consigliato_da), hy: sino(r.hype), v: numero(r.voto),
        y: uno(r.anno_ascolto), i: giorno(r.inizio_ascolto), f: giorno(r.fine_ascolto), fi: senzaBarra(r.fisico),
        file: c.file || "", c: /^#[0-9a-f]{6}$/i.test(c.colore || "") ? c.colore : ""
      };
      b.testo = senzaAccenti([b.t, ...b.a, ...b.n, b.s].join(" "));
      return b;
    });
  }

  /* ---------- copertine ---------- */
  const MINI = new Map(), MEDIA = new Map(), inCorso = new Map();
  const indirizzo = buf => URL.createObjectURL(new Blob([buf], { type: "image/webp" }));

  async function scarica(cartella, file) {
    const client = await Toolbox.getClient();
    if (!client) throw new Error("config");
    const { data, error } = await client.storage.from(SPAZIO).download(`${cartella}/${file}.webp`);
    if (error) throw error;
    return data.arrayBuffer();
  }
  function una(cartella, mappa, file) {
    if (mappa.has(file)) return Promise.resolve(mappa.get(file));
    const k = cartella + file;
    if (!inCorso.has(k)) inCorso.set(k, (async () => {
      let buf = await idb(cartella, "readonly", s => s.get(file));
      if (!buf) { buf = await scarica(cartella, file); idb(cartella, "readwrite", s => s.put(buf, file)); }
      const u = indirizzo(buf);
      mappa.set(file, u);
      if (mappa === MEDIA && MEDIA.size > 60) {   // le grandi: in memoria solo le ultime 60 (le altre restano su disco)
        const [vecchia, url] = MEDIA.entries().next().value;
        MEDIA.delete(vecchia); setTimeout(() => URL.revokeObjectURL(url), 4000);
      }
      return u;
    })().finally(() => inCorso.delete(k)));
    return inCorso.get(k);
  }

  let coda = [], attive = 0, arrivo = null, falliti = 0;
  function avanti() {
    while (attive < 8 && coda.length && falliti < 12) {
      const f = coda.shift();
      if (MINI.has(f)) continue;
      attive++;
      una("mini", MINI, f).then(() => { falliti = 0; arrivo && arrivo(f); }, () => { falliti++; }).finally(() => { attive--; avanti(); });
    }
  }
  /** Scarica le miniature che mancano, nell'ordine dato. */
  function precarica(files, quando) { arrivo = quando; falliti = 0; coda = [...new Set(files)].filter(f => f && !MINI.has(f)); avanti(); }
  /** Queste servono subito: passano davanti. */
  function prima(files) { files = files.filter(f => f && !MINI.has(f)); if (files.length) { coda = [...new Set([...files, ...coda])]; avanti(); } }

  async function pulisci(elenco) {   // toglie dal telefono le copertine non più usate
    const buoni = new Set(elenco.map(b => b.file));
    for (const n of ["mini", "media"]) {
      const chiavi = await idb(n, "readonly", s => s.getAllKeys());
      const via = (chiavi || []).filter(k => !buoni.has(k));
      if (via.length) await idb(n, "readwrite", s => { via.forEach(k => s.delete(k)); });
    }
  }

  /* ---------- apertura e aggiornamento ---------- */
  let salvato = null;
  async function locale() {
    const [a, chiavi, valori] = await Promise.all([
      idb("archivio", "readonly", s => s.get("ultimo")), idb("mini", "readonly", s => s.getAllKeys()), idb("mini", "readonly", s => s.getAll())]);
    (chiavi || []).forEach((k, i) => valori && valori[i] && MINI.set(k, indirizzo(valori[i])));
    if (a && a.formato === 1) { a.libri.forEach(b => { b.fi = senzaBarra(b.fi); }); a.formato = 2; }   // 2 = «Fisico» a selezione multipla: la copia già sul telefono resta valida anche senza rete
    if (!a || a.formato !== FORMATO || !a.libri.length) return null;
    salvato = a;
    return a;
  }

  async function tutte(client, tabella, colonne) {
    const out = [], passo = 1000;
    for (;;) {
      const { data, error } = await client.from(tabella).select(colonne).order("pos", { ascending: true }).range(out.length, out.length + passo - 1);
      if (error) throw error;
      out.push(...data);
      if (data.length < passo) return out;
    }
  }
  const negato = e => !!e && (e.status === 401 || e.status === 403 || /jwt|token|not authenticated|permission denied/i.test(e.message || ""));

  /** → { esito: "nuovi" | "uguali" | "rete" | "accesso" | "config" | "vuoto", archivio?, senzaCopertine? } */
  async function rete() {
    if (!window.Toolbox) return { esito: "config" };
    if (!navigator.onLine) return { esito: "rete" };
    try {
      const client = await Toolbox.getClient();
      if (!client) return { esito: "config" };
      const { data: sd, error: se } = await client.auth.getSession();
      if (!sd || !sd.session) return { esito: se || !navigator.onLine ? "rete" : "accesso" };

      // Due richieste minuscole: se le date non sono cambiate non si riscarica niente
      const ultima = (t, c) => client.from(t).select(c).order("pos", { ascending: true }).limit(1);
      const [r1, r2] = await Promise.all([ultima("audiolibri", "synced_at"), ultima("audiolibri_copertine", "aggiornato_il")]);
      if (r1.error) throw r1.error;
      if (r2.error && !/^(PGRST205|42P01)$/.test(r2.error.code || "")) throw r2.error;   // quei due codici = tabella non ancora creata
      if (!r1.data.length) return { esito: "vuoto" };
      const senzaCopertine = !!r2.error || !r2.data.length;   // tabella non ancora creata o mai riempita
      const quando = r1.data[0].synced_at, versione = quando + "|" + (senzaCopertine ? "" : r2.data[0].aggiornato_il);
      if (salvato && salvato.versione === versione) return { esito: "uguali", senzaCopertine };

      const [righe, cop] = await Promise.all([tutte(client, "audiolibri", "*"), senzaCopertine ? [] : tutte(client, "audiolibri_copertine", "pagina_id,pos,titolo,file,colore")]);
      if (!righe.length) return { esito: "vuoto" };
      salvato = { formato: FORMATO, versione, quando, libri: libri(righe, cop) };
      idb("archivio", "readwrite", s => s.put(salvato, "ultimo"));
      if (!senzaCopertine) pulisci(salvato.libri);
      return { esito: "nuovi", archivio: salvato, senzaCopertine };
    } catch (e) {
      console.warn("[libreria]", e);
      return { esito: negato(e) ? "accesso" : "rete" };
    }
  }

  /* ---------- preferiti ----------
     Ogni voce: { id, nome, filtri, ordine, m } con m = ora dell'ultima modifica; { id, m, via: true } = eliminata.
     Due dispositivi si uniscono voce per voce: vince la modifica più recente, quindi non si perde niente anche senza rete. */
  const preferiti = (function () {
    const CHIAVE = "libreria.preferiti", TABELLA = "libreria_preferiti";
    let voci = [], cloud = null, fila = Promise.resolve();   // cloud: null = non si sa, true = c'è, false = tabella non creata
    const buone = a => (Array.isArray(a) ? a : []).filter(p => p && p.id && p.m && (p.via || (p.nome && p.filtri && typeof p.filtri === "object")));
    try { voci = buone(JSON.parse(localStorage.getItem(CHIAVE))); } catch (e) {}
    const ricorda = () => { try { localStorage.setItem(CHIAVE, JSON.stringify(voci)); } catch (e) {} };
    function unisci(a, b) {
      const m = new Map();
      [...a, ...b].forEach(p => { const x = m.get(p.id); if (!x || p.m > x.m) m.set(p.id, p); });
      return [...m.values()].sort((x, y) => x.id < y.id ? -1 : 1);
    }
    const firma = a => a.map(p => p.id + ":" + p.m).sort().join();
    async function scambia() {
      if (!window.Toolbox || !navigator.onLine) return false;
      try {
        const client = await Toolbox.getClient(), { data: sd } = client ? await client.auth.getSession() : {};
        if (!sd || !sd.session) return false;
        const { data, error } = await client.from(TABELLA).select("elenco").maybeSingle();
        if (error) { if (/^(PGRST205|42P01)$/.test(error.code || "")) cloud = false; else throw error; return false; }
        cloud = true;
        const la = buone(data && data.elenco), prima = firma(voci);
        voci = unisci(voci, la); ricorda();
        const ora = firma(voci), elenco = voci;
        if (ora !== firma(la)) {
          const { error: e2 } = await client.from(TABELLA).upsert({ user_id: sd.session.user.id, elenco, aggiornato_il: new Date().toISOString() });
          if (e2) throw e2;
        }
        return ora !== prima;
      } catch (e) { console.warn("[libreria] preferiti", e); return false; }   // si riprova alla prossima apertura
    }
    /** Allinea con il cloud, una richiesta alla volta. → true se è arrivato qualcosa da un altro dispositivo */
    const allinea = () => fila = fila.then(scambia);
    const metti = p => { voci = unisci(voci.filter(x => x.id !== p.id), [p]); ricorda(); allinea(); };
    const adesso = id => Math.max(Date.now(), ((voci.find(x => x.id === id) || {}).m || 0) + 1);   // sempre dopo la modifica precedente
    return {
      allinea, soloQui: () => cloud === false,
      elenco: () => voci.filter(p => !p.via),
      salva({ id, nome, filtri, ordine }) { id ||= Date.now().toString(36) + Math.random().toString(36).slice(2, 6); metti({ id, nome, filtri, ordine, m: adesso(id) }); return id; },
      elimina(id) { metti({ id, m: adesso(id), via: true }); }
    };
  })();

  /* ---------- andamento delle letture (da ABK Player) ----------
     Come i libri: subito la copia sul telefono, poi una richiesta minuscola per sapere se c'è qualcosa di nuovo. */
  const letture = (function () {
    const TABELLA = "andamento_letture";
    let copia = null;   // { versione, righe }
    async function client() {
      if (!window.Toolbox || !navigator.onLine) return null;
      const c = await Toolbox.getClient(), { data } = c ? await c.auth.getSession() : {};
      return data && data.session ? c : null;
    }
    return {
      elenco: () => copia ? copia.righe : [],
      async locale() { copia = await idb("archivio", "readonly", s => s.get("letture")) || null; },
      /** → true se sono arrivati grafici nuovi */
      async aggiorna() {
        try {
          const c = await client();
          if (!c) return false;
          const { data: u, error, count } = await c.from(TABELLA).select("aggiornato_il", { count: "exact" }).order("aggiornato_il", { ascending: false }).limit(1);
          if (error) { if (/^(PGRST205|42P01)$/.test(error.code || "")) return false; throw error; }   // tabella non ancora creata
          const versione = count + "|" + (u.length ? u[0].aggiornato_il : "");
          if (copia && copia.versione === versione) return false;
          const righe = [];
          for (;;) {
            const { data, error: e } = await c.from(TABELLA).select("libro,titolo,durata_min,fine,a_ore,punti,pagina_id").order("libro").range(righe.length, righe.length + 999);
            if (e) throw e;
            righe.push(...data);
            if (data.length < 1000) break;
          }
          copia = { versione, righe };
          idb("archivio", "readwrite", s => s.put(copia, "letture"));
          return true;
        } catch (e) { console.warn("[libreria] letture", e); return false; }   // si riprova alla prossima apertura
      },
      /** Ricorda a quale libro (pagina Notion) appartiene un grafico. → true se salvato */
      async abbina(libro, pagina_id) {
        try {
          const c = await client();
          if (!c) return false;
          const { data, error } = await c.from(TABELLA).update({ pagina_id, aggiornato_il: new Date().toISOString() }).eq("libro", libro).select("libro");
          if (error) throw error;
          if (!data.length) return false;
          await this.aggiorna();
          return true;
        } catch (e) { console.warn("[libreria] abbina", e); return false; }
      }
    };
  })();

  /* ---------- «Sincronizza ora» (supabase/audiolibri-sync.sql) ---------- */
  const ESITI = {
    manca_chiave: "Da attivare: manca la chiave di GitHub su Supabase.",
    chiave_scaduta: "La chiave di GitHub è scaduta: creane una nuova e salvala su Supabase.",
    permessi: "La chiave di GitHub non ha il permesso di avviare la sincronizzazione.",
    rete: "GitHub non risponde. Riprova tra poco.",
    errore: "GitHub ha rifiutato la richiesta. Riprova tra poco."
  };
  const attesa = ms => new Promise(r => setTimeout(r, ms));
  /** Avvia la copia da Notion e aspetta i dati nuovi, consegnati a `arrivati`. → frase da mostrare */
  async function sincronizza(arrivati) {
    const guarda = async () => { const r = await rete(); if (r.esito === "nuovi") arrivati(r.archivio); return r; };
    try {
      const r = await guarda();   // prima ci si allinea: poi una data diversa vuol dire copia finita
      if (r.esito === "accesso") return "L’accesso è scaduto: torna alla Toolbox e accedi di nuovo.";
      if (r.esito !== "nuovi" && r.esito !== "uguali") return navigator.onLine ? "Il cloud non risponde. Riprova tra poco." : "Sei offline: riprova quando torna la rete.";
      const prima = salvato.quando, client = await Toolbox.getClient();
      const { data: esito, error } = await client.rpc("audiolibri_sync_avvia");
      if (error && error.code === "PGRST202") return "Da attivare: va eseguito una volta il file audiolibri-sync.sql su Supabase.";
      if (error) throw error;
      if (ESITI[esito]) return ESITI[esito];
      for (const scadenza = Date.now() + 4 * 60000; Date.now() < scadenza;) {
        await attesa(4000);
        await guarda();
        if (salvato.quando !== prima) { setTimeout(guarda, 15000); return "Fatto: dati aggiornati."; }   // le copertine nuove arrivano poco dopo i dati
      }
      return "Ci sta mettendo più del solito. Riapri la Libreria tra qualche minuto.";
    } catch (e) {
      console.warn("[sync]", e);
      return navigator.onLine ? "Non riuscito. Riprova tra poco." : "Sei offline: riprova quando torna la rete.";
    }
  }

  /* ---------- CSV ----------
     Le stesse 18 colonne e gli stessi valori di Notion: si leggono dal cloud, non dalla copia semplificata del telefono. */
  const COLONNE = [["Titolo", "titolo"], ["Anno Ascolto", "anno_ascolto"], ["Autore", "autore"], ["Consigliato da", "consigliato_da"], ["Durata", "durata"], ["Fine Ascolto", "fine_ascolto"],
    ["Fisico", "fisico"], ["Genere", "genere"], ["Hype", "hype"], ["Inizio Ascolto", "inizio_ascolto"], ["Narratore", "narratore"], ["N°", "numero"], ["OneDrive", "onedrive"],
    ["Serie", "serie"], ["Stato", "stato"], ["Volume", "volume"], ["Voto", "voto"], ["epub", "epub"]];
  /** Scarica un CSV con i libri dati, nello stesso ordine. → frase da mostrare */
  async function esporta(elenco) {
    if (!navigator.onLine) return "Per esportare serve la connessione.";
    try {
      const righe = new Map((await tutte(await Toolbox.getClient(), "audiolibri", "*")).map(r => [r.pos, r]));
      const scelte = elenco.map(b => righe.get(b.pos));
      if (scelte.some((r, i) => !r || (r.titolo || "Senza titolo") !== elenco[i].t)) return "L’archivio è appena cambiato: riapri la Libreria e riprova.";
      const cella = v => { v = v == null ? "" : String(v); return /[",\n\r;]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
      const testo = "\uFEFF" + [COLONNE.map(c => cella(c[0])), ...scelte.map(r => COLONNE.map(c => cella(r[c[1]])))].map(r => r.join(",")).join("\r\n");
      const d = new Date(), a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([testo], { type: "text/csv;charset=utf-8" }));
      a.download = `audiolibri-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}.csv`;
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
      return elenco.length === 1 ? "Esportato 1 titolo." : `Esportati ${elenco.length} titoli.`;
    } catch (e) { console.warn("[csv]", e); return "Esportazione non riuscita. Riprova tra poco."; }
  }

  /** Sessione scaduta: login nella home e ritorno qui. */
  async function riaccedi() {
    try { await Toolbox.signOut(); } catch (e) {}
    location.replace(Toolbox.homeUrl() + "?next=" + encodeURIComponent("apps/libreria/"));
  }

  return { preferiti, letture, locale, rete, riaccedi, sincronizza, esporta, precarica, prima, senzaAccenti, mini: f => MINI.get(f), media: f => una("media", MEDIA, f) };
})();
