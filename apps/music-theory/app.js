/**
 * app.js — avvio di Music Theory e navigazione tra le schermate (indirizzi con #/...).
 */
import { el, icon, toast } from './js/ui.js';
import * as store from './js/store.js';
import { loadContent, content } from './js/content.js';
import { unlockedPaths } from './js/progress.js';
import { UNLOCK } from './js/config.js';
import { stopAll } from './js/audio.js';
import * as wakelock from './js/wakelock.js';
import * as today from './js/views/today.js';
import * as paths from './js/views/paths.js';
import * as progress from './js/views/progress.js';
import * as lesson from './js/views/lesson.js';
import * as review from './js/views/review.js';
import * as neck from './js/views/neck.js';
import * as setup from './js/views/setup.js';

const TABS = [
  { id: 'oggi', label: 'Oggi', icon: 'today' },
  { id: 'percorsi', label: 'Percorsi', icon: 'paths' },
  { id: 'manico', label: 'Fretboard', icon: 'neck' },
  { id: 'progresso', label: 'Progresso', icon: 'progress' },
];

const ROUTES = [
  [/^oggi$/, today, 'oggi'],
  [/^percorsi$/, paths, 'percorsi'],
  [/^percorsi\/([a-z0-9-]+)$/, paths, 'percorsi'],
  [/^lezione\/([a-z0-9-]+)$/, lesson, 'percorsi'],
  [/^ripasso$/, review, 'oggi'],
  [/^manico$/, neck, 'manico'],
  [/^progresso$/, progress, 'progresso'],
  [/^database$/, setup, 'progresso'],
];

const $ = id => document.getElementById(id);
let cleanup = null;
let currentHash = null;
let currentMod = null;

function renderTabs() {
  for (const navId of ['tabs-bottom', 'tabs-desktop']) {
    const nav = $(navId);
    nav.textContent = '';
    for (const t of TABS) nav.appendChild(el('a', { href: '#/' + t.id, dataset: { tab: t.id } }, icon(t.icon), el('span', { text: t.label })));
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

/** Pulsante della notazione: C D E (anglosassone) ↔ Do Re Mi (italiana). */
function paintNotation() {
  const b = $('notation-btn');
  const it = store.getNotation() === 'it';
  b.textContent = it ? 'Do' : 'C';
  b.title = it ? 'Notazione italiana (Do Re Mi): passa ad anglosassone (C D E)' : 'Notazione anglosassone (C D E): passa a italiana (Do Re Mi)';
  b.setAttribute('aria-label', b.title);
}

function makeCtx(params, path) {
  return {
    params, path, view: $('view'),
    setTitle(t) { $('top-title').textContent = t; document.title = t === 'Music Theory' ? t : t + ' · Music Theory'; },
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

/** Controlla gli sblocchi e li rende permanenti. */
let unlocking = false;
function checkUnlocks() {
  const { newly } = unlockedPaths(content.manifest, store.getState(), UNLOCK);
  const fresh = newly.filter(id => !(store.getState().settings.unlocked || []).includes(id));
  if (fresh.length) {
    unlocking = true;                    // la schermata si sta già disegnando: niente secondo disegno
    try { store.rememberUnlocked(fresh); } finally { unlocking = false; }
    for (const id of fresh) {
      const p = content.manifest.paths.find(x => x.id === id);
      if (p) toast(`Nuovo percorso disponibile: ${p.title}`);
    }
  }
}

async function route(force = false) {
  const hash = location.hash || '#/oggi';
  if (!force && hash === currentHash) return;
  const path = hash.replace(/^#\/?/, '');
  let match = null;
  for (const [re, mod, tab] of ROUTES) {
    const m = path.match(re);
    if (m) { match = { mod, tab, params: m.slice(1) }; break; }
  }
  if (!match) { location.replace('#/oggi'); return; }
  const sameView = force && hash === currentHash;
  currentHash = hash;
  if (cleanup) { try { cleanup(); } catch (e) { /* niente */ } cleanup = null; }
  wakelock.release('view');
  if (!sameView) stopAll();
  currentMod = match.mod;
  setActiveTab(match.tab);
  const ctx = makeCtx(match.params, path);
  ctx.setBack(null);
  ctx.setTitle('Music Theory');
  const view = $('view');
  view.className = 'view view--' + match.tab;
  const y = window.scrollY;
  view.textContent = '';
  try {
    checkUnlocks();
    await match.mod.render(ctx);
  } catch (e) {
    console.error(e);
    view.textContent = '';
    view.appendChild(el('div', { class: 'tk-card empty' },
      el('strong', { text: 'Qualcosa non ha funzionato' }),
      el('p', { text: e.message || 'Riprova.' }),
      el('button', { class: 'tk-btn tk-btn--primary', type: 'button', text: 'Riprova', on: { click: () => route(true) } })));
  }
  if (sameView) window.scrollTo(0, y); else window.scrollTo(0, 0);
}

function paintSync() {
  const s = store.sync;
  const banner = $('sync-banner');
  if (s.dbMissing) {
    banner.hidden = false;
    banner.textContent = '';
    banner.appendChild(el('span', { text: 'Il database di Music Theory non è ancora pronto: i progressi restano su questo dispositivo. ' }));
    banner.appendChild(el('a', { href: '#/database', text: 'Come prepararlo' }));
  } else if (s.status === 'offline' && s.pending) {
    banner.hidden = false;
    banner.textContent = 'Supabase non risponde: i progressi sono salvati su questo dispositivo e verranno inviati appena possibile.';
  } else banner.hidden = true;
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  navigator.serviceWorker.register('./service-worker.js').catch(e => console.warn('Service worker non registrato', e));
}

async function start() {
  registerServiceWorker();
  renderTabs();
  const view = $('view');
  try {
    if (!(await store.init())) return;
    await loadContent();
  } catch (e) {
    console.error(e);
    view.textContent = '';
    view.appendChild(el('div', { class: 'tk-card empty' },
      el('strong', { text: 'Impossibile aprire le lezioni' }),
      el('p', { text: 'Controlla la connessione e riprova.' }),
      el('button', { class: 'tk-btn tk-btn--primary', type: 'button', text: 'Riprova', on: { click: () => location.reload() } })));
    return;
  }
  paintNotation();
  $('notation-btn').addEventListener('click', () => {
    store.setSetting('notation', store.getNotation() === 'it' ? 'anglo' : 'it');
  });
  store.onChange(what => {
    paintSync();
    if (what === 'settings' || what === 'pull') paintNotation();
    if (what === 'settings' && !unlocking) route(true);
    else if (what === 'pull' && currentMod && currentMod.liveRefresh !== false) route(true);
  });
  window.addEventListener('hashchange', () => route());
  route();
  store.syncNow(true);
}

start();
