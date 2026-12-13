/**
 * app.js — avvio di Total Guitar e navigazione tra le schermate (indirizzi con #/...).
 *
 * Total Guitar riunisce in un'unica app:
 *   - Esercizi, Progressi, Impostazioni: le schermate di Guitar Trainer (apps/guitar-trainer/js),
 *     con gli stessi indirizzi (#/, #/es/<esercizio>, #/progressi, #/impostazioni, #/microfono, #/database);
 *   - Libreria: le schermate di TabShelf (apps/tabshelf/js), vedi js/libreria.js;
 *   - Oggi e la sessione (#/oggi, #/sessione), Percorsi (#/percorsi, #/path/…, #/ex/…), I miei esercizi (#/catalogo): js/views,
 *     dati in js/data.js, motore della routine in js/engine.js e js/progress.js.
 * Il codice delle due app è usato così com'è: stessi dati, stesse funzioni.
 * Progetto completo e fasi successive (Oggi, Obiettivi): docs/TOTAL-GUITAR.md.
 */
import { el, icon } from '../guitar-trainer/js/ui.js';
import * as store from '../guitar-trainer/js/store.js';
import { setVolume, stopAll } from '../guitar-trainer/js/audio.js';
import * as wakelock from '../guitar-trainer/js/wakelock.js';
import * as progressiTool from './js/views/progressi-tool.js';
import * as statistiche from './js/views/statistiche.js';
import * as impostazioni from '../guitar-trainer/js/views/impostazioni.js';
import * as microfono from '../guitar-trainer/js/views/microfono.js';
import * as database from '../guitar-trainer/js/views/database.js';
import * as trovaNota from '../guitar-trainer/js/views/trova-nota.js';
import * as cheNota from '../guitar-trainer/js/views/che-nota.js';
import * as scale from '../guitar-trainer/js/views/scale.js';
import * as scaleMaggiori from '../guitar-trainer/js/views/scale-maggiori.js';
import * as intervalli from '../guitar-trainer/js/views/intervalli.js';
import * as accordiOrecchio from '../guitar-trainer/js/views/accordi-orecchio.js';
import * as costruisci from '../guitar-trainer/js/views/costruisci.js';
import * as gradi from '../guitar-trainer/js/views/gradi.js';
import * as trovaGradi from '../guitar-trainer/js/views/trova-gradi.js';
import * as libreria from './js/libreria.js';
import * as eserciziHome from './js/views/esercizi-home.js';
import * as catalogo from './js/views/catalogo.js';
import * as esercizio from './js/views/esercizio.js';
import * as percorsi from './js/views/percorsi.js';
import * as pathView from './js/views/path.js';
import * as testo from './js/views/testo.js';
import * as setup from './js/views/setup.js';
import * as oggi from './js/views/oggi.js';
import * as sessione from './js/views/sessione.js';

const TITLE = 'Total Guitar';

/** Icona della Libreria (le altre vengono da Guitar Trainer). */
const LIB_ICON = '<path d="M4 4h4v16H4zM10 6h4v14h-4z"/><path d="m16 6.5 3.8-1 3 13.5-3.8 1z"/>';
function libIcon() {
  const s = icon('home');
  s.innerHTML = LIB_ICON;
  return s;
}

/** Icona dei Percorsi (sentiero tra due punti). */
const GOAL_ICON = '<circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M8.5 18H14a4 4 0 0 0 0-8h-4a4 4 0 0 1 0-8h5.5"/>';
function goalIcon() {
  const s = icon('home');
  s.innerHTML = GOAL_ICON;
  return s;
}

/** Icona di Oggi (calendario con un segno). */
const TODAY_ICON = '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/><path d="m9 15 2 2 4-4"/>';
function todayIcon() {
  const s = icon('home');
  s.innerHTML = TODAY_ICON;
  return s;
}

const TABS = [
  { id: 'oggi', href: '#/oggi', label: 'Oggi', icon: todayIcon },
  { id: 'esercizi', href: '#/', label: 'Esercizi', icon: () => icon('neck') },
  { id: 'libreria', href: '#/lib', label: 'Libreria', icon: libIcon },
  { id: 'percorsi', href: '#/percorsi', label: 'Percorsi', icon: goalIcon },
  { id: 'progressi', href: '#/statistiche', label: 'Progressi', icon: () => icon('progress') },
  { id: 'impostazioni', href: '#/impostazioni', label: 'Impostazioni', icon: () => icon('settings') },
];

