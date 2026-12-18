/* Postcard audiolibri — caricamento automatico dei dati dal cloud.
   All'apertura legge la tabella Supabase `audiolibri` (la stessa del Diario, copiata da Notion ogni notte
   alle 03:00), la passa alla STESSA importazione usata per il CSV manuale e porta in primo piano
   l'ultimo ascolto (N° più alto): resta solo da associare la copertina e scaricare.
   Se il cloud non risponde, il caricamento manuale del CSV funziona come prima.

   Copertine: per i libri con Stato «Ascoltato» la copertina arriva da Notion, tramite la tabella
   `audiolibri_copertine` e lo spazio file privato `copertine-audiolibri` (versione media/, 720 px, la stessa
   della Libreria; vedi supabase/libreria.sql). Restano salvate nel browser: si scaricano solo quelle nuove o
   cambiate in Notion. Una copertina caricata a mano non viene mai sostituita. */
"use strict";
(function () {
  const HEADERS = ["Titolo", "Anno Ascolto", "Autore", "Consigliato da", "Durata", "Fine Ascolto", "Fisico", "Genere",
    "Hype", "Inizio Ascolto", "Narratore", "N°", "OneDrive", "Serie", "Stato", "Volume", "Voto", "epub"];
  const FIELDS = ["titolo", "anno_ascolto", "autore", "consigliato_da", "durata", "fine_ascolto", "fisico", "genere",
    "hype", "inizio_ascolto", "narratore", "numero", "onedrive", "serie", "stato", "volume", "voto", "epub"];
  const RELOGIN_KEY = "postcard.relogin";
  const msg = () => document.getElementById("csvMsg");

  async function fetchAll(client) {
    const out = [], size = 1000;
    for (let from = 0; ; from += size) {
      const { data, error } = await client.from("audiolibri").select("*").order("pos", { ascending: true }).range(from, from + size - 1);
      if (error) throw error;
      out.push(...data);
      if (data.length < size) break;
    }
    return out;
  }

  function problem(text, withLogin) {
    const box = msg(); if (!box) return;
    box.textContent = text + " ";
    const retry = document.createElement("button");
    retry.className = "btn sm"; retry.type = "button"; retry.textContent = "Riprova"; retry.onclick = load;
    box.appendChild(retry);
    if (withLogin) {
      const b = document.createElement("button");
      b.className = "btn sm"; b.type = "button"; b.textContent = "Accedi di nuovo"; b.onclick = relogin;
      box.appendChild(document.createTextNode(" ")); box.appendChild(b);
    }
  }

  async function relogin() {
    try { await Toolbox.signOut(); } catch (e) {}
    try { sessionStorage.setItem(RELOGIN_KEY, String(Date.now())); } catch (e) {}
    location.replace(Toolbox.homeUrl() + "?next=" + encodeURIComponent("apps/postcard-audiolibri/"));
  }
  function justRelogged() {
    try { return Date.now() - Number(sessionStorage.getItem(RELOGIN_KEY) || 0) < 60000; } catch (e) { return false; }
  }
  const isAuthError = e => !!e && (e.status === 401 || e.status === 403 || /jwt|token|not authenticated|permission denied/i.test(e.message || ""));

  function fmtWhen(d) {
    try { return d.toLocaleString("it-IT", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }); }
    catch (e) { return d.toISOString(); }
  }

  async function load() {
    if (!window.Toolbox || location.protocol === "file:") return;
    const box = msg(); if (box) box.textContent = "Caricamento dei dati da Notion…";
    try {
      const client = await Toolbox.getClient();
      if (!client) { problem("Collegamento al cloud non configurato: apri la home e accedi. Intanto puoi usare il CSV.", true); return; }

      const { data: sd, error: se } = await client.auth.getSession();
      if (!sd || !sd.session) {
        if (se || !navigator.onLine) { problem("Sei offline o il servizio non risponde. Puoi riprovare o usare il CSV.", false); return; }
        if (!justRelogged()) { await relogin(); return; }
        problem("Accesso non riuscito.", true); return;
      }

      let rows;
      try { rows = await fetchAll(client); }
      catch (e) {
        if (isAuthError(e) && !justRelogged()) { await relogin(); return; }
        throw e;
      }
      if (!rows.length) { problem("Nessun dato nel cloud: controlla la sincronizzazione notturna oppure usa il CSV.", false); return; }

      const when = new Date(rows.reduce((m, r) => (r.synced_at > m ? r.synced_at : m), ""));
      const table = [HEADERS].concat(rows.map(r => FIELDS.map(f => (r[f] == null ? "" : String(r[f])))));
      loadRows(table, "Notion (aggiornati " + (isNaN(when) ? "oggi" : fmtWhen(when)) + ")");
      try { sessionStorage.removeItem(RELOGIN_KEY); } catch (e) {}
      if (typeof showLatest === "function") showLatest();
      NotionCovers.start(client, rows);
    } catch (e) {
      const detail = e && (e.message || e.details) ? String(e.message || e.details) : "errore sconosciuto";
      problem("Dati da Notion non disponibili (" + detail + "). Puoi riprovare o usare il CSV.", isAuthError(e));
    }
  }
  /* ---------- copertine da Notion ---------- */
  const SPAZIO = "copertine-audiolibri";
  const NotionCovers = window.NotionCovers = (function () {
    let client = null, wanted = new Map(), ready = Promise.resolve();   // chiave libro -> nome file
    const cmsg = t => { const b = document.getElementById("coverMsg"); if (b) b.textContent = t; };

    async function fetchCopertine(cl) {
      const out = [], size = 1000;
      for (let from = 0; ; from += size) {
        const { data, error } = await cl.from("audiolibri_copertine").select("pos,titolo,file").order("pos", { ascending: true }).range(from, from + size - 1);
        if (error) throw error;
        out.push(...data);
        if (data.length < size) return out;
      }
    }
    // serve scaricarla se manca, oppure se era di Notion e in Notion è cambiata
    const needs = key => wanted.has(key) && (!coverBlobs.has(key) || (key in autoCovers && autoCovers[key] !== wanted.get(key)));

    async function fetchOne(key) {
      const file = wanted.get(key);
      const { data, error } = await client.storage.from(SPAZIO).download("media/" + file + ".webp");
      if (error) throw error;
      await setCover(key, data, true, true);
      autoCovers[key] = file;
    }
    async function run(keys, say) {
      keys = [...new Set(keys)].filter(needs);
      if (!keys.length || !client) return 0;
      let done = 0, fail = 0, i = 0;
      const worker = async () => {
        while (i < keys.length) {
          const k = keys[i++];
          try { await fetchOne(k); done++; } catch (e) { fail++; }
          if (say) say("Copertine da Notion: " + (done + fail) + " di " + keys.length + "…");
          else cmsg("Copertine da Notion: " + (done + fail) + " di " + keys.length + "…");
        }
      };
      await Promise.all(Array.from({ length: Math.min(6, keys.length) }, worker));
      saveAuto();
      if (typeof renderList === "function") { renderList(); drawPreview(); }
      return fail;
    }

    async function start(cl, rows) {
      client = cl;
      let cop;
      try { cop = await fetchCopertine(cl); }
      catch (e) { cmsg("Copertine di Notion non disponibili (" + (e.message || "errore") + "): puoi caricarle a mano."); return; }
      const perPos = new Map(cop.map(c => [c.pos, c])), perTitolo = new Map(cop.map(c => [c.titolo, c]));
      wanted = new Map();
      rows.forEach(r => {
        if (String(r.stato || "").trim().toLowerCase() !== "ascoltato") return;
        const p = perPos.get(r.pos), c = (p && p.titolo === r.titolo ? p : perTitolo.get(r.titolo));
        if (c && c.file) wanted.set(bookKey(r.titolo), c.file);
      });
      await coversLoaded;
      // prima l'ultimo ascolto (in primo piano), poi gli altri dal più recente
      const order = rows.filter(r => wanted.has(bookKey(r.titolo)))
        .sort((a, b) => (parseInt(b.numero, 10) || 0) - (parseInt(a.numero, 10) || 0)).map(r => bookKey(r.titolo));
      ready = run(order).then(fail => {
        const n = [...wanted.keys()].filter(k => coverBlobs.has(k)).length;
        cmsg(n + " copertine pronte per i libri ascoltati" + (fail ? " (" + fail + " non scaricate: riprova più tardi o caricale a mano)" : "") + ".");
      });
      return ready;
    }
    /* prima di creare un foglio: aspetta lo scaricamento in corso e prende le copertine che mancano ancora */
    async function ensure(idx, say) {
      try { await ready; } catch (e) {}
      await run(idx.map(i => items[i] && bookKey(items[i].t)).filter(Boolean), say);
    }
    return { start, ensure };
  })();

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", load); else load();
})();
