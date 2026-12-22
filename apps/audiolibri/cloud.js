/* Diario degli Audiolibri — caricamento automatico dei dati dal cloud.
   Mostra subito l'ultima copia salvata nel browser; poi guarda se la tabella `audiolibri` (copia di Notion)
   è cambiata e solo in quel caso la scarica, ricostruisce il CSV e lo passa alla STESSA funzione di
   importazione usata per il file manuale, senza perdere i filtri.
   «Sincronizza ora» chiede a Supabase di avviare la copia da Notion (supabase/audiolibri-sync.sql).
   Se il cloud non è raggiungibile restano i dati ricordati nel browser e il caricamento manuale del CSV. */
"use strict";
(function () {
  const HEADERS = ["Titolo", "Anno Ascolto", "Autore", "Consigliato da", "Durata", "Fine Ascolto", "Fisico", "Genere",
    "Hype", "Inizio Ascolto", "Narratore", "N°", "OneDrive", "Serie", "Stato", "Volume", "Voto", "epub"];
  const FIELDS = ["titolo", "anno_ascolto", "autore", "consigliato_da", "durata", "fine_ascolto", "fisico", "genere",
    "hype", "inizio_ascolto", "narratore", "numero", "onedrive", "serie", "stato", "volume", "voto", "epub"];

  const cell = v => { v = v == null ? "" : String(v); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };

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

  /* Avviso VISIBILE (non un toast che sparisce in 2 secondi) quando il caricamento dal cloud non riesce. */
  function problem(title, detail, withLogin) {
    console.warn("[cloud] " + title, detail || "");
    const html = '<div class="notice warn" role="alert" data-cloud-problem>' + IC.warn +
      '<span class="grow"><strong>' + title + "</strong> " + (detail || "") + "</span>" +
      '<button class="btn sm" type="button" data-cloud-retry>Riprova</button>' +
      (withLogin ? '<button class="btn sm" type="button" data-cloud-login>Accedi di nuovo</button>' : "") + "</div>";
    if (!S.data) mostraCaricamentoManuale();
    const host = document.querySelector(S.data ? "#import-notices" : "#empty-msg");
    host.querySelectorAll("[data-cloud-problem]").forEach(n => n.remove());
    host.insertAdjacentHTML("afterbegin", html);
    const retry = host.querySelector("[data-cloud-retry]"), login = host.querySelector("[data-cloud-login]");
    if (retry) retry.onclick = () => load();
    if (login) login.onclick = relogin;
  }
  function mostraCaricamentoManuale() {
    document.getElementById("cloud-loading").classList.add("hidden");
    document.getElementById("empty-state").classList.remove("hidden");
  }
  function clearProblem() { document.querySelectorAll("[data-cloud-problem]").forEach(n => n.remove()); }

  /* Sessione non più valida: la si elimina in questo browser e si va alla home per rifare il login,
     poi si torna qui. (Senza eliminarla la home rimanderebbe subito indietro: giro infinito.) */
  async function relogin() {
    try { await Toolbox.signOut(); } catch (e) {}
    try { sessionStorage.setItem("adb.relogin", String(Date.now())); } catch (e) {}
    location.replace(Toolbox.homeUrl() + "?next=" + encodeURIComponent("apps/audiolibri/"));
  }
  function justRelogged() {
    try { return Date.now() - Number(sessionStorage.getItem("adb.relogin") || 0) < 60000; } catch (e) { return false; }
  }
  const isAuthError = e => !!e && (e.status === 401 || e.status === 403 || /jwt|token|not authenticated|permission denied/i.test(e.message || ""));

  const ultimaSync = async client => {
    const { data, error } = await client.from("audiolibri").select("synced_at").order("pos", { ascending: true }).limit(1);
    if (error) throw error;
    return data.length ? data[0].synced_at : null;
  };

  /* Scarica solo se online c'è qualcosa di più recente di ciò che è già a schermo. */
  async function dati(client) {
    const quando = await ultimaSync(client);
    if (!quando) { problem("Nessun dato nel cloud.", "La tabella è vuota: controlla la sincronizzazione oppure usa il CSV.", false); return; }
    const when = new Date(quando), dalCloud = S.data && S.fileName === CLOUD_NAME;
    if (!dalCloud || +S.importedAt !== +when) {
      const rows = await fetchAll(client);
      const csv = [HEADERS.map(cell).join(",")]
        .concat(rows.map(r => FIELDS.map(f => cell(r[f])).join(","))).join("\n");
      if (dalCloud && csv === S.rawText) {   // stessi libri: cambia solo l'ora dell'aggiornamento
        S.importedAt = when; S.restored = false;
        if (S.prefs.saveData) persistDataset();
      } else if (!importText(csv, CLOUD_NAME, when, [{ level: "info", msg: "Dati caricati dal cloud (copia di Notion)." }], false, !!dalCloud)) {
        if (!S.data) mostraCaricamentoManuale();
        return;
      }
    }
    S.restored = false; renderImportStrip();
    try { sessionStorage.removeItem("adb.relogin"); } catch (e) {}
    copertine(client);
  }
  async function copertine(client) {
    try { if (await Copertine.aggiorna(client, S.prefs.saveData)) scheduleRefresh(); }
    catch (e) { console.warn("[copertine]", e); }   // senza copertine il Diario funziona lo stesso
  }

  async function load() {
    if (!window.Toolbox || location.protocol === "file:") { if (!S.data) mostraCaricamentoManuale(); return; }
    clearProblem();
    try {
      const client = await Toolbox.getClient();
      if (!client) { problem("Collegamento al cloud non configurato.", "Apri la home e accedi: serviranno URL e chiave pubblica di Supabase.", true); return; }

      const { data: sd, error: se } = await client.auth.getSession();
      if (!sd || !sd.session) {
        if (se || !navigator.onLine) { problem("Impossibile verificare l’accesso.", "Sei offline o il servizio non risponde. Controlla la connessione e riprova.", false); return; }
        if (!justRelogged()) { await relogin(); return; }   // sessione scaduta: login automatico dalla home
        problem("Accesso non riuscito.", "La sessione non risulta valida anche dopo il login.", true); return;
      }

      try { await dati(client); }
      catch (e) {
        if (isAuthError(e) && !justRelogged()) { await relogin(); return; }
        throw e;
      }
    } catch (e) {
      const msg = (e && (e.message || e.details)) ? String(e.message || e.details) : "errore sconosciuto";
      const esc2 = t => t.replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
      problem("Dati cloud non disponibili.", "Dettaglio: " + esc2(msg) + ". Puoi riprovare o usare il CSV.", isAuthError(e));
    }
  }

  /* ---------- «Sincronizza ora» ---------- */
  const ESITI = {
    manca_chiave: "Da attivare: manca la chiave di GitHub su Supabase.",
    chiave_scaduta: "La chiave di GitHub è scaduta: creane una nuova e salvala su Supabase.",
    permessi: "La chiave di GitHub non ha il permesso di avviare la sincronizzazione.",
    rete: "GitHub non risponde. Riprova tra poco.",
    errore: "GitHub ha rifiutato la richiesta. Riprova tra poco."
  };
  const attesa = ms => new Promise(r => setTimeout(r, ms));
  let attivo = false, stato = "";
  function pulsante() {
    return `<button class="btn sm primary" type="button" data-sync ${attivo ? "disabled" : ""}>${attivo ? "Sincronizzo…" : "Sincronizza ora"}</button><span class="sync-stato" role="status">${stato}</span>`;
  }
  function aggiornaPulsante(testo) {
    stato = testo;
    document.querySelectorAll("[data-sync]").forEach(b => { b.disabled = attivo; b.textContent = attivo ? "Sincronizzo…" : "Sincronizza ora"; });
    document.querySelectorAll(".sync-stato").forEach(n => { n.textContent = testo; });
  }
  async function sincronizza() {
    if (attivo) return;
    attivo = true; aggiornaPulsante("Copio i dati da Notion: di solito basta un minuto.");
    let fine = "";
    try {
      const client = await Toolbox.getClient();
      const prima = await ultimaSync(client);
      const { data: esito, error } = await client.rpc("audiolibri_sync_avvia");
      if (error && error.code === "PGRST202") fine = "Da attivare: va eseguito una volta il file audiolibri-sync.sql su Supabase.";
      else if (error) throw error;
      else if (ESITI[esito]) fine = ESITI[esito];
      else {
        fine = "Ci sta mettendo più del solito. Riapri il Diario tra qualche minuto.";
        for (const scadenza = Date.now() + 4 * 60000; Date.now() < scadenza;) {
          await attesa(4000);
          let ora; try { ora = await ultimaSync(client); } catch (e) { continue; }   // rete ballerina: si riprova
          if (ora && ora !== prima) {
            await dati(client);
            fine = "Fatto: dati aggiornati.";
            setTimeout(() => copertine(client), 15000);   // le copertine nuove arrivano qualche secondo dopo i dati
            break;
          }
        }
      }
    } catch (e) {
      console.warn("[sync]", e);
      fine = navigator.onLine ? "Non riuscito. Ricarica la pagina e riprova." : "Sei offline: riprova quando torna la rete.";
    }
    attivo = false; aggiornaPulsante(fine);
  }
  document.addEventListener("click", e => { if (e.target.closest("[data-sync]")) sincronizza(); });
  window.Sync = { pulsante };

  document.addEventListener("DOMContentLoaded", load);
})();