const EX_VIEWS = {
  'trova-nota': trovaNota, 'che-nota': cheNota, 'trova-gradi': trovaGradi, scale, 'scale-maggiori': scaleMaggiori,
  intervalli, 'accordi-orecchio': accordiOrecchio, 'costruisci-accordo': costruisci, gradi,
};

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

/** Schermate degli esercizi (Guitar Trainer) e di Total Guitar: [espressione, modulo, scheda attiva]. */
const ROUTES = [
  [/^oggi$/, () => oggi, 'oggi'],
  [/^sessione$/, () => sessione, 'oggi'],
  [/^$/, () => eserciziHome, 'esercizi'],
  [/^catalogo$/, () => catalogo, 'esercizi'],
  [/^percorsi$/, () => percorsi, 'percorsi'],
  [/^percorsi\/testo$/, () => testo, 'percorsi'],
  [new RegExp('^path\\/(nuovo|' + UUID + ')$'), () => pathView, 'percorsi'],
  [new RegExp('^ex\\/(nuovo)(?:\\/([a-z-]+|p-' + UUID + '))?$'), () => esercizio, 'percorsi'],
  [new RegExp('^ex\\/(' + UUID + ')$'), () => esercizio, 'percorsi'],
  [/^tg-database$/, () => setup, 'percorsi'],
  [/^es\/([a-z-]+)$/, p => EX_VIEWS[p[0]], 'esercizi'],
  [/^statistiche$/, () => statistiche, 'progressi'],
  [/^progressi(?:\/([a-z-]+))?$/, () => progressiTool, 'progressi'],
  [/^impostazioni$/, () => impostazioni, 'impostazioni'],
  [/^microfono(?:\/(.+))?$/, () => microfono, 'impostazioni'],
  [/^database$/, () => database, 'impostazioni'],
];

const $ = id => document.getElementById(id);
let cleanup = null;
let currentHash = null;
let currentMod = null;
let routeSeq = 0;

function renderTabs() {
  for (const navId of ['tabs-bottom', 'tabs-desktop']) {
    const nav = $(navId);
    nav.textContent = '';
    for (const t of TABS) nav.appendChild(el('a', { href: t.href, dataset: { tab: t.id } }, t.icon(), el('span', { text: t.label })));
  }
}

