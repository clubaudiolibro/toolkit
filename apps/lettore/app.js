/* Lettore ePub — schermate. L'impaginazione è di foliate-js (cartella foliate/, copia fissa non modificata). */
import { makeBook } from './foliate/view.js';
import { Overlayer } from './foliate/overlayer.js';
import { ZipReader, BlobReader, TextWriter, configure } from './foliate/vendor/zip.js';
import { creaRicerca } from './cerca.js';
import * as Dati from './dati.js';

const $ = id => document.getElementById(id);
const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
function el(tag, classe, testo) { const n = document.createElement(tag); if (classe) n.className = classe; if (testo != null) n.textContent = testo; return n; }
const CESTINO = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>';
const perc = x => Math.round((x || 0) * 100) + '%';

let tMsg;
function messaggio(t) { $('messaggio').textContent = t; $('messaggio').classList.add('on'); clearTimeout(tMsg); tMsg = setTimeout(() => $('messaggio').classList.remove('on'), 3800); }
const SPIEGA = {
  accesso: 'Accesso scaduto: torna alla Toolbox ed entra di nuovo.',
  rete: 'La connessione non risponde. Riprova tra poco.',
  preparare: 'Manca la preparazione iniziale: esegui una volta supabase/lettore.sql nel SQL Editor di Supabase, poi ricarica questa pagina.'
};
const spiega = e => SPIEGA[e.tipo] || e.message || 'errore sconosciuto';
function avviso(t) { $('avviso').textContent = t || ''; $('avviso').hidden = !t; }

/* =============== libri in lettura =============== */
let libri = [], pronto = false;

function disegnaLibri() {
  $('elenco').replaceChildren(...libri.map(l => {
    const li = el('li'), apri = el('button', 'apri'), dati = el('span', 'dati'), barra = el('span', 'barra'), via = el('button', 'via');
    let cop;
    if (l.copertina) { cop = el('img', 'cop'); cop.src = l.copertina; cop.alt = ''; } else cop = el('span', 'cop');
    const pieno = el('i'); pieno.style.width = perc(l.percentuale); barra.append(pieno);
    dati.append(el('strong', '', l.titolo), el('small', '', l.autore), barra, el('small', '', l.posizione ? 'Letto il ' + perc(l.percentuale) : 'Da iniziare'));
    apri.type = via.type = 'button';
    apri.append(cop, dati);
    apri.onclick = () => { location.hash = l.id; };
    via.innerHTML = CESTINO; via.title = 'Elimina'; via.setAttribute('aria-label', 'Elimina ' + l.titolo);
    via.onclick = () => eliminaLibro(l);
    li.append(apri, via);
    return li;
  }));
}

function conferma(titolo, testo) {
  $('c-titolo').textContent = titolo; $('c-testo').textContent = testo;
  const d = $('conferma'); d.returnValue = ''; d.showModal();
  return new Promise(ok => {
    d.onclose = () => ok(d.returnValue === 'si');
    $('c-si').onclick = () => d.close('si'); $('c-no').onclick = () => d.close('');
  });
}
async function eliminaLibro(l) {
  if (!await conferma('Eliminare «' + l.titolo + '»?', 'Spariscono il file, i segnalibri e il punto di lettura. Le citazioni evidenziate restano nell\'archivio delle Citazioni.')) return;
  try { await Dati.elimina(l); libri = libri.filter(x => x !== l); disegnaLibri(); messaggio('Libro eliminato'); }
  catch (e) { messaggio('Non eliminato. ' + spiega(e)); }
}

/* ---------- aggiunta ---------- */
const testoDi = x => !x ? '' : typeof x === 'string' ? x : String(Object.values(x)[0] || '');
const autoriDi = a => [a].flat().filter(Boolean).map(x => typeof x === 'string' ? x : testoDi(x.name)).filter(Boolean).join(', ');

