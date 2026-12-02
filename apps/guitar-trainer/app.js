/**
 * app.js — avvio di Guitar Trainer e navigazione tra le schermate (indirizzi con #/...).
 */
import { el, icon } from './js/ui.js';
import * as store from './js/store.js';
import { setVolume, stopAll } from './js/audio.js';
import * as wakelock from './js/wakelock.js';
import * as home from './js/views/home.js';
import * as progressi from './js/views/progressi.js';
import * as impostazioni from './js/views/impostazioni.js';
import * as microfono from './js/views/microfono.js';
import * as database from './js/views/database.js';
import * as trovaNota from './js/views/trova-nota.js';
import * as cheNota from './js/views/che-nota.js';
import * as scale from './js/views/scale.js';
import * as scaleMaggiori from './js/views/scale-maggiori.js';
import * as intervalli from './js/views/intervalli.js';
import * as accordiOrecchio from './js/views/accordi-orecchio.js';
import * as costruisci from './js/views/costruisci.js';
import * as gradi from './js/views/gradi.js';
import * as trovaGradi from './js/views/trova-gradi.js';

const TITLE = 'Guitar Trainer';
const TABS = [
  { id: 'esercizi', href: '#/', label: 'Esercizi', icon: 'home' },
  { id: 'progressi', href: '#/progressi', label: 'Progressi', icon: 'progress' },
  { id: 'impostazioni', href: '#/impostazioni', label: 'Impostazioni', icon: 'settings' },
];
const EX_VIEWS = {
  'trova-nota': trovaNota, 'che-nota': cheNota, 'trova-gradi': trovaGradi, scale, 'scale-maggiori': scaleMaggiori,
  intervalli, 'accordi-orecchio': accordiOrecchio, 'costruisci-accordo': costruisci, gradi,
};

const ROUTES = [
  [/^$/, () => home, 'esercizi'],
  [/^es\/([a-z-]+)$/, p => EX_VIEWS[p[0]], 'esercizi'],
  [/^progressi(?:\/([a-z-]+))?$/, () => progressi, 'progressi'],
  [/^impostazioni$/, () => impostazioni, 'impostazioni'],
  [/^microfono(?:\/(.+))?$/, () => microfono, 'impostazioni'],
  [/^database$/, () => database, 'impostazioni'],
];

const $ = id => document.getElementById(id);
let cleanup = null;
let currentHash = null;
let currentMod = null;

function renderTabs() {
  for (const navId of ['tabs-bottom', 'tabs-desktop']) {
    const nav = $(navId);
    nav.textContent = '';
    for (const t of TABS) nav.appendChild(el('a', { href: t.href, dataset: { tab: t.id } }, icon(t.icon), el('span', { text: t.label })));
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

async function route(force = false) {
  const hash = location.hash || '#/';
  if (!force && hash === currentHash) return;
  const path = hash.replace(/^#\/?/, '');
  let match = null;
  for (const [re, get, tab] of ROUTES) {
    const m = path.match(re);
    if (m) { const mod = get(m.slice(1)); if (mod) { match = { mod, tab, params: m.slice(1) }; break; } }
  }
  if (!match) { location.replace('#/'); return; }
  const sameView = force && hash === currentHash;
  currentHash = hash;
  if (cleanup) { try { cleanup(); } catch (e) { /* niente */ } cleanup = null; }
  wakelock.release('view');
  stopAll();
  currentMod = match.mod;
  setActiveTab(match.tab);
  const ctx = makeCtx(match.params);
  ctx.setBack(null);
  ctx.setTitle(TITLE);
  const view = $('view');
  view.className = 'view view--' + match.tab + (path.startsWith('es/') ? ' view--es view--' + path.slice(3) : '');
  document.body.classList.toggle('in-exercise', path.startsWith('es/'));   // durante un esercizio niente barra in basso: più spazio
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
const LIVE = new Set([home, progressi, impostazioni]);

function paintSync() {
  const s = store.sync;
  const banner = $('sync-banner');
  if (s.dbMissing) {
    banner.hidden = false;
    banner.textContent = '';
    banner.appendChild(el('span', { text: 'Il database di Guitar Trainer non è ancora pronto: i dati restano su questo dispositivo. ' }));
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
  window.addEventListener('hashchange', () => route());
  route();
  store.syncNow(true);
}

start();