function setActiveTab(tab) {
  document.querySelectorAll('.tabs a').forEach(a => {
    if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
}

function homeLink() {
  return el('a', { class: 'home-link', href: '../../index.html', title: 'Torna alla Toolbox' },
    icon('back'), el('span', { class: 'home-label', text: 'Toolbox' }));
}

function makeCtx(params) {
  return {
    params, view: $('view'),
    setTitle(t) { $('top-title').textContent = t; document.title = t === TITLE ? t : t + ' · ' + TITLE; },
    setBack(back) {
      const box = $('top-left');
      box.textContent = '';
      box.appendChild(back ? el('a', { class: 'round-btn', href: back, 'aria-label': 'Indietro', title: 'Indietro' }, icon('back')) : homeLink());
    },
    onLeave(fn) { cleanup = fn; },
    keepAwake() { wakelock.hold('view'); },
    go(hash) { location.hash = hash; },
    rerender() { route(true); },
  };
}

/** Segnalibro in alto durante un esercizio interattivo: crea un esercizio collegato con le impostazioni attuali. */
const BOOKMARK = '<path d="M6 3h12v18l-6-4.5L6 21Z"/><path d="M12 7v6M9 10h6"/>';
function paintTopActions(path) {
  const box = $('top-actions');
  box.textContent = '';
  const m = path.match(/^es\/([a-z-]+)$/);
  if (!m || !EX_VIEWS[m[1]]) return;
  const ic = icon('home');
  ic.innerHTML = BOOKMARK;
  box.appendChild(el('a', { class: 'round-btn', href: '#/ex/nuovo/' + m[1], title: 'Salva come esercizio dei tuoi percorsi', 'aria-label': 'Salva come esercizio dei tuoi percorsi' }, ic));
}

/** Chiude la schermata attuale: pulizia, schermo acceso, suoni. */
function leaveCurrent() {
  if (cleanup) { try { cleanup(); } catch (e) { /* niente */ } cleanup = null; }
  wakelock.release('view');
  stopAll();
}

async function route(force = false) {
  const hash = location.hash || '#/';
  if (!force && hash === currentHash) return;
  const path = hash.replace(/^#\/?/, '');
  const seq = ++routeSeq;

  /* ---------- Libreria (TabShelf) ---------- */
  const section = libreria.sectionOf(path);
  if (section) {
    if (path === 'lib') { location.replace('#/' + section); return; }
    currentHash = hash;
    leaveCurrent();
    currentMod = libreria;
    paintTopActions('');
    setActiveTab('libreria');
    document.body.classList.add('sec-lib');
    document.body.classList.remove('in-exercise');
    const ctx = makeCtx([]);
    ctx.setBack(null);
    ctx.setTitle(TITLE);
    const view = $('view');
    view.className = 'view view--lib';
    view.textContent = '';
    window.scrollTo(0, 0);
    const done = await libreria.render(view, section, () => seq === routeSeq, () => route(true));
    if (seq === routeSeq) cleanup = done; else if (typeof done === 'function') { try { done(); } catch (e) { /* niente */ } }
    return;
  }

  /* ---------- Esercizi, Progressi, Impostazioni (Guitar Trainer) ---------- */
  let match = null;
  for (const [re, get, tab] of ROUTES) {
    const m = path.match(re);
    if (m) { const mod = get(m.slice(1)); if (mod) { match = { mod, tab, params: m.slice(1) }; break; } }
  }
  if (!match) { location.replace('#/'); return; }
  const sameView = force && hash === currentHash;
  currentHash = hash;
  leaveCurrent();
  currentMod = match.mod;
  setActiveTab(match.tab);
  paintTopActions(path);
  document.body.classList.remove('sec-lib');
  const ctx = makeCtx(match.params);
  ctx.setBack(null);
  ctx.setTitle(TITLE);
  const view = $('view');
  view.className = 'view view--' + match.tab + (path.startsWith('es/') ? ' view--es view--' + path.slice(3) : '');
  // durante un esercizio o una sessione niente barra in basso: più spazio
  document.body.classList.toggle('in-exercise', path.startsWith('es/') || path === 'sessione');
  const y = window.scrollY;
  view.textContent = '';
  try {
    await match.mod.render(ctx);
  } catch (e) {
    console.error(e);
    view.textContent = '';
    view.appendChild(el('div', { class: 'tk-card block empty' },
      el('strong', { text: 'Qualcosa non ha funzionato' }),
      el('p', { text: e.message || 'Riprova.' }),
      el('button', { class: 'tk-btn tk-btn--primary', type: 'button', text: 'Riprova', on: { click: () => route(true) } })));
  }
  if (sameView) window.scrollTo(0, y); else window.scrollTo(0, 0);
}

/** Le schermate che si aggiornano da sole quando arrivano dati da un altro dispositivo. */
const LIVE = new Set([eserciziHome, progressiTool, impostazioni]);

function paintSync() {
  const s = store.sync;
  const banner = $('sync-banner');
  if (document.body.classList.contains('sec-lib')) { banner.hidden = true; return; }
  if (s.dbMissing) {
    banner.hidden = false;
    banner.textContent = '';
    banner.appendChild(el('span', { text: 'Il database degli esercizi non è ancora pronto: i dati restano su questo dispositivo. ' }));
    banner.appendChild(el('a', { href: '#/database', text: 'Come prepararlo' }));
  } else if (s.status === 'offline' && s.pending) {
    banner.hidden = false;
    banner.textContent = 'Supabase non risponde: i dati sono salvati su questo dispositivo e verranno inviati appena possibile.';
  } else banner.hidden = true;
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  navigator.serviceWorker.register('./service-worker.js').catch(e => console.warn('Service worker non registrato', e));
}

async function start() {
  registerServiceWorker();
  renderTabs();
  if (!(await store.init())) return;
  setVolume(store.settings().volume ?? 0.8);
  store.onChange(what => {
    paintSync();
    if (what === 'settings') { setVolume(store.settings().volume ?? 0.8); if (LIVE.has(currentMod)) route(true); }
    else if (what === 'pull' && LIVE.has(currentMod)) route(true);
  });
  window.addEventListener('hashchange', () => { route(); paintSync(); });
  if (!location.hash) location.replace('#/oggi');        // l'app si apre su Oggi
  route();
  store.syncNow(true);
}

start();