/** Un ePub con DRM ha i capitoli cifrati (AES); i soli font mascherati invece vanno bene. */
async function conDRM(file) {
  configure({ useWebWorkers: false });
  const zip = new ZipReader(new BlobReader(file));
  const f = (await zip.getEntries()).find(x => x.filename === 'META-INF/encryption.xml');
  return !!f && /xmlenc#(aes|kw-aes)/i.test(await f.getData(new TextWriter()));
}
async function miniatura(blob) {
  if (!blob) return null;
  try {
    const url = URL.createObjectURL(blob), img = new Image();
    img.src = url; await img.decode();
    const c = document.createElement('canvas'); c.width = 200; c.height = Math.min(400, Math.round(200 * img.naturalHeight / img.naturalWidth));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url);
    return c.toDataURL('image/webp', .8);
  } catch (e) { return null; }
}
async function aggiungi(file) {
  if (!file || !pronto || $('aggiungi').disabled) return;
  if (!/\.epub$/i.test(file.name)) return messaggio('Serve un file .epub');
  if (file.size > 50 * 1024 * 1024) return messaggio('Il file supera i 50 MB');
  $('aggiungi').disabled = true; $('agg-titolo').textContent = 'Carico «' + file.name + '»…';
  try {
    let libro;
    try {
      if (await conDRM(file)) { messaggio('Questo ePub è protetto da DRM: non si può aprire qui'); return; }
      libro = await makeBook(file);
    } catch (e) { console.warn(e); messaggio('Il file non si apre: sembra danneggiato o non è un vero ePub'); return; }
    const m = libro.metadata || {}, titolo = testoDi(m.title).trim() || file.name.replace(/(\.kepub)?\.epub$/i, '');
    if (libri.some(l => l.titolo === titolo && l.peso === file.size)) { messaggio('Questo libro è già in lettura'); return; }
    const copertina = await miniatura(await Promise.resolve(libro.getCover?.()).catch(() => null));
    libro.destroy?.();
    libri.unshift(await Dati.carica(file, { titolo, autore: autoriDi(m.author), copertina }));
    disegnaLibri();
  } catch (e) { messaggio('Non caricato. ' + spiega(e)); }
  finally { $('aggiungi').disabled = false; $('agg-titolo').textContent = 'Aggiungi un ePub'; $('file').value = ''; }
}
$('aggiungi').onclick = () => $('file').click();
$('file').onchange = e => aggiungi(e.target.files[0]);
addEventListener('dragover', e => { e.preventDefault(); document.body.classList.add('trascina'); });
addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('trascina'); });
addEventListener('drop', e => { e.preventDefault(); document.body.classList.remove('trascina'); if ($('lettura').hidden) aggiungi(e.dataTransfer.files[0]); });

/* =============== aspetto della pagina =============== */
const STILI = {
  bianco: { nome: 'Bianco', pag: '#ffffff', ink: '#1c2430' },
  sporco: { nome: 'Bianco sporco', pag: '#f8f4ea', ink: '#2b2820' },
  seppia: { nome: 'Seppia', pag: '#efdfc2', ink: '#40301c' },
  grigio: { nome: 'Grigio', pag: '#d8dbdf', ink: '#22262c' },
  scuro: { nome: 'Scuro', pag: '#1a1e23', ink: '#cdd2d8', scuro: true }
};
let stile = STILI[ls.get('lettore.stile')] ? ls.get('lettore.stile') : ToolkitTheme.get() === 'dark' ? 'scuro' : 'bianco';
let misura = Math.min(200, Math.max(70, Number(ls.get('lettore.misura')) || 110));

