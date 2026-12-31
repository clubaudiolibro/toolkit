/* Lettore ePub — schermate. L'impaginazione è di foliate-js (cartella foliate/, copia fissa non modificata). */
import { makeBook } from './foliate/view.js';
import { Overlayer } from './foliate/overlayer.js';
import { collapse } from './foliate/epubcfi.js';
import { ZipReader, BlobReader, TextWriter, configure } from './foliate/vendor/zip.js';
import { creaRicerca } from './cerca.js?v=1.8';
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
html.tk-dito,html.tk-dito *{-webkit-user-select:none!important;user-select:none!important;-webkit-touch-callout:none!important}
::selection{background:rgba(59,111,209,.3)}`;
}
function applicaAspetto() {
  const s = STILI[stile], r = $('lettura').style;
  r.setProperty('--pag', s.pag); r.setProperty('--ink', s.ink);
  r.setProperty('--ev-op', s.scuro ? '.35' : '.55'); r.setProperty('--ev-fusione', s.scuro ? 'normal' : 'multiply');
  $('misura').textContent = misura + '%';
  $('meno').disabled = misura <= 70; $('piu').disabled = misura >= 200;
  for (const b of $('stili').children) b.setAttribute('aria-pressed', String(b.dataset.stile === stile));
  togliScelta();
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
  togliScelta(); vista = libro = inizio = null; precedente = ''; azzeraRicerca(); chiudiFogli(); nascondiAzione();
}
/** Corregge come foliate ritrova un punto del libro (posizione, segnalibri, evidenziazioni, ricerca).
    1. Se l'ePub dichiara un capitolo che nel file non c'è (spesso la copertina), foliate lo toglie dai capitoli ma continua a
       contarlo quando ritrova un punto: si finiva nel capitolo dopo. Qui il numero torna quello giusto.
    2. Se il punto non combacia con il testo, basta il suo inizio. */
function correggiPunti(book) {
  const risolvi = book.resolveCFI?.bind(book); if (!risolvi) return;
  let n = 0;
  const capitolo = book.resources?.spine?.map(x => book.resources.getItemByID(x.idref) ? n++ : -1);
  book.resolveCFI = cfi => {
    const r = risolvi(cfi);
    return { ...r, index: capitolo?.[r.index] ?? r.index, anchor: doc => {
      try { return r.anchor(doc); } catch (e) {
        console.warn(e);
        const p = risolvi(collapse(cfi)).anchor(doc), n = p.startContainer;
        if (n.nodeType === 3) p.setEnd(n, Math.min(n.length, p.startOffset + 20));   // qualche lettera: un punto vuoto a inizio pagina finirebbe in quella prima
        return p;
      }
    } };
  };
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
    correggiPunti(v.book);
    vista = v; libro = l; aprendo = true; ricerca = creaRicerca(v);
    v.addEventListener('load', e => preparaCapitolo(e.detail.doc, e.detail.index));
    v.addEventListener('relocate', e => spostato(e.detail));
    v.addEventListener('create-overlay', e => { for (const ev of l.evidenziazioni) if (Math.floor(ev.ordine) === e.detail.index) v.addAnnotation({ value: ev.cfi }); if (trovato?.indice === e.detail.index) segnaTrovato(); });
    v.addEventListener('draw-annotation', e => e.detail.annotation.cerca ? e.detail.draw(Overlayer.outline, { color: '#3b6fd1' }) : e.detail.draw(Overlayer.highlight, { color: '#ffd23f' }));
    v.addEventListener('show-annotation', e => l.evidenziazioni.some(x => x.cfi === e.detail.value) && mostraAzione('Togli evidenziazione', e.detail.range, () => togliEvidenziazione(e.detail.value)));
    v.addEventListener('link', saltato);
    v.renderer.setAttribute('max-inline-size', '680px'); v.renderer.setAttribute('margin', '24px');
    v.renderer.setStyles?.(cssPagina());
    gestiDito(v);
    try { await v.init({ lastLocation: l.posizione || null, showTextStart: false }); }
    catch (e) { if (mio !== giro) return; console.warn(e); await v.goToFraction(Math.min(.9999, l.percentuale || 0)); }   // punto perso: si riparte dalla percentuale
    if (mio !== giro) return;
    aprendo = false; if (v.lastLocation) spostato(v.lastLocation);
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
let precedente = '', aprendo = false;   // aprendo: foliate passa dall'inizio del capitolo, che non va salvato come punto di lettura
function spostato(d) {
  if (!libro) return;
  // al rilascio del dito foliate riallinea la pagina anche se non è cambiata: il pulsante deve restare
  if (d.cfi !== precedente) { inizio = null; togliScelta(); nascondiAzione(); }
  $('capitolo').textContent = d.tocItem?.label?.trim() || '';
  $('percento').textContent = perc(d.fraction);
  if (!aprendo && d.cfi && d.cfi !== precedente) {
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
  if (e.key === 'Escape') { chiudiFogli(); togliScelta(); nascondiAzione(); return; }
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
$('pagina').addEventListener('click', e => { if (!e.target.closest('button')) scordaTrovato(); });   // margini intorno al testo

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
const selezionePropria = () => dito && !vista?.isFixedLayout;
function preparaCapitolo(doc, index) {
  const guarda = () => setTimeout(() => {   // mouse e tastiera: selezione normale del browser
    const sel = doc.getSelection();
    if (!vista || selezionePropria() || !sel || sel.isCollapsed || !sel.rangeCount) return;
    const range = sel.getRangeAt(0).cloneRange(), testo = testoSelezione(doc, range);
    if (testo) mostraAzione('Evidenzia', range, () => evidenzia(doc, index, range, testo));
  }, 10);
  const modo = si => { dito = si; doc.documentElement.classList.toggle('tk-dito', selezionePropria()); };
  modo(dito);
  doc.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') { modo(false); togliScelta(); } chiudiFogli(); if (!scelto) nascondiAzione(); });
  doc.addEventListener('touchstart', () => modo(true), { capture: true, passive: true });
  doc.addEventListener('contextmenu', e => { if (selezionePropria()) e.preventDefault(); });
  doc.addEventListener('click', scordaTrovato);
  doc.addEventListener('pointerup', guarda);
  doc.addEventListener('touchend', guarda);
  let tSel;
  doc.addEventListener('selectionchange', () => { if (dito && vista?.isFixedLayout) { clearTimeout(tSel); tSel = setTimeout(guarda, 250); } });
  gestiDito(doc, index);
  doc.addEventListener('keyup', e => { if (e.key.startsWith('Arrow') || e.key === 'Shift') guarda(); });
  doc.addEventListener('keydown', tasto);
  doc.addEventListener('wheel', rotella, { passive: true });
}

/* ---------- dito: selezione gestita qui ----------
   Le maniglie di Android nel testo a colonne sono inaffidabili, quindi col dito la selezione del browser è spenta (classe
   tk-dito) e se ne occupa il lettore: pressione lunga = parola, trascinando si allunga a parole intere nei due sensi, le
   due maniglie la correggono, un tocco altrove la toglie. Gira pagina solo un gesto rapido e orizzontale, senza selezione. */
let scelto = null;                       // { doc, index, range, strato }
let inizio = null, seguito = null;       // inizio: dove comincia una citazione che prosegue nella pagina dopo
const PRESSIONE = 400, SOGLIA = 10, PRESA = 32;
const LETTERA = /[\p{L}\p{N}]/u, STACCO = /[’'\-–—]/;

function togliScelta() {
  scelto?.strato?.remove('scelta'); scelto = null;
  $('man-a').hidden = $('man-b').hidden = true;
}
const cornice = doc => doc.defaultView.frameElement.getBoundingClientRect();
/** Confine di parola più vicino a un punto del testo. Sul bordo esterno della parola prende anche la punteggiatura attaccata. */
function confine(nodo, i, fine) {
  const t = nodo.data, pieno = k => k >= 0 && k < t.length && !/\s/.test(t[k]);
  if (!pieno(i) && !pieno(i - 1)) { if (fine) while (i > 0 && !pieno(i - 1)) i--; else while (i < t.length && !pieno(i)) i++; return i; }
  let a = i, b = i;
  while (pieno(a - 1)) a--; while (pieno(b)) b++;
  if (fine) {
    let ultima = b; while (ultima > a && !LETTERA.test(t[ultima - 1])) ultima--;
    if (i >= ultima) return b;
    let k = i; while (k < ultima && !STACCO.test(t[k])) k++;
    return k < ultima ? k + 1 : ultima;
  }
  let prima = a; while (prima < b && !LETTERA.test(t[prima])) prima++;
  if (i <= prima) return a;
  let k = i; while (k > prima && !STACCO.test(t[k - 1])) k--;
  return k;
}
/** Punto del testo sotto il dito (coordinate dello schermo), sempre dentro la pagina mostrata. */
function puntoTesto(doc, x, y) {
  const c = cornice(doc), p = $('libro').getBoundingClientRect(), tra = (v, a, b) => Math.min(b, Math.max(a, v));
  x = tra(x, p.left + 2, p.right - 2) - c.left; y = tra(y, Math.max(p.top, c.top) + 2, Math.min(p.bottom, c.bottom) - 2) - c.top;
  const q = doc.caretPositionFromPoint?.(x, y), v = !q && doc.caretRangeFromPoint?.(x, y);
  const nodo = q ? q.offsetNode : v && v.startContainer, i = q ? q.offset : v && v.startOffset;
  return nodo?.nodeType === 3 ? { nodo, i } : null;
}
const intervallo = (doc, a, i, b, j) => { const r = doc.createRange(); r.setStart(a, i); r.setEnd(b, j); return r; };
function parola(doc, x, y) {
  const p = puntoTesto(doc, x, y); if (!p) return null;
  const t = p.nodo.data; let i = p.i;
  if (!LETTERA.test(t[i] || '')) { if (LETTERA.test(t[i - 1] || '')) i--; else return null; }
  let a = i, b = i;
  while (a > 0 && LETTERA.test(t[a - 1])) a--; while (b < t.length && LETTERA.test(t[b])) b++;
  return intervallo(doc, p.nodo, a, p.nodo, b);
}
/** Allunga la selezione da `ancora` (che resta sempre dentro) al punto sotto il dito. */
function allunga(doc, ancora, x, y) {
  const p = puntoTesto(doc, x, y); if (!p) return null;
  const r = ancora.cloneRange(), dove = ancora.comparePoint(p.nodo, p.i);
  if (dove < 0) r.setStart(p.nodo, confine(p.nodo, p.i, false));
  else if (dove > 0) r.setEnd(p.nodo, confine(p.nodo, p.i, true));
  taglia(r);
  return r.collapsed ? null : r;
}
function mostraScelta(doc, index, range) {
  const strato = vista.renderer.getContents().find(c => c.doc === doc)?.overlayer;
  strato?.remove('scelta'); strato?.add('scelta', range, Overlayer.highlight, { color: '#7fa6ee' });
  scelto = { doc, index, range, strato };
  const c = cornice(doc), rett = (r, ultimo) => { const x = [...r.getClientRects()].filter(q => q.height); return ultimo ? x[x.length - 1] : x[0]; };
  const a = rett(range, false), b = rett(range, true);
  const metti = (id, x, y, r) => { $(id).hidden = !r; if (r) { $(id).style.left = c.left + x + 'px'; $(id).style.top = c.top + y + 'px'; $(id).style.height = r.height + 'px'; } };
  metti('man-a', a?.left, a?.top, a); metti('man-b', b?.right, b?.top, b);
}
function proponiScelta() {
  if (!scelto) return;
  const { doc, index } = scelto, range = scelto.range.cloneRange();
  if (inizio?.startContainer.ownerDocument === doc) range.setStart(inizio.startContainer, inizio.startOffset);
  const testo = testoRange(range); if (!testo) return;
  mostraAzione('Evidenzia', scelto.range, () => evidenzia(doc, index, range, testo));
  $('continua').hidden = !finoInFondo(range);
  seguito = () => continua(range);
}
/** Maniglia sotto il dito, con lo scarto tra il dito e la riga di testo a cui appartiene. */
function presa(x, y) {
  let vicina = null;
  for (const id of ['man-a', 'man-b']) {
    if (!scelto || $(id).hidden) continue;
    const r = $(id).getBoundingClientRect(), su = id === 'man-a', px = r.left + r.width / 2, d = Math.hypot(x - px, y - (su ? r.top - 7 : r.bottom + 7));
    if (d <= PRESA && (!vicina || d < vicina.d)) vicina = { d, su, dx: px - x, dy: r.top + r.height / 2 - y };
  }
  return vicina;
}
/** `dove`: la pagina del libro (con il suo index) oppure il riquadro intorno, per i tocchi sui margini. */
function gestiDito(dove, index) {
  let g = null;
  const punto = t => { const c = index === undefined ? { left: 0, top: 0 } : cornice(dove); return [t.clientX + c.left, t.clientY + c.top]; };
  dove.addEventListener('touchstart', e => {
    clearTimeout(g?.timer); g = null;
    if (e.touches.length > 1 || !vista || vista.isFixedLayout) return;
    const [x, y] = punto(e.touches[0]), m = presa(x, y);
    g = { x, y, t: e.timeStamp, modo: 'attesa', avevo: !!scelto };
    if (m) {
      const { doc, range } = scelto;
      Object.assign(g, { modo: 'sceglie', doc, index: scelto.index, dx: m.dx, dy: m.dy, ancora: range.cloneRange() });
      g.ancora.collapse(!m.su); nascondiAzione();
    } else if (index !== undefined) g.timer = setTimeout(() => {
      const r = g && parola(dove, x, y); if (!r) return;
      Object.assign(g, { modo: 'sceglie', doc: dove, index, dx: 0, dy: 0, ancora: r });
      nascondiAzione(); mostraScelta(dove, index, r); navigator.vibrate?.(12);
    }, PRESSIONE);
  }, { capture: true, passive: true });
  dove.addEventListener('touchmove', e => {
    if (!g || e.touches.length > 1) { clearTimeout(g?.timer); return; }
    const [x, y] = punto(e.touches[0]), dx = Math.abs(x - g.x), dy = Math.abs(y - g.y);
    if (g.modo === 'attesa' && Math.max(dx, dy) >= SOGLIA) {
      clearTimeout(g.timer);
      g.modo = !g.avevo && e.timeStamp - g.t <= 300 && dx > dy * 1.2 ? 'scorre' : 'niente';
    }
    if (g.modo === 'scorre') return;                       // il resto lo fa foliate
    e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault();
    if (g.modo !== 'sceglie') return;
    const r = allunga(g.doc, g.ancora, x + g.dx, y + g.dy);
    if (r) mostraScelta(g.doc, g.index, r);
  }, { capture: true, passive: false });
  const fine = e => {
    if (!g) return;
    clearTimeout(g.timer);
    const { modo, avevo } = g; g = null;
    if (e.type === 'touchend' && (modo === 'attesa' || modo === 'sceglie')) scordaTrovato();   // qui il clic può non arrivare
    if (modo === 'sceglie') proponiScelta();
    else if (modo === 'attesa' && avevo && e.type === 'touchend') { togliScelta(); nascondiAzione(); }
    else return;
    if (e.cancelable) e.preventDefault();                  // niente clic: non deve aprire una nota o un'evidenziazione
  };
  dove.addEventListener('touchend', fine, { capture: true, passive: false });
  dove.addEventListener('touchcancel', fine, { capture: true });
}
addEventListener('resize', () => { if (scelto) { togliScelta(); nascondiAzione(); } });

/* ---------- dito: citazioni a cavallo di due pagine ---------- */
/** Taglia la selezione a ciò che si vede nella pagina. */
function taglia(range) {
  const pag = vista.lastLocation?.range;
  if (!pag || pag.startContainer.ownerDocument !== range.startContainer.ownerDocument) return;
  if (range.compareBoundaryPoints(Range.START_TO_START, pag) < 0) range.setStart(pag.startContainer, pag.startOffset);
  if (range.compareBoundaryPoints(Range.END_TO_END, pag) > 0) range.setEnd(pag.endContainer, pag.endOffset);
}
/** La selezione arriva all'ultima parola della pagina, e il capitolo prosegue? */
function finoInFondo(range) {
  const pag = vista.lastLocation?.range, r = vista.renderer;
  if (!pag || pag.endContainer.ownerDocument !== range.endContainer.ownerDocument || !(r.page < r.pages - 2)) return false;
  const resto = pag.cloneRange(); resto.setStart(range.endContainer, range.endOffset);
  return !LETTERA.test(resto.toString());
}
async function continua(range) {
  togliScelta();
  await vista.next();
  inizio = range;
  messaggio('Ora seleziona fin dove arriva la citazione');
}

/** Col dito il pulsante sta in basso al centro, dove si raggiunge con il pollice e non copre il testo. */
function mostraAzione(etichetta, range, fai) {
  const riquadro = range.startContainer.ownerDocument.defaultView.frameElement.getBoundingClientRect(), area = $('pagina').getBoundingClientRect();
  const visibili = [...range.getClientRects()].filter(r => r.width && riquadro.left + r.right > area.left && riquadro.left + r.left < area.right);
  const r = visibili[0]; if (!r) return;
  const a = $('azione'), b = a.firstElementChild;
  $('continua').hidden = true;
  if (b.textContent !== etichetta) b.textContent = etichetta; scelta = fai; a.hidden = false; a.classList.toggle('basso', dito);
  if (dito) { a.style.top = a.style.left = ''; return; }
  const alto = riquadro.top + r.top - 54;
  a.style.top = (alto > 56 ? alto : riquadro.top + visibili[visibili.length - 1].bottom + 10) + 'px';
  const meta = a.offsetWidth / 2 + 8;
  a.style.left = Math.min(innerWidth - meta, Math.max(meta, riquadro.left + r.left + r.width / 2)) + 'px';
}
$('azione').addEventListener('pointerdown', e => e.preventDefault());   // toccare il pulsante non deve annullare la selezione
$('azione').firstElementChild.onclick = () => { const f = scelta; nascondiAzione(); f?.(); };
$('continua').onclick = () => { const f = seguito; nascondiAzione(); f?.(); };

const salvaEvidenziazioni = l => Dati.salva(l.id, { evidenziazioni: l.evidenziazioni });
async function evidenzia(doc, index, range, testo) {
  const l = libro, v = vista, cfi = v.getCFI(index, range);
  inizio = null;
  doc.getSelection().removeAllRanges(); togliScelta();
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
/** Toglie il riquadro intorno alla frase trovata (anche a un tocco o a un clic nella pagina). */
function scordaTrovato() { segnaTrovato(true); trovato = null; }
/** Vuota la casella e i risultati, e ferma la ricerca in corso. */
function svuotaRicerca() { giroRicerca++; clearTimeout(tRicerca); $('q').value = $('esito').textContent = ''; $('risultati').replaceChildren(); }
function azzeraRicerca() { svuotaRicerca(); ricerca = trovato = null; }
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
      b.onclick = () => { scordaTrovato(); trovato = r; svuotaRicerca(); salta(r.cfi).then(() => { if (trovato === r) segnaTrovato(); }); };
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
