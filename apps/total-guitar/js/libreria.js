/**
 * libreria.js — la Libreria di Total Guitar: le schermate di TabShelf dentro la cornice di Total Guitar.
 *
 * Usa il codice di apps/tabshelf/js così com'è (stesse tabelle Supabase, stessi file, stesse funzioni).
 * Qui c'è solo quello che in TabShelf faceva app.js: avvio dei dati (una volta sola, alla prima visita),
 * barra delle sezioni con il numero dei documenti da classificare, avvisi di spazio e trascinamento dei file.
 * L'accesso è quello unico della Toolbox: il client Supabase è quello condiviso (window.Toolbox).
 */
import { useClient, checkSchema, signOut } from '../../tabshelf/js/sb.js';
import { clearConfig } from '../../tabshelf/js/connection.js';
import { setStorageUser, clearLocalCache } from '../../tabshelf/js/storage.js';
import { state, loadAll, onChange, unclassifiedDocuments, spaceUsage } from '../../tabshelf/js/store.js';
import { setBanner, confirmDialog, toastError } from '../../tabshelf/js/ui.js';
import { formatBytes, errorMessage } from '../../tabshelf/js/util.js';
import { SPACE } from '../../tabshelf/js/config.js';
import { renderSettings } from '../../tabshelf/js/views/settings.js';
import { renderLibrary } from '../../tabshelf/js/views/library.js';
import { renderVisualizza } from '../../tabshelf/js/views/visualizza.js';
import { renderUpload, addFiles } from '../../tabshelf/js/views/upload.js';
import { renderTags } from '../../tabshelf/js/views/tags.js';
import { renderTrash } from '../../tabshelf/js/views/trash.js';

/** Stato condiviso con la schermata Impostazioni di TabShelf (stessa forma di session in TabShelf). */
const session = { user: null, config: null };

/**
 * Sezioni della Libreria. Gli indirizzi sono quelli di TabShelf (#/visualizza, #/carica…), così i
 * collegamenti già presenti nelle sue schermate funzionano senza modifiche. Le impostazioni della
 * Libreria stanno in #/libreria-impostazioni (#/impostazioni è quella degli esercizi);
 * #/impostazioni/backup, usato dal pulsante «Backup» della libreria, porta qui.
 */
export const SECTIONS = [
  { id: 'visualizza', label: 'Visualizza' },
  { id: 'carica', label: 'Carica' },
  { id: 'da-classificare', label: 'Da classificare', badge: true },
  { id: 'libreria', label: 'Elenco' },
  { id: 'tag', label: 'Tag' },
  { id: 'cestino', label: 'Cestino' },
];

const RENDER = {
  visualizza: (el) => renderVisualizza(el),
  carica: (el) => renderUpload(el),
  'da-classificare': (el) => renderLibrary(el, { mode: 'unclassified' }),
  libreria: (el) => renderLibrary(el, { mode: 'all' }),
  tag: (el) => renderTags(el),
  cestino: (el) => renderTrash(el),
  'libreria-impostazioni': (el) => renderSettings(el, { session, onSignOut: doSignOut, onDisconnect: doDisconnect }),
};

/** Indirizzo (senza #/) → sezione della Libreria, oppure null. */
export function sectionOf(path) {
  if (path === 'lib') return defaultSection();
  if (path === 'impostazioni/backup') return 'libreria-impostazioni';
  return RENDER[path] ? path : null;
}

/** Sul tablet (schermo touch) si parte dalla visualizzazione, sul PC dall'elenco: come in TabShelf. */
export function defaultSection() {
  return window.matchMedia('(pointer: coarse)').matches ? 'visualizza' : 'libreria';
}

/* ================================================================ AVVIO DEI DATI (una volta) */

let ready = null;      // Promise dell'avvio in corso o finito

/** Carica (una volta) i dati della Libreria: usato anche da Obiettivi e Catalogo per tag e tablature. */
export function ensureLibrary() { return boot(); }

function boot() {
  if (!ready) ready = doBoot().catch((e) => { ready = null; throw e; });
  return ready;
}

async function doBoot() {
  const client = window.Toolbox ? await window.Toolbox.getClient() : null;
  if (!client) throw new Error('Collegamento a Supabase non configurato: apri la home della Toolbox e accedi.');
  useClient(client);
  session.config = window.Toolbox.loadConfig();
  const user = await window.Toolbox.getUser();
  if (!user) throw new Error('Sessione scaduta: torna alla home della Toolbox e accedi di nuovo.');
  session.user = user;
  setStorageUser(user.id);
  const schema = await checkSchema();
  if (!schema.ok) throw new Error(schema.message);
  await loadAll();
  onChange(updateBadges);
  updateBadges();
}

/* ================================================================ SCHERMATA */

/**
 * Disegna la sezione `name` dentro `view`. Restituisce la funzione di pulizia della schermata (o null).
 * isCurrent() dice se nel frattempo l'utente è andato altrove (l'avvio dei dati può richiedere tempo);
 * retry() ridisegna la schermata (pulsante «Riprova»).
 */