function cssPagina() {
  const s = STILI[stile];
  return `@namespace epub "http://www.idpf.org/2007/ops";
html{font-size:${misura}%!important;background:${s.pag}!important;color:${s.ink}!important;color-scheme:${s.scuro ? 'dark' : 'light'}}
body{color:${s.ink}!important}
body,body *:not(img,svg,svg *,image,video){background-color:transparent!important}
${s.scuro ? `body *:not(svg,svg *){color:inherit!important}a:any-link{color:#8fb8ff!important}` : ''}
p,li,blockquote,dd{line-height:1.55}
pre{white-space:pre-wrap!important}
::selection{background:rgba(59,111,209,.3)}`;
}
function applicaAspetto() {
  const s = STILI[stile], r = $('lettura').style;
  r.setProperty('--pag', s.pag); r.setProperty('--ink', s.ink);
  r.setProperty('--ev-op', s.scuro ? '.35' : '.55'); r.setProperty('--ev-fusione', s.scuro ? 'normal' : 'multiply');
  $('misura').textContent = misura + '%';
  $('meno').disabled = misura <= 70; $('piu').disabled = misura >= 200;
  for (const b of $('stili').children) b.setAttribute('aria-pressed', String(b.dataset.stile === stile));
  vista?.renderer?.setStyles?.(cssPagina());
}
for (const [k, s] of Object.entries(STILI)) {
  const b = el('button'), i = el('i', '', 'Aa');
  b.type = 'button'; b.dataset.stile = k; i.style.background = s.pag; i.style.color = s.ink;
  b.append(i, s.nome);
  b.onclick = () => { stile = k; ls.set('lettore.stile', k); applicaAspetto(); };
  $('stili').append(b);
}
const cambiaMisura = d => { misura = Math.min(200, Math.max(70, misura + d)); ls.set('lettore.misura', misura); applicaAspetto(); };
$('meno').onclick = () => cambiaMisura(-10); $('piu').onclick = () => cambiaMisura(10);

/* =============== lettura =============== */
let vista = null, libro = null, giro = 0, scelta = null;   // giro: annulla un'apertura superata da un'altra

function chiudiFogli() { for (const [f, b] of [['aspetto', 'apri-aspetto'], ['segni', 'apri-segni'], ['cerca', 'apri-cerca']]) { $(f).hidden = true; $(b).setAttribute('aria-expanded', 'false'); } }
function nascondiAzione() { $('azione').hidden = true; scelta = null; }
function mostraFoglio(f, b) { const apri = $(f).hidden; chiudiFogli(); nascondiAzione(); $(f).hidden = !apri; $(b).setAttribute('aria-expanded', String(apri)); }
$('apri-aspetto').onclick = () => mostraFoglio('aspetto', 'apri-aspetto');
$('apri-segni').onclick = () => { if (!vista) return; disegnaSegni(); mostraFoglio('segni', 'apri-segni'); $('l-indice').querySelector('[aria-current]')?.scrollIntoView({ block: 'center' }); };
$('apri-cerca').onclick = () => { if (!vista) return; mostraFoglio('cerca', 'apri-cerca'); if (!$('cerca').hidden) $('q').select(); };
for (const b of $('schede').children) b.onclick = () => {
  for (const x of $('schede').children) { x.setAttribute('aria-pressed', String(x === b)); $('l-' + x.dataset.lista).hidden = x !== b; }
};

function smonta() {
  if (vista) { try { vista.close(); vista.book?.destroy?.(); } catch (e) { console.warn(e); } vista.remove(); }
  vista = libro = riguarda = controlla = inizio = null; precedente = ''; azzeraRicerca(); chiudiFogli(); nascondiAzione();
}
async function apri(l) {
  const mio = ++giro;
  smonta();
  $('libri').hidden = true; $('lettura').hidden = false; $('carico').hidden = false; $('carico').textContent = 'Apro il libro…';
  $('titolo').textContent = document.title = l.titolo;
  $('capitolo').textContent = $('percento').textContent = ''; $('indietro').hidden = true; $('segna').setAttribute('aria-pressed', 'false');
  applicaAspetto();
  try {
    const file = await Dati.scarica(l);
    if (mio !== giro) return;
    const v = document.createElement('foliate-view');
    $('libro').replaceChildren(v);
    await v.open(file);
    if (mio !== giro) { v.close(); return; }
    vista = v; libro = l; ricerca = creaRicerca(v);
    v.addEventListener('load', e => preparaCapitolo(e.detail.doc, e.detail.index));
    v.addEventListener('relocate', e => spostato(e.detail));
    v.addEventListener('create-overlay', e => { for (const ev of l.evidenziazioni) if (Math.floor(ev.ordine) === e.detail.index) v.addAnnotation({ value: ev.cfi }); if (trovato?.indice === e.detail.index) segnaTrovato(); });
    v.addEventListener('draw-annotation', e => e.detail.annotation.cerca ? e.detail.draw(Overlayer.outline, { color: '#3b6fd1' }) : e.detail.draw(Overlayer.highlight, { color: '#ffd23f' }));
    v.addEventListener('show-annotation', e => l.evidenziazioni.some(x => x.cfi === e.detail.value) && mostraAzione('Togli evidenziazione', e.detail.range, () => togliEvidenziazione(e.detail.value)));
    v.addEventListener('link', saltato);
    v.renderer.setAttribute('max-inline-size', '680px'); v.renderer.setAttribute('margin', '24px');
    v.renderer.setStyles?.(cssPagina());
    separaGesti(v); if (!v.isFixedLayout) tieniFerma(v.renderer);
    await v.init({ lastLocation: l.posizione || null, showTextStart: false });
    if (mio !== giro) return;
    $('carico').hidden = true;
    citazioniInAttesa();
  } catch (e) {
    console.warn(e);
    if (mio === giro) { $('carico').hidden = false; $('carico').textContent = 'Il libro non si apre. ' + spiega(e); }
  }
}
function chiudi() {
  giro++; smonta();
  $('lettura').hidden = true; $('libri').hidden = false; document.title = 'Lettore ePub';
  Dati.svuotaAttese();
  disegnaLibri();
}
$('chiudi').onclick = () => { location.hash = ''; };

/* ---------- posizione ---------- */
let precedente = '', riguarda = null, controlla = null;   // riguarda: ripropone «Evidenzia» se dopo il cambio pagina c'è ancora una selezione
setInterval(() => controlla?.(), 500);   // rete di sicurezza: alcuni browser Android non avvisano quando si seleziona
function spostato(d) {
  if (!libro) return;
  // al rilascio del dito foliate riallinea la pagina anche se non è cambiata: il pulsante deve restare
  if (d.cfi !== precedente) { inizio = null; nascondiAzione(); riguarda?.(); }
  $('capitolo').textContent = d.tocItem?.label?.trim() || '';
  $('percento').textContent = perc(d.fraction);
  if (d.cfi && d.cfi !== precedente) {
    precedente = d.cfi;
    Object.assign(libro, { posizione: d.cfi, percentuale: d.fraction || 0, letto_il: new Date().toISOString() });
    Dati.salva(libro.id, { posizione: libro.posizione, percentuale: libro.percentuale, letto_il: libro.letto_il });
  }
  $('segna').setAttribute('aria-pressed', String(qui().length > 0));
}
let passi = 0;   // «Torna dov'eri» compare dopo un salto e se ne va quando si riprende a leggere da lì
function saltato() { passi = 0; $('indietro').hidden = false; }
function salta(dove) { chiudiFogli(); saltato(); return vista.goTo(dove); }
const gira = avanti => { chiudiFogli(); if (++passi > 4) $('indietro').hidden = true; return avanti ? vista?.goRight() : vista?.goLeft(); };
$('prima').onclick = () => gira(false); $('dopo').onclick = () => gira(true);
$('indietro').onclick = () => { vista?.history.back(); $('indietro').hidden = !vista?.history.canGoBack; };

function tasto(e) {
  if ($('lettura').hidden) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f' && vista) { e.preventDefault(); if ($('cerca').hidden) $('apri-cerca').click(); else $('q').select(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'Escape') { chiudiFogli(); nascondiAzione(); return; }
  if (e.target.closest?.('input')) return;
  const suPulsante = e.target.closest?.('button') && e.key === ' ';
  if (e.shiftKey && e.key !== ' ' || suPulsante) return;   // Maiusc+frecce serve a selezionare
  if (['ArrowRight', 'ArrowDown', 'PageDown'].includes(e.key) || (e.key === ' ' && !e.shiftKey)) { e.preventDefault(); gira(true); }
  else if (['ArrowLeft', 'ArrowUp', 'PageUp', ' '].includes(e.key)) { e.preventDefault(); gira(false); }
}
addEventListener('keydown', tasto);
let ultimaRotella = 0;
function rotella(e) {
  if (e.ctrlKey || vista?.isFixedLayout) return;
  const ora = Date.now(), d = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
  if (Math.abs(d) < 8 || ora - ultimaRotella < 350) return;
  ultimaRotella = ora; gira(d > 0);
}
$('pagina').addEventListener('wheel', rotella, { passive: true });

/* ---------- segnalibri ---------- */
/** Segnalibri il cui punto cade nella pagina mostrata. */
function qui() {
  const pag = vista?.lastLocation?.range, c = vista?.renderer?.getContents?.()[0];
  if (!c?.doc) return [];
  return libro.segnalibri.filter(b => {
    try {
      const r = vista.resolveCFI(b.cfi);
      if (r.index !== c.index) return false;
      if (!pag) return true;                        // pagine a impaginazione fissa: un capitolo = una pagina
      const p = r.anchor(c.doc);
      return p.compareBoundaryPoints(Range.START_TO_START, pag) >= 0 && p.compareBoundaryPoints(Range.END_TO_START, pag) < 0;
    } catch (e) { return false; }
  });
}
function salvaSegnalibri() { Dati.salva(libro.id, { segnalibri: libro.segnalibri }); $('segna').setAttribute('aria-pressed', String(qui().length > 0)); }
$('segna').onclick = () => {
  const l = vista?.lastLocation; if (!l) return;
  const ora = qui();
  if (ora.length) libro.segnalibri = libro.segnalibri.filter(b => !ora.includes(b));
  else libro.segnalibri = [...libro.segnalibri, { cfi: l.cfi, testo: inizioPagina(l.range), capitolo: l.tocItem?.label?.trim() || '', p: l.fraction || 0 }].sort((a, b) => a.p - b.p);
  salvaSegnalibri();
  if (!$('segni').hidden) disegnaSegni();
};

/* ---------- evidenziazioni ---------- */
const pulisci = s => String(s || '').replace(/\u00ad/g, '').replace(/\s+/g, ' ').trim();
function testoRange(range) {
  if (!range) return '';
  const pezzo = range.cloneContents();
  pezzo.querySelectorAll('p,h1,h2,h3,h4,h5,h6,li,div,br').forEach(n => n.after(' '));
  return pulisci(pezzo.textContent);
}
const inizioPagina = range => testoRange(range).slice(0, 120);
/** Testo della selezione: tra un paragrafo e l'altro serve uno spazio, che Range.toString() non mette. */
function testoSelezione(doc, range) {
  const sel = doc.getSelection();
  return pulisci(sel && !sel.isCollapsed ? sel.toString() : range.toString());
}
let dito = matchMedia('(hover: none) and (pointer: coarse)').matches;   // poi vale l'ultimo tocco o clic
function preparaCapitolo(doc, index) {
  let tSel;
  const selezione = () => { const sel = doc.getSelection(); return sel && !sel.isCollapsed && sel.rangeCount ? sel : null; };
  const proponi = () => {
    const sel = vista && selezione();
    if (!sel) return;
    let range = sel.getRangeAt(0).cloneRange(), testo;
    if (dito && !vista.isFixedLayout) { range = nellaPagina(range); testo = testoRange(range); } else testo = testoSelezione(doc, range);
    if (!testo) return;
    mostraAzione('Evidenzia', range, () => evidenzia(doc, index, range, testo), true);
    $('continua').hidden = !(dito && finoInFondo(range));
    seguito = () => continua(doc, range);
  };
  const guarda = () => setTimeout(proponi, 10);
  riguarda = () => { if (dito) guarda(); };
  controlla = () => { if (dito && ($('azione').hidden || daSelezione) && !document.querySelector('.foglio:not([hidden])') && selezione()) proponi(); };
  doc.addEventListener('pointerdown', e => { dito = e.pointerType !== 'mouse'; chiudiFogli(); nascondiAzione(); });
  doc.addEventListener('pointerup', guarda);
  doc.addEventListener('touchend', guarda);
  // Col dito, pressione lunga e maniglie non mandano pointerup né touchend: l'unico segnale sicuro è selectionchange.
  // Fermandolo qui, foliate non gira pagina da solo quando la selezione arriva al bordo: per proseguire c'è «Continua».
  doc.addEventListener('selectionchange', e => {
    if (!dito) return;
    e.stopImmediatePropagation();
    clearTimeout(tSel);
    tSel = setTimeout(() => { if (selezione()) proponi(); else if (daSelezione) nascondiAzione(); }, 250);
  }, true);
  separaGesti(doc);
  doc.addEventListener('keyup', e => { if (e.key.startsWith('Arrow') || e.key === 'Shift') guarda(); });
  doc.addEventListener('keydown', tasto);
  doc.addEventListener('wheel', rotella, { passive: true });
}

/* ---------- dito: scorrere o selezionare ----------
   Gira pagina solo un gesto rapido e orizzontale, e mai mentre c'è del testo selezionato. */
const staSelezionando = () => { const s = vista?.renderer?.getContents?.()[0]?.doc?.getSelection(); return !!s && !s.isCollapsed; };
let scorre = null;   // null: gesto ancora da capire; true: scorrimento; false: tutt'altro
function separaGesti(dove) {
  let x, y, t;
  dove.addEventListener('touchstart', e => { if (e.touches.length > 1) return; ({ screenX: x, screenY: y } = e.touches[0]); t = e.timeStamp; scorre = staSelezionando() ? false : null; }, { capture: true, passive: true });
  dove.addEventListener('touchmove', e => {
    if (e.touches.length > 1 || vista?.isFixedLayout) return;
    if (scorre === null) {
      const dx = Math.abs(e.touches[0].screenX - x), dy = Math.abs(e.touches[0].screenY - y);
      if (e.timeStamp - t > 300) scorre = false;            // dito fermo prima di muoversi: vuole selezionare
      else if (Math.max(dx, dy) >= 10) scorre = dx > dy * 1.2;
    }
    if (staSelezionando()) scorre = false;
    if (!scorre) e.stopImmediatePropagation();
  }, { capture: true, passive: true });
}
/** Trascinando le maniglie verso il bordo il browser sposta da solo il testo: lo si rimette alla pagina giusta. */
function tieniFerma(r) {
  let fermo = null;
  r.addEventListener('relocate', () => { fermo = r.start; });
  r.addEventListener('scroll', () => {
    if (!dito || fermo === null || scorre || !staSelezionando()) return;
    const d = (fermo - r.start) * (vista.book?.dir === 'rtl' ? -1 : 1);
    if (Math.abs(d) > 1) r.scrollBy(d, d);
  });
}

/* ---------- dito: citazioni a cavallo di due pagine ---------- */
let inizio = null, seguito = null;   // inizio: dove comincia una citazione che prosegue nella pagina dopo
/** Taglia la selezione a ciò che si vede (il dito può prendere testo della pagina accanto) e la unisce all'eventuale inizio nella pagina prima. */
function nellaPagina(range) {
  const pag = vista.lastLocation?.range, doc = range.startContainer.ownerDocument;
  if (pag && pag.startContainer.ownerDocument === doc) {
    if (range.compareBoundaryPoints(Range.START_TO_START, pag) < 0) range.setStart(pag.startContainer, pag.startOffset);
    if (range.compareBoundaryPoints(Range.END_TO_END, pag) > 0) range.setEnd(pag.endContainer, pag.endOffset);
  }
  if (inizio?.startContainer.ownerDocument === doc) range.setStart(inizio.startContainer, inizio.startOffset);
  return range;
}
/** La selezione arriva all'ultima parola della pagina, e il capitolo prosegue? */
function finoInFondo(range) {
  const pag = vista.lastLocation?.range, r = vista.renderer;
  if (!pag || pag.endContainer.ownerDocument !== range.endContainer.ownerDocument || !(r.page < r.pages - 2)) return false;
  const resto = pag.cloneRange(); resto.setStart(range.endContainer, range.endOffset);
  return !/[\p{L}\p{N}]/u.test(resto.toString());
}
async function continua(doc, range) {
  doc.getSelection().removeAllRanges();
  await vista.next();
  inizio = range;
  messaggio('Ora seleziona fin dove arriva la citazione');
}

let daSelezione = false;
/** Col dito il pulsante sta in basso al centro, perché vicino al testo c'è già il menu Copia/Condividi del telefono. */
function mostraAzione(etichetta, range, fai, selezionando = false) {
  const cornice = range.startContainer.ownerDocument.defaultView.frameElement.getBoundingClientRect(), area = $('pagina').getBoundingClientRect();
  const visibili = [...range.getClientRects()].filter(r => r.width && cornice.left + r.right > area.left && cornice.left + r.left < area.right);
  const r = visibili[0]; if (!r) return;
  const a = $('azione'), b = a.firstElementChild;
  $('continua').hidden = true;
  if (b.textContent !== etichetta) b.textContent = etichetta; scelta = fai; a.hidden = false; a.classList.toggle('basso', dito); daSelezione = selezionando;
  if (dito) { a.style.top = a.style.left = ''; return; }
  const alto = cornice.top + r.top - 54;
  a.style.top = (alto > 56 ? alto : cornice.top + visibili[visibili.length - 1].bottom + 10) + 'px';
  const meta = a.offsetWidth / 2 + 8;
  a.style.left = Math.min(innerWidth - meta, Math.max(meta, cornice.left + r.left + r.width / 2)) + 'px';
}
$('azione').addEventListener('pointerdown', e => e.preventDefault());   // toccare il pulsante non deve annullare la selezione
$('azione').firstElementChild.onclick = () => { const f = scelta; nascondiAzione(); f?.(); };
$('continua').onclick = () => { const f = seguito; nascondiAzione(); f?.(); };

const salvaEvidenziazioni = l => Dati.salva(l.id, { evidenziazioni: l.evidenziazioni });
async function evidenzia(doc, index, range, testo) {
  const l = libro, v = vista, cfi = v.getCFI(index, range);
  inizio = null;
  doc.getSelection().removeAllRanges();
  if (l.evidenziazioni.some(x => x.cfi === cfi)) return;
  // posizione nel libro, come per il Kobo: numero del capitolo + quanto si è avanti nel capitolo
  const prima = doc.createRange(); prima.setStart(doc.body, 0); prima.setEnd(range.startContainer, range.startOffset);
  const ordine = index + Math.min(.999999, prima.toString().length / (doc.body.textContent.length || 1));
  const breve = Dati.troppoBreve(testo);
  const ev = { cfi, testo, ordine, il: new Date().toISOString(), stato: breve ? 'breve' : 'attesa', cit: null };
  l.evidenziazioni = [...l.evidenziazioni, ev].sort((a, b) => a.ordine - b.ordine);
  salvaEvidenziazioni(l);
  v.addAnnotation({ value: cfi });
  if (breve) messaggio('Evidenziata. Meno di 3 parole: non va nelle Citazioni');
  else messaggio(await manda(l, ev));
}
/** Manda un'evidenziazione alle Citazioni; se non riesce resta «attesa» e si riprova alla prossima apertura del libro. */
async function manda(l, ev) {
  if (ev.invio) return '';
  Object.defineProperty(ev, 'invio', { value: true, configurable: true });   // non finisce nei dati salvati
  try {
    const { cit } = await Dati.aggiungiCitazione(l, ev);
    if (!l.evidenziazioni.includes(ev)) { if (cit) await Dati.togliCitazione(cit); return 'Evidenziazione tolta'; }   // tolta mentre partiva
    ev.cit = cit; ev.stato = cit ? 'ok' : 'doppione';
    salvaEvidenziazioni(l);
    return cit ? 'Aggiunta alle Citazioni' : 'Evidenziata. Era già nelle Citazioni';
  } catch (e) { console.warn(e); return 'Evidenziata. Andrà nelle Citazioni alla prossima apertura del libro'; }
  finally { delete ev.invio; }
}
async function citazioniInAttesa() { const l = libro; for (const ev of l.evidenziazioni.filter(x => x.stato === 'attesa')) await manda(l, ev); }
async function togliEvidenziazione(cfi) {
  const l = libro, ev = l.evidenziazioni.find(x => x.cfi === cfi); if (!ev) return;
  l.evidenziazioni = l.evidenziazioni.filter(x => x !== ev);
  salvaEvidenziazioni(l);
  vista.deleteAnnotation({ value: cfi });
  if (!$('segni').hidden) disegnaSegni();
  if (!ev.cit) return messaggio('Evidenziazione tolta');
  try { messaggio(await Dati.togliCitazione(ev.cit) ? 'Tolta anche dalle Citazioni' : 'Evidenziazione tolta. La citazione resta nell\'archivio'); }
  catch (e) { messaggio('Evidenziazione tolta, ma la citazione è rimasta nell\'archivio. ' + spiega(e)); }
}

/* ---------- indice ---------- */
function disegnaIndice() {
  const righe = [], qui = vista.lastLocation?.tocItem;
  const scorri = (voci, livello) => { for (const v of voci || []) {
    const li = el('li'), b = el('button', 'vai', v.label?.trim() || 'Senza titolo');
    b.type = 'button'; b.style.setProperty('--livello', livello);
    if (v.href) b.onclick = () => salta(v.href); else b.disabled = true;
    if (qui && v.id === qui.id) b.setAttribute('aria-current', 'true');
    li.append(b); righe.push(li); scorri(v.subitems, livello + 1);
  } };
  scorri(vista.book.toc, 0);
  $('l-indice').replaceChildren(...(righe.length ? righe : [el('li', 'niente', 'Questo ePub non ha un indice dei capitoli.')]));
}

/* ---------- ricerca ---------- */
let ricerca = null, trovato = null, giroRicerca = 0, tRicerca;
const MASSIMO = 300;
const segnaTrovato = togli => { if (trovato && vista && !libro.evidenziazioni.some(x => x.cfi === trovato.cfi)) vista.addAnnotation({ value: trovato.cfi, cerca: true }, togli); };
function scordaTrovato() { segnaTrovato(true); trovato = null; $('risultati').querySelector('[aria-current]')?.removeAttribute('aria-current'); }
function azzeraRicerca() { giroRicerca++; clearTimeout(tRicerca); ricerca = trovato = null; $('q').value = $('esito').textContent = ''; $('risultati').replaceChildren(); }
async function cerca() {
  const mio = ++giroRicerca, frase = $('q').value.trim();
  clearTimeout(tRicerca); scordaTrovato(); $('risultati').replaceChildren(); $('esito').textContent = '';
  if (!ricerca || frase.length < 2) return;
  $('esito').textContent = 'Cerco…';
  let n = 0;
  try {
    for await (const r of ricerca(frase)) {
      if (mio !== giroRicerca) return;
      if (n === MASSIMO) { $('esito').textContent = 'Più di ' + MASSIMO + ' risultati: ecco i primi. Prova una frase più precisa.'; return; }
      const li = el('li'), b = el('button', 'vai'), t = el('span');
      b.type = 'button'; t.append(r.pre, el('mark', '', r.trovato), r.post); b.append(el('small', '', r.capitolo), t);
      b.onclick = () => { scordaTrovato(); trovato = r; b.setAttribute('aria-current', 'true'); salta(r.cfi).then(() => { if (trovato === r) segnaTrovato(); }); };
      li.append(b); $('risultati').append(li);
      $('esito').textContent = 'Cerco… ' + ++n;
    }
    if (mio === giroRicerca) $('esito').textContent = !n ? 'Nessun risultato.' : n === 1 ? '1 risultato' : n + ' risultati';
  } catch (e) { console.warn(e); if (mio === giroRicerca) $('esito').textContent = 'La ricerca si è interrotta. Riprova.'; }
}
$('q').oninput = () => { giroRicerca++; clearTimeout(tRicerca); tRicerca = setTimeout(cerca, 350); };
$('q').onkeydown = e => { if (e.key === 'Enter') cerca(); };

function disegnaSegni() {
  disegnaIndice();
  const riga = (x, sopra, testo, togli) => {
    const li = el('li'), vai = el('button', 'vai'), via = el('button', 'via');
    vai.type = via.type = 'button';
    vai.append(el('small', '', sopra), el('span', '', testo));
    vai.onclick = () => salta(x.cfi);
    via.innerHTML = CESTINO; via.title = 'Togli'; via.setAttribute('aria-label', 'Togli: ' + testo.slice(0, 40)); via.onclick = togli;
    li.append(vai, via); return li;
  };
  const metti = (id, righe, vuoto) => $(id).replaceChildren(...(righe.length ? righe : [el('li', 'niente', vuoto)]));
  metti('l-segnalibri', libro.segnalibri.map(b => riga(b, [b.capitolo, perc(b.p)].filter(Boolean).join(', '), b.testo || 'Pagina', () => {
    libro.segnalibri = libro.segnalibri.filter(x => x !== b); salvaSegnalibri(); disegnaSegni();
  })), 'Nessun segnalibro.');
  const STATO = { ok: 'Nelle Citazioni', doppione: 'Era già nelle Citazioni', breve: 'Solo qui, troppo breve', attesa: 'In attesa di andare nelle Citazioni' };
  metti('l-evidenziazioni', libro.evidenziazioni.map(ev => riga(ev, STATO[ev.stato] || '', ev.testo, () => togliEvidenziazione(ev.cfi))), 'Seleziona una frase nel testo per evidenziarla.');
}

/* =============== avvio =============== */
function vaiA() {
  const l = libri.find(x => x.id === location.hash.slice(1));
  if (l) { if (l !== libro) apri(l); } else if (!$('lettura').hidden) chiudi();
}
addEventListener('hashchange', () => { if (pronto) vaiA(); });
(async () => {
  try { await Dati.collega(); libri = await Dati.elenco(); pronto = true; disegnaLibri(); vaiA(); }
  catch (e) { console.warn(e); avviso(spiega(e)); }
  $('aggiungi').disabled = !pronto;
})();
