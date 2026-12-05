/**
 * app.js — avvio di NextMeal e navigazione tra le schermate (indirizzi con #/...).
 */
import { initDb, schemaVersion } from './js/db.js';
import { loadAll } from './js/store.js';
import { SCHEMA_VERSION } from './js/config.js';
import { el, icon, confirmDialog } from './js/ui.js';
import { initInstall } from './js/install.js';
import * as oggi from './js/views/oggi.js';
import * as registra from './js/views/registra.js';
import * as diario from './js/views/diario.js';
import * as giorno from './js/views/giorno.js';
import * as catalogo from './js/views/catalogo.js';
import * as cibo from './js/views/cibo.js';
import * as pastoTipo from './js/views/pasto-tipo.js';
import * as impostazioni from './js/views/impostazioni.js';
import * as frequenze from './js/views/frequenze.js';
import * as backup from './js/views/backup.js';

const TABS = [
  { id: 'oggi', label: 'Oggi', icon: 'plate' },
  { id: 'diario', label: 'Diario', icon: 'diary' },
  { id: 'catalogo', label: 'Catalogo', icon: 'book' },
  { id: 'impostazioni', label: 'Impostazioni', icon: 'settings' },
];

const UUID = '([0-9a-f-]{36})';
/** Rotte: [espressione, modulo, tab]. I gruppi catturati diventano params. */
const ROUTES = [
  [/^oggi$/, oggi, 'oggi'],
  [/^registra$/, registra, 'oggi'],
  [new RegExp('^pasto/' + UUID + '$'), registra, 'diario'],
  [/^diario$/, diario, 'diario'],
  [/^giorno\/(\d{4}-\d{2}-\d{2})$/, giorno, 'diario'],
  [/^catalogo$/, catalogo, 'catalogo'],
  [/^catalogo\/archivio$/, catalogo, 'catalogo'],
  [/^cibo\/nuovo$/, cibo, 'catalogo'],
  [new RegExp('^cibo/' + UUID + '$'), cibo, 'catalogo'],
  [/^pasto-tipo\/nuovo$/, pastoTipo, 'catalogo'],
  [new RegExp('^pasto-tipo/' + UUID + '$'), pastoTipo, 'catalogo'],
  [/^impostazioni$/, impostazioni, 'impostazioni'],
  [/^impostazioni\/frequenze$/, frequenze, 'impostazioni'],
  [/^impostazioni\/backup$/, backup, 'impostazioni'],
];

const $ = id => document.getElementById(id);
let leaveGuard = null;      // funzione che restituisce true se ci sono modifiche non salvate
let cleanup = null;         // funzione chiamata quando si lascia la schermata corrente
let currentHash = null;
let ready = false;

function renderTabs() {
  for (const navId of ['tabs-bottom', 'tabs-desktop']) {
    const nav = $(navId);
    nav.textContent = '';
    for (const t of TABS) {
      nav.appendChild(el('a', { href: '#/' + t.id, dataset: { tab: t.id } }, icon(t.icon), el('span', { text: t.label })));
    }
  }
}

