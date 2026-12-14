/* Postcard audiolibri — caricamento automatico dei dati dal cloud.
   All'apertura legge la tabella Supabase `audiolibri` (la stessa del Diario, copiata da Notion ogni notte
   alle 03:00), la passa alla STESSA importazione usata per il CSV manuale e porta in primo piano
   l'ultimo ascolto (N° più alto): resta solo da associare la copertina e scaricare.
   Se il cloud non risponde, il caricamento manuale del CSV funziona come prima. */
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
    } catch (e) {
      const detail = e && (e.message || e.details) ? String(e.message || e.details) : "errore sconosciuto";
      problem("Dati da Notion non disponibili (" + detail + "). Puoi riprovare o usare il CSV.", isAuthError(e));
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", load); else load();
})();
