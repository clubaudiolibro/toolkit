/* Libreria — interfaccia.
   Cinque viste (Sfoglia, Griglia, Elenco, Scaffali e Journal, i grafici di journal.js) sullo stesso elenco L, ottenuto da D (tutti i libri)
   con i filtri F e l'ordine ORD. I filtri sono SOLO i campi del database Notion: vedi CAMPI.
   PREF = i preferiti: filtri e ordine salvati con un nome, richiamabili dalla riga in alto.
   Regola per la fluidità: nel carosello esistono solo le poche copertine vicine a quella centrale; mentre si
   scorre cambiano solo titolo e autore, la scheda e lo sfondo si aggiornano quando ci si ferma. */
"use strict";
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
  const ICONE = {
    cerca: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>', filtri: '<path d="M4 7h16M7 12h10M10 17h4"/>',
    sx: '<path d="m15 18-6-6 6-6"/>', dx: '<path d="m9 18 6-6-6-6"/>', ok: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', su: '<path d="M12 19V5M6 11l6-6 6 6"/>', giu: '<path d="M12 5v14M6 13l6 6 6-6"/>',
    segna: '<path d="M7 4h10a1 1 0 0 1 1 1v15l-6-4.5L6 20V5a1 1 0 0 1 1-1z"/>', matita: '<path d="M4 20l1-4.5L16 4.5a2.1 2.1 0 0 1 3 0l.5.5a2.1 2.1 0 0 1 0 3L8.5 19z"/>',
    dado: '<rect x="4" y="4" width="16" height="16" rx="4"/><path stroke-width="3" d="M8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01"/>',
    sfoglia: '<rect x="7" y="5" width="10" height="14" rx="2"/><path d="M3.5 8v8M20.5 8v8"/>',
    griglia: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>',
    elenco: '<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>', journal: '<path d="M4 20h16M6.5 16v-5M12 16V5M17.5 16V8.5"/>', scaffali: '<path d="M3 20h18M6 20V6h4v14M10 20V9h4v11M15 9.5l3.5-1 3 11"/>'
  };
  const ic = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONE[n]}</svg>`;
  const ricorda = { leggi: (k, d) => { try { return localStorage.getItem("libreria." + k) ?? d; } catch (e) { return d; } }, scrivi: (k, v) => { try { localStorage.setItem("libreria." + k, v); } catch (e) {} } };
  const calma = matchMedia("(prefers-reduced-motion:reduce)").matches;
  const dolce = calma ? "auto" : "smooth";
  const it = new Intl.Collator("it", { numeric: true });
  const virgola = v => String(v).replace(".", ",");
  const stelle = v => `<span class="stelle" role="img" aria-label="Voto ${virgola(v)} su 5"><i style="width:${Math.max(0, Math.min(100, v * 20))}%"></i></span>`;
  const oreMin = m => m < 60 ? `${m} min` : `${m / 60 | 0} h ${String(m % 60).padStart(2, "0")}`;
  const data = s => new Date(s + "T12:00");
  const dataTesto = (s, o = { day: "numeric", month: "short", year: "numeric" }) => data(s).toLocaleDateString("it-IT", o);

  /* ================= campi di Notion (Stato per primo, poi l'ordine della pagina Notion) =================
     tipo: "lista" = scelta di uno o più valori · "testo" = contiene · "numero" | "ore" | "data" = da … a */
  const CAMPI = [
    { k: "st", t: "Stato", tipo: "lista" }, { k: "num", t: "N°", tipo: "numero" }, { k: "t", t: "Titolo", tipo: "testo" }, { k: "a", t: "Autore", tipo: "lista" },
    { k: "d", t: "Durata", tipo: "ore" }, { k: "n", t: "Narratore", tipo: "lista" }, { k: "g", t: "Genere", tipo: "lista" },
    { k: "od", t: "OneDrive", tipo: "lista" }, { k: "ep", t: "epub", tipo: "lista" }, { k: "s", t: "Serie", tipo: "lista" },
    { k: "vol", t: "Volume", tipo: "lista" }, { k: "co", t: "Consigliato da", tipo: "lista" },
    { k: "hy", t: "Hype", tipo: "lista" }, { k: "v", t: "Voto", tipo: "lista", giu: true }, { k: "y", t: "Anno Ascolto", tipo: "lista", giu: true },
    { k: "i", t: "Inizio Ascolto", tipo: "data" }, { k: "f", t: "Fine Ascolto", tipo: "data" }, { k: "fi", t: "Fisico", tipo: "lista" }
  ];
  const CAMPO = Object.fromEntries(CAMPI.map(c => [c.k, c]));
  const STATI = ["In ascolto", "Ascoltato", "Possibile ascolto", "Scartato"];   // ordine di visualizzazione; eventuali altri in coda
  /** Valori di un libro per un campo a lista; [""] = vuoto in Notion. */
  const valori = (b, k) => { const x = b[k]; const a = Array.isArray(x) ? x : x == null || x === "" ? [] : [String(x)]; return a.length ? a : [""]; };
  const nomeValore = (k, v) => v === "" ? "Vuoto" : k === "v" ? virgola(v) : v;

  let LETTURE = { per: new Map(), dubbi: [] };   // grafici di ABK Player: vedi andamento.js
  let D = [], L = [], F = {}, testo = "", cur = null, I = 0;
  let vista = ricorda.leggi("vista", "sfoglia"), gruppo = ricorda.leggi("gruppo", "s");
  const VISTE = [["sfoglia", "Sfoglia"], ["griglia", "Griglia"], ["elenco", "Elenco"], ["scaffali", "Scaffali"], ["journal", "Journal"]], GRUPPI = [["s", "Serie"], ["y", "Anno Ascolto"], ["g", "Genere"]];
  if (!VISTE.some(v => v[0] === vista)) vista = "sfoglia";
  if (!GRUPPI.some(g => g[0] === gruppo)) gruppo = "s";

  function passa(b, senza, filtri = F) {
    for (const k in filtri) {
      if (k === senza) continue;
      const f = filtri[k], tipo = CAMPO[k].tipo;
      if (tipo === "lista") { if (!valori(b, k).some(v => f.includes(v))) return false; }
      else if (tipo === "testo") { if (!Dati.senzaAccenti(b.t).includes(Dati.senzaAccenti(f.trim()))) return false; }
      else {
        const x = b[k], m = tipo === "ore" ? 60 : 1;
        if (x == null || x === "") return false;
        if (f.da !== "" && x < (tipo === "data" ? f.da : f.da * m)) return false;
        if (f.a !== "" && x > (tipo === "data" ? f.a : f.a * m)) return false;
      }
    }
    return !testo || Dati.senzaAccenti(testo).split(/\s+/).every(p => b.testo.includes(p));
  }

  /* ---------- ordine ---------- */
  const senzaArticolo = t => t.replace(/^(il|lo|la|i|gli|le|un|uno|una) |^(l|un)['’]/i, "");
  const cognome = b => b.a.length ? b.a[0].split(" ").pop() : "";
  const CHIAVE = { num: b => b.num, t: b => senzaArticolo(b.t), a: cognome, d: b => b.d, n: b => b.n[0] || "", s: b => b.s, v: b => b.v, i: b => b.i, f: b => b.f };
  const GIU = { num: 1, v: 1, i: 1, f: 1 };   // verso di partenza: dal più alto
  const ordineValido = o => o && Object.hasOwn(CHIAVE, o.k) ? { k: o.k, giu: !!o.giu } : null;
  let ORD = { k: "num", giu: true };
  try { ORD = ordineValido(JSON.parse(ricorda.leggi("ordine", "null"))) || ORD; } catch (e) {}
  let abituale = ORD;   // ordine scelto fuori dai preferiti: ricordato sul dispositivo, torna quando si lascia un preferito
  function abitua(o) { abituale = o; ricorda.scrivi("ordine", JSON.stringify(o)); }
  function confronta(a, b) {
    const x = CHIAVE[ORD.k](a), y = CHIAVE[ORD.k](b), vx = x == null || x === "", vy = y == null || y === "";
    if (vx !== vy) return vx ? 1 : -1;   // i campi vuoti sempre in fondo
    let r = vx ? 0 : typeof x === "number" ? x - y : it.compare(x, y);
    if (ORD.giu) r = -r;
    if (!r && vx) r = (b.st === "In ascolto") - (a.st === "In ascolto");
    if (!r && (ORD.k === "a" || ORD.k === "s")) r = it.compare(a.s, b.s) || it.compare(a.vol, b.vol);
    return r || b.pos - a.pos;           // a parità, prima gli ultimi aggiunti in Notion
  }

  /* ================= copertine ================= */
  const colore = b => b.c ? `style="--c:${b.c}"` : "";
  const cop = (b, pigra) => b.file
    ? `<img class="cop" alt="" data-c="${esc(b.file)}" ${pigra ? 'loading="lazy"' : ""} decoding="async" ${Dati.mini(b.file) ? `src="${Dati.mini(b.file)}"` : ""}>`
    : `<span class="senza-cop">${esc(b.t)}</span>`;
  let tArr = 0;
  function arrivate() {   // riempie in un colpo solo le copertine scaricate negli ultimi istanti
    tArr ||= setTimeout(() => { tArr = 0; document.querySelectorAll("img[data-c]:not([src])").forEach(m => { const u = Dati.mini(m.dataset.c); if (u) m.src = u; }); }, 120);
  }

  /* ================= carosello ================= */
  const flusso = $("flusso"), regole = document.head.appendChild(document.createElement("style"));
  const nativo = !calma && CSS.supports("animation-timeline:view()") && CSS.supports("view-timeline-name:--v");
  let C = 0, S = 0, W = 0, vicine = 5, posti = [], vive = new Map(), raf = 0, tFermo = 0, trascina = false, strato = 0;

  /** Posa della copertina a distanza d (in libri) da quella centrale. */
  function posa(d) {
    const a = Math.min(Math.abs(d), 1), s = Math.sign(d);
    return `perspective(900px) translateX(${(s * a * C * .4).toFixed(1)}px) rotateY(${calma ? 0 : (-s * a * 52).toFixed(1)}deg) scale(${(1 - a * .2).toFixed(3)})`;
  }
  function misura() {
    const w = flusso.clientWidth;
    if (!w) return false;
    const c = Math.max(170, Math.round(Math.min(w * .59, innerHeight * .36, 380)));
    if (w === W && c === C) return false;
    W = w; C = c; S = Math.round(C * (calma ? .5 : .36)); vicine = Math.ceil(W / 2 / S) + 2;
    flusso.style.setProperty("--C", C + "px"); flusso.style.setProperty("--s", S + "px");
    if (nativo) {
      const p = 100 * S / (W + S);
      regole.textContent = `#flusso li.on{view-timeline:--v x}#flusso .carta{animation:giro linear both;animation-timeline:--v}` +
        `@keyframes giro{0%{transform:${posa(1)}}${(50 - p).toFixed(3)}%{transform:${posa(1)}}50%{transform:${posa(0)}}${(50 + p).toFixed(3)}%{transform:${posa(-1)}}100%{transform:${posa(-1)}}}`;
    }
    return true;
  }
  function togli(i) { const li = posti[i]; if (li) { li.className = ""; li.textContent = ""; li.style.zIndex = ""; } vive.delete(i); }
  function riempi() {
    for (const i of [...vive.keys()]) if (Math.abs(i - I) > vicine) togli(i);
    const servono = [];
    for (let i = Math.max(0, I - vicine); i <= Math.min(L.length - 1, I + vicine); i++) {
      const li = posti[i];
      if (!vive.has(i)) {
        const b = L[i];
        li.className = "on";
        li.innerHTML = `<button class="carta" type="button" data-i="${i}" tabindex="-1" aria-label="${esc(b.t)}, ${esc(b.a.join(", "))}" ${colore(b)}>${cop(b)}</button>`;
        vive.set(i, li.firstChild);
        servono.push(b.file);
      }
      li.style.zIndex = 50 - Math.abs(i - I);
    }
    Dati.prima(servono);
  }
  function testa() {
    const b = cur = L[I];
    $("ora-titolo").textContent = b.t; $("ora-autore").textContent = b.a.join(", ");
    $("posizione").textContent = `${I + 1} di ${L.length}`;
    if (!trascina) $("cursore").value = I;
  }
  function fotogramma() {
    raf = 0;
    if (!S || !L.length || vista !== "sfoglia") return;
    const x = flusso.scrollLeft / S, i = Math.max(0, Math.min(L.length - 1, Math.round(x)));
    if (i !== I || !vive.size) { I = i; riempi(); testa(); }
    if (!nativo) vive.forEach((c, k) => { c.style.transform = posa(k - x); });
  }
  function fermo() {
    document.body.classList.remove("muove");
    if (inAttesa) { const a = inAttesa; inAttesa = null; ricevi(a); return; }
    if (vista !== "sfoglia" || !cur) return;
    scheda(); nitide();
    const nuovo = $("tinta" + (strato ^ 1)), ora = $("tinta" + strato);
    if (ora.dataset.c !== cur.c) {
      if (cur.c) nuovo.style.setProperty("--c", cur.c); else nuovo.style.removeProperty("--c");
      nuovo.dataset.c = cur.c; nuovo.classList.add("on"); ora.classList.remove("on"); strato ^= 1;
    }
  }
  /** Versione grande solo per la copertina centrale e le due vicine per lato. */
  function nitide() {
    for (const k of [0, 1, -1, 2, -2]) {
      const c = vive.get(I + k), b = L[I + k];
      if (!c || !b || !b.file || c.dataset.hq) continue;
      Dati.media(b.file).then(u => {
        if (!c.isConnected || c.dataset.hq) return;
        const m = new Image(); m.className = "cop"; m.alt = ""; m.src = u;
        return m.decode().then(() => { if (c.isConnected && !c.dataset.hq) { c.dataset.hq = 1; c.append(m); } });
      }).catch(() => {});
    }
  }
  function salta(i) {
    I = Math.max(0, Math.min(L.length - 1, i));
    flusso.scrollLeft = I * S;
    for (const k of [...vive.keys()]) togli(k);
    if (L.length) { riempi(); testa(); fotogramma(); fermo(); }
  }
  function vai(i) {
    i = Math.max(0, Math.min(L.length - 1, i));
    if (Math.abs(i - I) > 25 || calma) return salta(i);
    flusso.scrollTo({ left: i * S, behavior: "smooth" });
  }
  flusso.addEventListener("scroll", () => {
    raf ||= requestAnimationFrame(fotogramma);
    document.body.classList.add("muove");
    clearTimeout(tFermo); tFermo = setTimeout(fermo, 130);
  }, { passive: true });
  flusso.addEventListener("click", e => { const c = e.target.closest(".carta"); if (c && +c.dataset.i !== I) vai(+c.dataset.i); });
  $("cursore").addEventListener("input", e => { trascina = true; flusso.scrollLeft = e.target.value * S; });
  $("cursore").addEventListener("change", () => { trascina = false; });
  $("prec").onclick = () => vai(I - 1); $("succ").onclick = () => vai(I + 1);
  addEventListener("keydown", e => {
    if (vista !== "sfoglia" || $("pannello").open || e.target.tagName === "INPUT") return;
    if (e.key === "ArrowRight") vai(I + 1);
    if (e.key === "ArrowLeft") vai(I - 1);
  });
  new ResizeObserver(() => { if (vista === "sfoglia" && L.length && misura()) salta(I); }).observe(flusso);

  /* ================= scheda del libro ================= */
  function periodo(b) {
    if (!b.i || b.i === b.f) return dataTesto(b.f);
    const anno = b.i.slice(0, 4) === b.f.slice(0, 4), mese = anno && b.i.slice(5, 7) === b.f.slice(5, 7);
    return `${dataTesto(b.i, mese ? { day: "numeric" } : anno ? { day: "numeric", month: "short" } : undefined)} – ${dataTesto(b.f)}`;
  }
  function scheda() {
    const b = cur, riga = (t, h) => h ? `<div class="riga"><dt>${t}</dt><dd>${h}</dd></div>` : "";
    const voce = (k, v) => v === "" ? "" : `<button class="voce" type="button" data-k="${k}" data-v="${esc(v)}">${esc(v)}</button>`;
    const voci = (k, a) => a.map(v => voce(k, v)).join("");
    let k = b.d != null ? `<div><strong>${oreMin(b.d)}</strong><span>Durata</span></div>` : "";
    if (b.v != null) k += `<div><strong>${virgola(b.v)}</strong>${stelle(b.v)}</div>`;
    if (b.f) { const n = b.i ? Math.round((data(b.f) - data(b.i)) / 864e5) + 1 : 0; k += `<div><strong>${n > 0 ? `${n} ${n === 1 ? "giorno" : "giorni"}` : "Finito"}</strong><span>${periodo(b)}</span></div>`; }
    else if (b.i) k += `<div><strong>${dataTesto(b.i, { day: "numeric", month: "short" })}</strong><span>Inizio Ascolto</span></div>`;
    const serie = b.s ? D.filter(o => o.s === b.s).sort((x, y) => it.compare(x.vol, y.vol)) : [];
    $("scheda").innerHTML = (k ? `<div class="chiave">${k}</div>` : "") + `<dl>` +
      riga("N°", b.num != null ? String(b.num) : "") + riga("Stato", voce("st", b.st)) + riga("Autore", voci("a", b.a)) + riga("Narratore", voci("n", b.n)) + riga("Genere", voci("g", b.g)) +
      riga("Serie", b.s && voce("s", b.s) + (b.vol ? `<span>volume ${esc(b.vol)}</span>` : "")) + riga("Consigliato da", voci("co", b.co)) + riga("Fisico", voce("fi", b.fi)) +
      riga("File", [b.ep === "Sì" && "epub", b.od === "Sì" && "OneDrive"].filter(Boolean).join(", ")) + riga("Hype", b.hy === "Sì" ? "Sì" : "") + `</dl>` +
      (serie.length > 1 ? `<h3>Nella stessa serie</h3><div class="stessa senza-barra">${serie.map(o => `<button type="button" data-id="${esc(o.id)}" ${o === b ? 'aria-current="true"' : ""} aria-label="${esc(o.t)}" ${colore(o)}>${cop(o)}</button>`).join("")}</div>` : "");
    const lettura = b.st === "Ascoltato" && LETTURE.per.get(b.id);
    if (lettura) $("scheda").insertAdjacentHTML("beforeend", `<h3>Andamento della lettura</h3>${Andamento.html(lettura)}`);
    if (serie.length > 1) Dati.prima(serie.map(o => o.file));
  }
  $("scheda").addEventListener("click", e => {
    const t = e.target.closest("[data-k]"), m = e.target.closest("[data-id]");
    if (t) { lascia(); F = { [t.dataset.k]: [t.dataset.v] }; chiudiRicerca(); scrollTo({ top: 0, behavior: dolce }); applica(); }
    if (m) apri(D.find(b => b.id === m.dataset.id));
  });
  /** Porta un libro al centro del carosello; se i filtri lo nascondono, li toglie. */
  function apri(b) {
    if (!b) return;
    if (!L.includes(b)) { F = {}; chiudiRicerca(); cur = b; vista = "sfoglia"; applica(); return; }
    if (vista === "sfoglia") { scrollTo({ top: 0, behavior: dolce }); vai(L.indexOf(b)); return; }
    cur = b; I = L.indexOf(b); mostra("sfoglia");
  }

  /* ---------- dado ----------
     Propone a caso un «Possibile ascolto»: tra i titoli mostrati ora o, se lì non ce n'è, in tutta la libreria.
     Non ripete un titolo finché non li ha proposti tutti. */
  const daAscoltare = b => b.st === "Possibile ascolto";
  const proposti = new Set();
  function tiraDado() {
    let a = L.filter(daAscoltare);
    if (!a.length) a = D.filter(daAscoltare);
    let nuovi = a.filter(b => !proposti.has(b.id) && b !== cur);
    if (!nuovi.length) { a.forEach(b => proposti.delete(b.id)); nuovi = a.filter(b => b !== cur); }
    const b = nuovi[Math.random() * nuovi.length | 0];
    if (!b) return;
    proposti.add(b.id);
    const i = L.indexOf(b);
    if (vista !== "sfoglia" || i < 0 || calma) { apri(b); return; }
    scrollTo({ top: 0, behavior: dolce });
    if (Math.abs(i - I) > 10) flusso.scrollLeft = (i > I ? Math.max(0, i - 10) : Math.min(L.length - 1, i + 10)) * S;   // lontano: scorrono solo le ultime copertine
    flusso.scrollTo({ left: i * S, behavior: "smooth" });
  }

  /* ================= altre viste ================= */
  const fatte = {};
  const cella = (b, i) => `<button type="button" data-l="${i}" aria-label="${esc(b.t)}, ${esc(b.a.join(", "))}" ${colore(b)}>${cop(b, true)}</button>`;
  const disegna = {
    griglia() { $("griglia").firstElementChild.innerHTML = L.map((b, i) => `<li>${cella(b, i)}</li>`).join(""); },
    elenco() {
      $("elenco").firstElementChild.innerHTML = L.map((b, i) => `<li><button type="button" data-l="${i}"><span class="im" ${colore(b)}>${cop(b, true)}</span><span class="tx"><b>${esc(b.t)}</b><small>${esc(b.a.join(", "))}</small></span><span class="dx">${b.v != null ? stelle(b.v) : ""}${b.d != null ? oreMin(b.d) : ""}</span></button></li>`).join("");
    },
    scaffali() {
      $("gruppo").innerHTML = GRUPPI.map(([k, t]) => `<button type="button" data-g="${k}" aria-pressed="${gruppo === k}">${t === "Anno Ascolto" ? "Anno" : t}</button>`).join("");
      const m = new Map(), metti = (k, i) => { if (k) (m.get(k) || m.set(k, []).get(k)).push(i); };
      L.forEach((b, i) => gruppo === "g" ? b.g.forEach(g => metti(g, i)) : metti(gruppo === "s" ? b.s : b.y || b.st, i));
      const e = [...m];
      if (gruppo === "s") e.forEach(x => x[1].sort((p, q) => it.compare(L[p].vol, L[q].vol)));
      if (gruppo === "y") e.sort((x, y) => { const a = /^\d/.test(x[0]), b = /^\d/.test(y[0]); return a !== b ? (a ? -1 : 1) : a ? it.compare(y[0], x[0]) : STATI.indexOf(x[0]) - STATI.indexOf(y[0]); });
      else e.sort((x, y) => y[1].length - x[1].length || it.compare(x[0], y[0]));
      $("ripiani").innerHTML = e.map(([k, a]) => `<section class="ripiano"><h2>${esc(k)}<small>${a.length} ${a.length === 1 ? "titolo" : "titoli"}</small></h2><div class="senza-barra">${a.map(i => cella(L[i], i)).join("")}</div></section>`).join("") || '<p class="vuoto">Nessuno di questi titoli fa parte di una serie.</p>';
    }
  };
  /* Journal: codice e stile si scaricano solo la prima volta che si apre la vista */
  let journalP = null;
  const sync = { attivo: false, testo: "" };   // stato di «Sincronizza ora»: resta anche se il Journal si ridisegna
  function dillo(t) {
    sync.testo = t;
    const p = $("j-stato"), b = document.querySelector('#journal [data-fai="sync"]');
    if (p) p.textContent = t;
    if (b) { b.disabled = sync.attivo; b.textContent = sync.attivo ? "Sincronizzo…" : "Sincronizza ora"; }
  }
  async function sincronizza() {
    if (sync.attivo) return;
    sync.attivo = true; dillo("Copio i dati da Notion: di solito basta un minuto.");
    const t = await Dati.sincronizza(ricevi);
    sync.attivo = false; dillo(t);
  }
  async function esporta(libri) {
    if (sync.attivo) return;
    dillo("Preparo il file…"); dillo(await Dati.esporta(libri));
  }
  const pezzo = (tag, attributi) => new Promise((ok, no) => { const x = Object.assign(document.createElement(tag), attributi); x.onload = ok; x.onerror = no; document.head.append(x); });
  disegna.journal = () => {
    journalP ||= Promise.all([pezzo("link", { rel: "stylesheet", href: "journal.css" }), pezzo("script", { src: "journal.js" })]).catch(e => { journalP = null; throw e; });
    journalP.then(() => Journal($("journal"), L, D, {
      esc, cop: b => cop(b), colore, copertine: f => Dati.prima(f), apri: id => apri(D.find(b => b.id === id)),
      filtra(f, griglia) { partenza = null; F = { ...F, ...copia(f) }; if (griglia) vista = "griglia"; applica(); },
      sync, sincronizza, esporta, letture: () => LETTURE, grafico: r => Andamento.html(r), tutti: D,
      async abbina(libro, id) { const ok = await Dati.letture.abbina(libro, id); if (ok) LETTURE = Andamento.abbina(Dati.letture.elenco(), D); return ok; }
    }), () => { fatte.journal = false; $("journal").innerHTML = '<p class="vuoto">Non riesco ad aprire il Journal. Controlla la connessione e riprova.</p>'; });
  };
  ["griglia", "elenco", "scaffali"].forEach(v => $(v).addEventListener("click", e => {
    const g = e.target.closest("[data-g]");
    if (g) { gruppo = g.dataset.g; ricorda.scrivi("gruppo", gruppo); disegna.scaffali(); return; }
    const c = e.target.closest("[data-l]");
    if (!c) return;
    const b = L[c.dataset.l], m = c.querySelector("img");
    if (!document.startViewTransition || calma || !m || !m.src) { apri(b); return; }
    m.style.viewTransitionName = "copertina";   // la copertina toccata «vola» al centro del carosello
    document.startViewTransition(() => { m.style.viewTransitionName = ""; apri(b); const k = vive.get(I); if (k) k.style.viewTransitionName = "copertina"; })
      .finished.finally(() => vive.forEach(k => { k.style.viewTransitionName = ""; }));
  }));

  $("viste").innerHTML = VISTE.map(([k, t]) => `<a href="#" data-v="${k}">${ic(k)}<span>${t}</span></a>`).join("");
  $("viste").addEventListener("click", e => {
    const a = e.target.closest("a");
    if (!a) return;
    e.preventDefault();
    if (a.dataset.v === vista) scrollTo({ top: 0, behavior: dolce }); else mostra(a.dataset.v);
  });

  function mostra(v, resta) {
    vista = v; ricorda.scrivi("vista", v); document.body.dataset.vista = v;
    const vuoto = !L.length;
    VISTE.forEach(([k]) => { $(k).hidden = vuoto || k !== v; });
    $("nessuno").hidden = !vuoto || !D.length;
    $("viste").querySelectorAll("a").forEach(a => a.dataset.v === v ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
    if (!resta) scrollTo(0, 0);
    if (vuoto) return;
    if (v === "sfoglia") { misura(); salta(I); }
    else if (!fatte[v]) { disegna[v](); fatte[v] = true; }
  }

  /* ================= filtri ================= */
  const tra = (f, dire) => f.da !== "" && f.a !== "" ? `${dire(f.da)} – ${dire(f.a)}` : f.da !== "" ? `da ${dire(f.da)}` : `fino a ${dire(f.a)}`;
  function riassunto(k) {
    const f = F[k], tipo = CAMPO[k].tipo;
    if (tipo === "testo") return `«${f}»`;
    if (tipo === "lista") return f.map(v => nomeValore(k, v)).join(", ");
    return tra(f, tipo === "data" ? s => dataTesto(s) : tipo === "ore" ? x => virgola(x) + " h" : String);
  }
  const daSolo = k => CAMPO[k].tipo === "lista" && ["a", "n", "g", "s", "st"].includes(k) && !F[k].includes("");   // il valore si capisce senza il nome del campo
  function etichetta(k) { const r = riassunto(k); return daSolo(k) ? r : `${CAMPO[k].t}: ${r}`; }

  /* ---------- preferiti ---------- */
  let PREF = [], partenza = null;   // partenza = id dell'ultimo preferito richiamato: se poi si cambiano filtri o ordine si può aggiornarlo
  const copia = o => JSON.parse(JSON.stringify(o));
  /** Due preferiti sono uguali se hanno lo stesso ordinamento e gli stessi valori, in qualunque sequenza siano stati scelti. */
  const impronta = (f, o) => JSON.stringify([[o.k, o.giu], ...Object.keys(f).sort().map(k => [k, Array.isArray(f[k]) ? [...f[k]].sort() : typeof f[k] === "string" ? f[k].trim() : [f[k].da, f[k].a]])]);
  const valido = (k, f) => CAMPO[k] && (CAMPO[k].tipo === "lista" ? Array.isArray(f) && f.length : CAMPO[k].tipo === "testo" ? typeof f === "string" : f && "da" in f && "a" in f);
  function leggiPreferiti(elenco) {   // scarta i campi che non esistono più; quelli salvati con la 1.1 non hanno l'ordine: vale quello abituale
    PREF = elenco.map(p => ({ id: p.id, nome: p.nome, ordine: ordineValido(p.ordine) || abituale, filtri: Object.fromEntries(Object.entries(p.filtri).filter(([k, f]) => valido(k, f))) })).filter(p => Object.keys(p.filtri).length);
  }
  const attivo = () => { if (!Object.keys(F).length) return null; const x = impronta(F, ORD); return PREF.find(p => impronta(p.filtri, p.ordine) === x) || null; };
  /** Fuori dai preferiti: torna l'ordine abituale. */
  function lascia() { partenza = null; ORD = abituale; }

  function barra() {
    const scelto = attivo(), attivi = scelto ? [] : Object.keys(F);   // con un preferito attivo basta il suo nome
    $("barra").innerHTML = (D.some(daAscoltare) ? `<button class="tondo dado" type="button" data-dado="1" aria-label="Proponi un libro a caso da ascoltare" title="Proponi un libro a caso">${ic("dado")}</button>` : "") +
      `<button class="chip" type="button" data-o="1" aria-label="Apri i filtri">${ic("filtri")}Filtri</button>` +
      attivi.map(k => `<button class="chip" type="button" aria-pressed="true" data-x="${k}" aria-label="Togli il filtro ${esc(etichetta(k))}"><span>${esc(etichetta(k))}</span>${ic("x")}</button>`).join("") +
      PREF.map(p => `<button class="chip" type="button" data-p="${esc(p.id)}" aria-pressed="${p === scelto}"><span>${esc(p.nome)}</span><small>${D.reduce((n, b) => n + passa(b, "", p.filtri), 0)}</small></button>`).join("");
  }
  $("barra").addEventListener("click", e => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.dado) {
      tiraDado();
      if (!calma) $("barra").querySelector(".dado svg").animate({ transform: ["rotate(0)", "rotate(360deg)"] }, { duration: 500, easing: "cubic-bezier(.2,.8,.3,1)" });
      return;
    }
    if (b.dataset.o) return pannello.apri();
    const ordine = JSON.stringify(ORD);
    if (b.dataset.x) delete F[b.dataset.x];
    else {   // preferito: un tocco lo richiama, un altro lo toglie
      const p = PREF.find(p => p.id === b.dataset.p), via = p === attivo();
      if (via) F = {}; else { F = copia(p.filtri); partenza = p.id; ORD = p.ordine; }
    }
    if (!Object.keys(F).length) lascia();
    if (JSON.stringify(ORD) !== ordine) cur = null;   // ordine diverso: si riparte dal primo titolo
    const x = $("barra").scrollLeft;
    applica();
    $("barra").scrollLeft = b.dataset.x ? 0 : x;
  });

  /** Ricalcola l'elenco e ridisegna la vista, restando sul libro corrente se c'è ancora. */
  function applica(resta) {
    if (!Object.keys(F).length) lascia();
    L = D.filter(b => passa(b)).sort(confronta);
    I = Math.max(0, cur ? L.indexOf(cur) : 0);
    for (const v in fatte) delete fatte[v];
    vive.clear();
    flusso.innerHTML = "<li></li>".repeat(L.length); posti = [...flusso.children];
    $("cursore").max = Math.max(0, L.length - 1);
    barra(); mostra(vista, resta);
  }

  /* Pannello: prima pagina = i 18 campi di Notion; toccandone uno si apre la sua pagina ("ordine" e "preferito" sono pagine a parte).
     Il tasto «indietro» del telefono torna alla pagina prima e poi chiude. */
  const pannello = (function () {
    const p = $("pannello"), corpo = $("p-corpo");
    let campo = null, livello = 0, alto = 0, ordinePrima = "", abitualePrima = null;
    const spingi = n => { livello = n; try { history.pushState({ libreria: n }, ""); } catch (e) {} };
    function torna(n) {
      const passi = livello - n;
      if (passi <= 0) return;
      let ok = false;
      try { ok = history.state && history.state.libreria === livello; } catch (e) {}
      if (ok) history.go(-passi); else vaiA(n);
    }
    function vaiA(n) {
      livello = n;
      if (n === 0) { if (p.open) p.close(); return; }
      campo = null; pagina(); corpo.scrollTop = alto;
    }
    addEventListener("popstate", e => { const n = e.state && e.state.libreria || 0; if (p.open && n < livello) vaiA(n); });
    try { if (history.state && history.state.libreria) history.replaceState({ libreria: 0 }, ""); } catch (e) {}

    const quanti = () => { const n = D.reduce((s, b) => s + passa(b), 0); $("p-mostra").textContent = n === 1 ? "Mostra 1 titolo" : `Mostra ${n} titoli`; $("p-azzera").disabled = campo === "ordine" || (campo ? !F[campo] : !Object.keys(F).length); salvabile(); };
    /** Pulsante in fondo alla lista dei filtri: salva il set scelto o, se è già un preferito, lo modifica. */
    function salvabile() {
      const b = $("p-preferito"), p = attivo(), da = base();
      b.hidden = !!campo || !Object.keys(F).length;
      b.innerHTML = ic(p ? "matita" : "segna") + `<span>${p ? `Modifica «${esc(p.nome)}»` : da ? `Salva modifiche a «${esc(da.nome)}»` : "Salva come preferito"}</span>`;
    }
    const base = () => attivo() ? null : PREF.find(p => p.id === partenza) || null;   // preferito richiamato e poi cambiato
    const omonimo = () => { const n = Dati.senzaAccenti($("p-nome").value.trim()), a = attivo(); return n && PREF.find(p => p !== a && Dati.senzaAccenti(p.nome) === n) || null; };
    function paginaPreferito() {
      const p = attivo(), da = base();
      return `<form id="p-forma">` + (da ? `<button class="tk-btn tk-btn--primary" type="button" data-fai="aggiorna"><span>Aggiorna «${esc(da.nome)}»</span></button><h3>Oppure creane uno nuovo</h3>` : "") + `<div class="uno"><label for="p-nome">Nome</label><input class="tk-input" id="p-nome" maxlength="40" value="${p ? esc(p.nome) : ""}" placeholder="Per esempio: Brevi da ascoltare" autocomplete="off" enterkeyhint="done" aria-describedby="p-nota"></div>` +
        `<p class="nota" id="p-nota" role="status"></p><button class="tk-btn${da ? "" : " tk-btn--primary"}" id="p-salva" type="submit"></button>` +
        (p ? `<button class="tk-btn elimina" type="button" data-fai="elimina">Elimina</button>` : "") + `</form>` +
        `<h3>Cosa comprende</h3><dl class="compresi"><div><dt>Ordina per</dt><dd>${CAMPO[ORD.k].t}, ${ORD.giu ? "decrescente" : "crescente"}</dd></div>${CAMPI.filter(c => F[c.k]).map(c => `<div><dt>${c.t}</dt><dd>${esc(riassunto(c.k))}</dd></div>`).join("")}</dl>` +
        (Dati.preferiti.soloQui() ? '<p class="nota">Per ora i preferiti restano solo su questo dispositivo.</p>' : "");
    }
    function controllaNome() {
      const o = omonimo(), p = attivo();
      $("p-salva").disabled = !$("p-nome").value.trim() || !!(o && p);
      $("p-salva").innerHTML = `<span>${o && !p ? `Sostituisci «${esc(o.nome)}»` : p ? "Salva il nome" : "Salva"}</span>`;
      $("p-nota").textContent = !o ? "" : p ? "C’è già un altro preferito con questo nome." : "C’è già un preferito con questo nome: prenderà i filtri e l’ordine scelti ora.";
    }
    /** Salva filtri e ordine correnti (o il nuovo nome) e chiude mostrando il preferito nella riga in alto. */
    function salvaPreferito(p, nome) {
      partenza = Dati.preferiti.salva({ id: p && p.id, nome, filtri: copia(F), ordine: ORD });
      abitua(abitualePrima);   // l'ordine scelto per il preferito resta al preferito
      leggiPreferiti(Dati.preferiti.elenco());
      mostraScelto = true; torna(0);
    }
    let mostraScelto = false;

    function pagina() {
      $("p-indietro").hidden = !campo;
      $("p-piede").hidden = campo === "preferito";
      $("p-titolo").textContent = !campo ? "Filtri" : campo === "ordine" ? "Ordina per" : campo === "preferito" ? (attivo() ? "Modifica preferito" : base() ? "Salva modifiche" : "Nuovo preferito") : CAMPO[campo].t;
      if (!campo) {
        corpo.innerHTML = `<button class="campo ordina" type="button" data-campo="ordine"><b>Ordina per</b><span>${CAMPO[ORD.k].t}</span>${ic(ORD.giu ? "giu" : "su")}</button>` +
          CAMPI.map(c => `<button class="campo${F[c.k] ? " attivo" : ""}" type="button" data-campo="${c.k}"><b>${c.t}</b><span>${F[c.k] ? esc(riassunto(c.k)) : ""}</span>${ic("dx")}</button>`).join("");
      } else if (campo === "ordine") {
        corpo.innerHTML = Object.keys(CHIAVE).map(k => `<button class="opz verso" type="button" data-ord="${k}" aria-pressed="${ORD.k === k}"><span>${CAMPO[k].t}</span><small>${ORD.k === k ? "tocca per invertire" : ""}</small><i>${ic(ORD.k === k && !ORD.giu ? "su" : "giu")}</i></button>`).join("");
      } else if (campo === "preferito") {
        corpo.innerHTML = paginaPreferito(); corpo.scrollTop = 0; controllaNome();
        if (!attivo() && !base()) $("p-nome").focus();
        return;
      } else corpo.innerHTML = tipi[CAMPO[campo].tipo]();
      corpo.scrollTop = 0;
      quanti();
    }
    const tipi = {
      lista() {
        const m = new Map(), k = campo;
        D.forEach(b => { if (passa(b, k)) valori(b, k).forEach(v => m.set(v, (m.get(v) || 0) + 1)); else valori(b, k).forEach(v => m.has(v) || m.set(v, 0)); });
        (F[k] || []).forEach(v => m.has(v) || m.set(v, 0));
        const pos = v => { const i = STATI.indexOf(v); return i < 0 ? 99 : i; };
        const e = [...m].sort((x, y) => (x[0] === "") - (y[0] === "") || (k === "st" ? pos(x[0]) - pos(y[0]) : 0) || (CAMPO[k].giu ? -1 : 1) * it.compare(x[0], y[0]));
        return (e.length > 12 ? `<div class="trova"><input class="tk-input" type="search" id="p-trova" placeholder="Cerca in ${esc(CAMPO[k].t)}" aria-label="Cerca in ${esc(CAMPO[k].t)}" autocomplete="off"></div>` : "") +
          e.map(([v, n]) => `<button class="opz" type="button" data-val="${esc(v)}" aria-pressed="${(F[k] || []).includes(v)}"><i>${ic("ok")}</i><span>${esc(nomeValore(k, v))}</span><small>${n}</small></button>`).join("");
      },
      testo() { return `<div class="uno"><label for="p-testo">Il titolo contiene</label><input class="tk-input" id="p-testo" data-testo="1" value="${esc(F[campo] || "")}" autocomplete="off" enterkeyhint="done"></div>`; },
      numero: () => due("number", 'inputmode="numeric" min="0" step="1"', ["Da", "A"]),
      ore: () => due("number", 'inputmode="decimal" min="0" step="0.5"', ["Da (ore)", "A (ore)"]),
      data: () => due("date", "", ["Dal", "Al"])
    };
    function due(tipo, attr, [da, a]) {
      const f = F[campo] || { da: "", a: "" };
      return `<div class="due"><div><label for="p-da">${da}</label><input class="tk-input" type="${tipo}" ${attr} id="p-da" data-lim="da" value="${esc(f.da)}"></div><div><label for="p-a">${a}</label><input class="tk-input" type="${tipo}" ${attr} id="p-a" data-lim="a" value="${esc(f.a)}"></div></div>`;
    }

    corpo.addEventListener("click", e => {
      const b = e.target.closest("button");
      if (!b) return;
      const { campo: c, val, ord, fai } = b.dataset;
      if (fai === "aggiorna") { const p = base(); salvaPreferito(p, p.nome); return; }
      if (fai === "elimina") { Dati.preferiti.elimina(attivo().id); leggiPreferiti(Dati.preferiti.elenco()); partenza = null; torna(1); return; }
      if (c) { alto = corpo.scrollTop; campo = c; spingi(2); pagina(); return; }
      if (ord) { ORD = { k: ord, giu: ORD.k === ord ? !ORD.giu : !!GIU[ord] }; if (!partenza) abitua(ORD); const y = corpo.scrollTop; pagina(); corpo.scrollTop = y; return; }
      if (val != null) {
        const f = F[campo] || [], dentro = f.includes(val), nuovo = dentro ? f.filter(v => v !== val) : [...f, val];
        if (nuovo.length) F[campo] = nuovo; else delete F[campo];
        b.setAttribute("aria-pressed", !dentro); quanti();
      }
    });
    corpo.addEventListener("input", e => {
      const x = e.target;
      if (x.id === "p-nome") { controllaNome(); return; }
      if (x.id === "p-trova") { const q = Dati.senzaAccenti(x.value.trim()); corpo.querySelectorAll(".opz").forEach(o => { o.hidden = !Dati.senzaAccenti(o.children[1].textContent).includes(q); }); return; }
      if (x.dataset.testo) { if (x.value.trim()) F[campo] = x.value; else delete F[campo]; }
      if (x.dataset.lim) {
        const f = { da: "", a: "", ...F[campo] };
        f[x.dataset.lim] = x.type === "number" ? (x.value === "" || isNaN(x.valueAsNumber) ? "" : x.valueAsNumber) : x.value;
        if (f.da !== "" || f.a !== "") F[campo] = f; else delete F[campo];
      }
      quanti();
    });
    corpo.addEventListener("submit", e => {
      e.preventDefault();
      if (!$("p-salva").disabled) salvaPreferito(attivo() || omonimo(), $("p-nome").value.trim());
    });
    $("p-preferito").onclick = () => { alto = corpo.scrollTop; campo = "preferito"; spingi(2); pagina(); };
    $("p-indietro").onclick = () => torna(1);
    $("p-chiudi").onclick = $("p-mostra").onclick = () => torna(0);
    $("p-azzera").onclick = () => { if (campo) delete F[campo]; else { F = {}; lascia(); } const y = corpo.scrollTop; pagina(); corpo.scrollTop = y; };
    p.addEventListener("click", e => { if (e.target === p) torna(0); });
    p.addEventListener("cancel", e => { e.preventDefault(); torna(livello - 1); });
    p.addEventListener("close", () => { livello = 0; if (!Object.keys(F).length) lascia(); if (ordinePrima !== JSON.stringify(ORD)) cur = null; leggiPreferiti(Dati.preferiti.elenco()); applica();
      if (mostraScelto) { mostraScelto = false; const c = $("barra").querySelector('[data-p][aria-pressed="true"]'); if (c) c.scrollIntoView({ inline: "center", block: "nearest" }); }
    });
    return { apri() { ordinePrima = JSON.stringify(ORD); abitualePrima = abituale; campo = null; pagina(); p.showModal(); spingi(1); } };
  })();
  $("azzera-tutto").onclick = () => { F = {}; chiudiRicerca(); applica(); };

  /* ================= ricerca ================= */
  let tQ = 0;
  function ricerca(si) {
    $("cerca").hidden = !si; $("titolo-app").hidden = si;
    $("btn-cerca").innerHTML = ic(si ? "x" : "cerca"); $("btn-cerca").setAttribute("aria-label", si ? "Chiudi la ricerca" : "Cerca");
    if (si) $("q").focus();
  }
  function chiudiRicerca() { testo = ""; $("q").value = ""; ricerca(false); }
  $("btn-cerca").onclick = () => { if ($("cerca").hidden) return ricerca(true); const c = !!testo; chiudiRicerca(); if (c) applica(); };
  $("q").oninput = e => { clearTimeout(tQ); tQ = setTimeout(() => { testo = e.target.value.trim(); cur = null; applica(); }, 140); };
  $("cerca").onsubmit = e => { e.preventDefault(); $("q").blur(); };

  /* ================= avvio e aggiornamento ================= */
  let inAttesa = null, quando = "";
  function avviso(t, azione, fai) {
    const a = $("avviso");
    a.hidden = !t;
    if (!t) return;
    a.innerHTML = `<span>${esc(t)}</span>` + (azione ? `<button type="button">${esc(azione)}</button>` : "");
    if (azione) a.lastElementChild.onclick = fai;
  }
  function piede(nota) {
    const d = quando ? new Date(quando) : null;
    const g = d && !isNaN(d) ? d.toLocaleString("it-IT", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) : "";
    $("piede").textContent = D.length ? `${D.length} audiolibri${g ? `, copiati da Notion il ${g}` : ""}${nota ? `. ${nota}` : ""}` : "";
  }
  /** Mette in mostra un archivio (dal telefono o dalla rete) senza spostare chi sta già sfogliando. */
  function ricevi(a) {
    if (D.length && (document.body.classList.contains("muove") || $("pannello").open)) { inAttesa = a; return; }
    const prima = cur && cur.id, primaVolta = !D.length;
    D = a.libri; quando = a.quando;
    LETTURE = Andamento.abbina(Dati.letture.elenco(), D);
    cur = prima ? D.find(b => b.id === prima) || null : null;
    $("attesa").hidden = true;
    applica(!primaVolta);
    Dati.precarica([...L, ...D].map(b => b.file), arrivate);
    piede();
  }
  /** Preferiti salvati da un altro dispositivo: aggiorna la riga in alto (non mentre il pannello è aperto). */
  async function aggiornaPreferiti() {
    if (!await Dati.preferiti.allinea() || $("pannello").open) return;
    leggiPreferiti(Dati.preferiti.elenco());
    if (D.length) barra();
  }
  /** Grafici nuovi da ABK Player: ridisegna solo dove si vedono, senza spostare chi sfoglia. */
  async function aggiornaLetture() {
    if (!await Dati.letture.aggiorna() || !D.length) return;
    LETTURE = Andamento.abbina(Dati.letture.elenco(), D);
    if (vista === "sfoglia") { if (cur && !document.body.classList.contains("muove")) scheda(); delete fatte.journal; }
    else if (vista === "journal" && !$("journal").contains(document.activeElement)) disegna.journal();
    else delete fatte.journal;
  }
  async function aggiorna() {
    aggiornaPreferiti(); aggiornaLetture();
    const r = await Dati.rete();
    if (r.esito === "nuovi") ricevi(r.archivio);
    if (r.esito === "nuovi" || r.esito === "uguali") {
      avviso(r.senzaCopertine ? "Le copertine non sono ancora online: arriveranno con la prossima copia da Notion." : "");
      piede();
      return;
    }
    if (r.esito === "accesso") avviso("L’accesso è scaduto.", "Accedi di nuovo", Dati.riaccedi);
    else if (r.esito === "config") avviso("Collegamento al cloud non configurato.", "Vai alla home", Dati.riaccedi);
    else if (D.length) piede("Senza connessione: questa è l’ultima copia salvata.");
    else if (r.esito === "vuoto") avviso("Nel cloud non c’è ancora nessun audiolibro: controlla la copia notturna da Notion.", "Riprova", aggiorna);
    else avviso("Non riesco a raggiungere la libreria. Controlla la connessione.", "Riprova", aggiorna);
    if (!D.length) $("attesa").hidden = true;
  }
  $("pannello").addEventListener("close", () => { if (inAttesa) { const a = inAttesa; inAttesa = null; ricevi(a); } });

  $("prec").innerHTML = ic("sx"); $("succ").innerHTML = ic("dx"); $("p-indietro").innerHTML = ic("sx"); $("p-chiudi").innerHTML = ic("x");
  ricerca(false);
  VISTE.forEach(([k]) => { $(k).hidden = true; });

  leggiPreferiti(Dati.preferiti.elenco());
  (async () => {
    const [a] = await Promise.all([Dati.locale(), Dati.letture.locale()]);
    if (a) ricevi(a);
    await aggiorna();
    let ultimo = Date.now();   // riaperta dopo un'ora o più: ricontrolla
    document.addEventListener("visibilitychange", () => { if (!document.hidden && Date.now() - ultimo > 36e5) { ultimo = Date.now(); aggiorna(); } });
  })();
  if ("serviceWorker" in navigator && location.protocol !== "file:" && document.querySelector('link[rel="manifest"]'))
    navigator.serviceWorker.register("./service-worker.js").catch(e => console.warn("Service worker non registrato", e));
})();