function setActiveTab(tab) {
  document.querySelectorAll('#tabs-bottom a, #tabs-desktop a').forEach(a => {
    if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
}

function homeLink() {
  return el('a', { class: 'home-link', href: '../../index.html', title: 'Torna alla Toolbox' },
    icon('back'), el('span', { class: 'home-label', text: 'Toolbox' }));
}

/** Parametri dopo il «?» dell'indirizzo (#/registra?day=…&slot=…). */
function hashQuery(hash) {
  const i = hash.indexOf('?');
  return new URLSearchParams(i >= 0 ? hash.slice(i + 1) : '');
}

/** Contesto passato a ogni schermata. */
function makeCtx(params, path, query) {
  return {
    params, path, query,
    view: $('view'),
    setTitle(t) { $('top-title').textContent = t; document.title = t === 'NextMeal' ? 'NextMeal' : t + ' · NextMeal'; },
    /** back: indirizzo a cui torna la freccia; se assente compare il link alla Toolbox. */
    setBack(back) {
      const box = $('top-left');
      box.textContent = '';
      box.appendChild(back ? el('a', { class: 'round-btn', href: back, 'aria-label': 'Indietro' }, icon('back')) : homeLink());
    },
    setActions(...nodes) { const box = $('top-right'); box.textContent = ''; nodes.forEach(n => n && box.appendChild(n)); },
    setLeaveGuard(fn) { leaveGuard = fn; },
    onLeave(fn) { cleanup = fn; },
    go(hash) { location.hash = hash; },
    rerender() { route(true); },
  };
}

async function route(force = false) {
  if (!ready) return;
  const hash = location.hash || '#/oggi';
  if (!force && hash === currentHash) return;

  if (leaveGuard && currentHash && hash !== currentHash && leaveGuard()) {
    const target = hash;
    history.replaceState(null, '', currentHash);          // resta qui finché non si conferma
    const ok = await confirmDialog({
      title: 'Uscire senza salvare?', text: 'Hai fatto modifiche che non sono state salvate.',
      ok: 'Esci senza salvare', danger: true,
    });
    if (!ok) return;
    leaveGuard = null;
    location.hash = target;
    return;
  }

  const full = hash.replace(/^#\/?/, '');
  const path = full.split('?')[0];
  let match = null;
  for (const [re, mod, tab] of ROUTES) {
    const m = path.match(re);
    if (m) { match = { mod, tab, params: m.slice(1) }; break; }
  }
  if (!match) { location.replace('#/oggi'); return; }

  currentHash = hash;
  leaveGuard = null;
  if (cleanup) { try { cleanup(); } catch (e) { /* niente */ } cleanup = null; }
  setActiveTab(match.tab);
  const ctx = makeCtx(match.params, path, hashQuery(hash));
  ctx.setBack(null);
  ctx.setActions();
  ctx.setTitle('NextMeal');
  const view = $('view');
  view.textContent = '';
  try {
    await match.mod.render(ctx);
  } catch (e) {
    console.error(e);
    view.textContent = '';
    view.appendChild(el('div', { class: 'placeholder' },
      el('strong', { text: 'Qualcosa non ha funzionato' }),
      el('p', { text: 'Controlla la connessione e riprova.' }),
      el('button', { class: 'tk-btn tk-btn--primary', type: 'button', text: 'Riprova', on: { click: () => route(true) } })));
  }
  if (!force) window.scrollTo(0, 0);
}

function showSetup(current) {
  const view = $('view');
  view.textContent = '';
  view.appendChild(el('div', { class: 'card pad setup' },
    el('h2', { class: 'card-title', text: current ? 'Database da aggiornare' : 'Database da preparare' }),
    el('p', { text: current
      ? 'Questa versione di NextMeal ha bisogno di un piccolo aggiornamento del database. I tuoi dati restano tutti: basta rieseguire lo stesso file.'
      : 'Prima di usare NextMeal bisogna creare le sue tabelle su Supabase (una volta sola):' }),
    el('ol', {},
      el('li', { html: 'Apri <strong>supabase.com</strong>, entra nel tuo progetto e scegli <strong>SQL Editor</strong> nel menu a sinistra.' }),
      el('li', { html: 'Premi <strong>New query</strong>.' }),
      el('li', { html: 'Apri il file <a href="https://github.com/clubaudiolibro/toolkit/blob/main/supabase/nextmeal.sql" target="_blank" rel="noopener"><code>supabase/nextmeal.sql</code></a> e copialo tutto (icona «Copy raw file» in alto a destra).' }),
      el('li', { html: 'Incollalo nella query vuota e premi <strong>Run</strong>: in fondo devono comparire 4 righe con <code>true</code>.' }),
      el('li', { text: 'Torna qui e ricarica la pagina.' })),
    el('button', { class: 'tk-btn tk-btn--primary btn-block', type: 'button', text: 'Ricarica', on: { click: () => location.reload() } })));
}

function watchConnection() {
  const banner = $('offline-banner');
  const update = () => { banner.hidden = navigator.onLine; };
  window.addEventListener('online', update);
  window.addEventListener('offline', update);
  update();
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  navigator.serviceWorker.register('./service-worker.js').catch(e => console.warn('Service worker non registrato', e));
}

async function start() {
  registerServiceWorker();
  initInstall();
  renderTabs();
  watchConnection();
  const view = $('view');
  try {
    if (!(await initDb())) return;            // rimandato alla home per il login
    const v = await schemaVersion();
    if (v == null || v < SCHEMA_VERSION) { showSetup(v); return; }
    await loadAll();
  } catch (e) {
    console.error(e);
    view.textContent = '';
    view.appendChild(el('div', { class: 'placeholder' },
      el('strong', { text: 'Impossibile caricare i dati' }),
      el('p', { text: 'Controlla la connessione (rete dati attiva?) e riprova.' }),
      el('button', { class: 'tk-btn tk-btn--primary', type: 'button', text: 'Riprova', on: { click: () => location.reload() } })));
    return;
  }
  ready = true;
  window.addEventListener('hashchange', () => route());
  window.addEventListener('beforeunload', e => { if (leaveGuard && leaveGuard()) { e.preventDefault(); e.returnValue = ''; } });
  // tornando sull'app dopo un po' (es. il giorno dopo) il piano si ricalcola
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && (location.hash || '#/oggi').startsWith('#/oggi')) route(true);
  });
  route();
}

start();