export async function render(view, name, isCurrent, retry) {
  const head = document.createElement('div');
  head.className = 'lib-head';
  head.appendChild(subnav(name));
  const main = document.createElement('div');
  main.id = 'main';
  main.className = 'lib-main';
  main.tabIndex = -1;
  main.dataset.route = name;
  main.innerHTML = '<div class="loading-state"><div class="spinner" aria-hidden="true"></div><p>Caricamento della libreria…</p></div>';
  view.append(head, main);

  try {
    await boot();
  } catch (e) {
    if (!isCurrent()) return null;
    main.innerHTML = '';
    const card = document.createElement('section');
    card.className = 'auth-card';
    card.innerHTML = '<h1>Libreria non disponibile</h1><p></p><div class="row-actions"><button type="button" class="btn primary">Riprova</button></div>';
    card.querySelector('p').textContent = errorMessage(e);
    card.querySelector('button').onclick = retry;
    main.appendChild(card);
    return null;
  }
  if (!isCurrent()) return null;
  main.innerHTML = '';
  updateBadges();
  return RENDER[name](main) || null;
}

function subnav(current) {
  const nav = document.createElement('nav');
  nav.className = 'main-nav lib-subnav';
  nav.setAttribute('aria-label', 'Sezioni della libreria');
  for (const s of SECTIONS) {
    const a = document.createElement('a');
    a.href = '#/' + s.id;
    a.textContent = s.label;
    if (s.badge) {
      const b = document.createElement('span');
      b.className = 'badge zero';
      b.id = 'badge-unclassified';
      b.textContent = '0';
      a.append(' ', b);
    }
    if (s.id === current) a.setAttribute('aria-current', 'page');
    nav.appendChild(a);
  }
  const set = document.createElement('a');
  set.href = '#/libreria-impostazioni';
  set.className = 'nav-settings';
  set.title = 'Impostazioni della libreria';
  set.setAttribute('aria-label', 'Impostazioni della libreria');
  set.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/></svg>';
  if (current === 'libreria-impostazioni') set.setAttribute('aria-current', 'page');
  nav.appendChild(set);
  return nav;
}

/* ================================================================ NUMERI E AVVISI */

function updateBadges() {
  const b = document.getElementById('badge-unclassified');
  if (b) {
    const n = state.loaded ? unclassifiedDocuments().length : 0;
    b.textContent = String(n);
    b.classList.toggle('zero', n === 0);
  }
  updateSpaceBanner();
}

/** Avviso quando il cestino o lo spazio totale superano le soglie (apps/tabshelf/js/config.js). */
function updateSpaceBanner() {
  if (!state.loaded) return;
  const sp = spaceUsage();
  const msgs = [];
  if (sp.trash > SPACE.trashWarnBytes) {
    msgs.push(`Il cestino occupa <strong>${formatBytes(sp.trash)}</strong>: <a href="#/cestino">svuotalo</a> per liberare spazio.`);
  }
  if (sp.total > SPACE.quotaBytes * SPACE.quotaWarnRatio) {
    msgs.push(`Stai usando <strong>${formatBytes(sp.total)}</strong> su ${formatBytes(SPACE.quotaBytes)} disponibili nel piano gratuito.`);
  }
  setBanner('space', msgs.length ? `⚠ ${msgs.join(' ')}` : '');
}

/* ================================================================ USCITA */

function homeUrl() {
  return window.Toolbox ? window.Toolbox.homeUrl() : '../../index.html';
}

async function doSignOut() {
  session.user = null;
  await signOut();
  if (window.Toolbox) await window.Toolbox.signOut();
  await clearLocalCache();
  location.href = homeUrl();
}

async function doDisconnect() {
  const ok = await confirmDialog('Questo dispositivo verrà scollegato dal progetto Supabase: dovrai collegarlo di nuovo dalla home della Toolbox. I documenti online non vengono toccati.',
    { title: 'Scollega dispositivo', ok: 'Scollega', danger: true });
  if (!ok) return;
  try { if (session.user) await signOut(); } catch { /* niente */ }
  await clearLocalCache();
  clearConfig();
  location.href = homeUrl();
}

/* ================================================================ FILE TRASCINATI E ERRORI */

/* File trascinati su una pagina della Libreria: si va in «Carica» (invece di aprirli nel browser). */
window.addEventListener('dragover', (e) => {
  if (document.body.classList.contains('sec-lib') && session.user && [...(e.dataTransfer?.types || [])].includes('Files')) e.preventDefault();
});
window.addEventListener('drop', (e) => {
  if (!document.body.classList.contains('sec-lib') || !session.user || !e.dataTransfer?.files?.length) return;
  e.preventDefault();
  const main = document.getElementById('main');
  if (main && main.dataset.route === 'carica') return; // ci pensa la pagina Carica
  addFiles(e.dataTransfer.files);
  location.hash = '#/carica';
});

// Errori imprevisti nella Libreria: li mostriamo invece di lasciare la pagina «muta» (come in TabShelf).
window.addEventListener('unhandledrejection', (e) => {
  if (!document.body.classList.contains('sec-lib')) return;
  if (e.reason && e.reason.name === 'AbortError') return;
  toastError(e.reason);
});
