/**
 * store.js — dati dell'utente: prima nel browser, poi su Supabase.
 *
 * Ogni modifica viene salvata subito in questo browser (localStorage) e messa in coda; la coda viene
 * inviata a Supabase appena possibile (subito, al ritorno della rete, quando l'app torna in primo piano
 * e ogni 60 secondi). Se Supabase non risponde l'app resta utilizzabile e invia dopo.
 *
 * Tabelle (supabase/guitar-trainer.sql):
 *   guitartrainer_sessioni  sessioni finite (si aggiungono e basta: tra dispositivi si sommano)
 *   guitartrainer_stato     chiave → dati (impostazioni, ultime impostazioni degli esercizi, flashcard);
 *                           tra due dispositivi vince la modifica più recente (updated_at).
 */
import { SCHEMA_VERSION } from './config.js';

const AUTH_KEY = 'tabshelf.auth';                  // sessione del login unico della Toolbox
const QUICK_KEY = 'guitartrainer.impostazioni';    // copia rapida delle impostazioni (valgono anche prima del login)
const T_SESSIONS = 'guitartrainer_sessioni';
const T_STATE = 'guitartrainer_stato';

let client = null;
let userId = null;
let key = null;
let state = emptyState();
let syncing = null;
const listeners = new Set();
export const sync = { status: 'local', pending: 0, message: '', dbMissing: false };

function emptyState() { return { sessions: {}, stato: {}, queue: { sessions: [], stato: [] } }; }

export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit(what) { for (const fn of listeners) { try { fn(what); } catch (e) { console.error(e); } } }

function persist() {
  if (!key) return;
  try { localStorage.setItem(key, JSON.stringify(state)); } catch (e) { console.warn('Salvataggio locale non riuscito', e); }
}

function localUserId() {
  try {
    const s = JSON.parse(localStorage.getItem(AUTH_KEY) || 'null');
    return (s && s.user && s.user.id) || null;
  } catch (e) { return null; }
}

function homeRedirect() {
  const home = window.Toolbox ? window.Toolbox.homeUrl() : '../../index.html';
  location.replace(home + '?next=' + encodeURIComponent('apps/guitar-trainer/'));
}

/** Avvio: identifica l'utente (anche senza rete, dalla sessione salvata) e carica i dati del browser. */
export async function init() {
  let user = null;
  try {
    if (window.Toolbox) {
      client = await window.Toolbox.getClient();
      user = client ? await window.Toolbox.getUser() : null;
    }
  } catch (e) { console.warn('Supabase non raggiungibile: uso i dati del browser', e); }
  userId = (user && user.id) || localUserId();
  if (!userId) {
    if (location.protocol === 'file:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1') userId = 'locale';
    else { homeRedirect(); return false; }
  }
  key = 'guitartrainer.v1.' + userId;
  try {
    const saved = JSON.parse(localStorage.getItem(key) || 'null');
    if (saved && saved.sessions) state = { ...emptyState(), ...saved, queue: { ...emptyState().queue, ...(saved.queue || {}) } };
  } catch (e) { /* dati locali illeggibili: si riparte dal cloud */ }
  updatePending();
  setInterval(() => syncNow(), 60000);
  window.addEventListener('online', () => syncNow(true));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncNow(true); });
  return true;
}

/* ---------- Lettura ---------- */

export function sessions() { return Object.values(state.sessions); }
export function getStato(k, fallback = null) { const r = state.stato[k]; return r ? r.dati : fallback; }
export function statoKeys(prefix) { return Object.keys(state.stato).filter(k => k.startsWith(prefix)); }

/** Impostazioni generali: notazione ('anglo' | 'it'), volume (0..1), tasti (12..15). */
const DEFAULT_SETTINGS = { notation: 'anglo', volume: 0.8, frets: 12 };
export function settings() {
  let quick = {};
  try { quick = JSON.parse(localStorage.getItem(QUICK_KEY) || '{}'); } catch (e) { /* niente */ }
  return { ...DEFAULT_SETTINGS, ...quick, ...(getStato('impostazioni') || {}) };
}
export const getNotation = () => (settings().notation === 'it' ? 'it' : 'anglo');

/** Ultime impostazioni usate in un esercizio. */
export const getLast = (ex, defaults) => ({ ...defaults, ...(getStato('ultimo:' + ex) || {}) });

/* ---------- Modifiche ---------- */

const now = () => new Date().toISOString();

function enqueue(kind, id) {
  if (!state.queue[kind].includes(id)) state.queue[kind].push(id);
  updatePending();
  persist();
  syncNow();
}

export function setStato(k, dati, silent = false) {
  state.stato[k] = { dati, updated_at: now() };
  enqueue('stato', k);
  if (!silent) emit('stato');
}

/** Più chiavi insieme (es. le flashcard di una sessione): un solo salvataggio. */
export function setStatoMany(entries) {
  const t = now();
  for (const [k, dati] of entries) {
    state.stato[k] = { dati, updated_at: t };
    if (!state.queue.stato.includes(k)) state.queue.stato.push(k);
  }
  updatePending(); persist(); syncNow();
  emit('stato');
}

export function setSettings(patch) {
  const next = { ...settings(), ...patch };
  try { localStorage.setItem(QUICK_KEY, JSON.stringify(next)); } catch (e) { /* niente */ }
  setStato('impostazioni', next, true);
  emit('settings');
}

export function setLast(ex, obj) { setStato('ultimo:' + ex, obj, true); }

function uuid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Salva una sessione finita: { esercizio, config, impostazioni, metriche, dettagli }. */
export function addSession(s) {
  const row = { id: uuid(), config: '', impostazioni: {}, metriche: {}, dettagli: [], ...s, creata_il: now() };
  state.sessions[row.id] = row;
  enqueue('sessions', row.id);
  emit('sessions');
  return row;
}

/* ---------- Sincronizzazione ---------- */

function updatePending() { sync.pending = state.queue.sessions.length + state.queue.stato.length; }

function setStatus(status, message = '') { sync.status = status; sync.message = message; emit('sync'); }

function check(res) {
  if (res && res.error) { const e = new Error(res.error.message || 'Errore'); e.code = res.error.code; throw e; }
  return res ? res.data : null;
}

function isMissingDb(e) {
  return e && (e.code === 'PGRST202' || e.code === 'PGRST205' || e.code === '42P01' || /could not find|does not exist/i.test(e.message || ''));
}

/** Scarica i dati dal cloud, li unisce a quelli del browser, poi invia la coda. */
export async function pull() {
  if (!client && window.Toolbox && userId !== 'locale') {
    try { client = await window.Toolbox.getClient(); } catch (e) { /* ancora senza rete */ }
  }
  if (!client || userId === 'locale') { setStatus(userId === 'locale' ? 'local' : 'offline'); return; }
  try {
    const v = check(await client.rpc('guitartrainer_schema_version'));
    if (v == null || v < SCHEMA_VERSION) { sync.dbMissing = true; setStatus('error', 'Database da preparare'); return; }
    sync.dbMissing = false;
    const [ses, sta] = await Promise.all([fetchAll(T_SESSIONS, 'id'), fetchAll(T_STATE, 'chiave')]);
    merge(ses, sta);
    persist();
    setStatus('ok');
    await flush();
    emit('pull');
  } catch (e) {
    console.warn('Sincronizzazione non riuscita', e);
    if (isMissingDb(e)) { sync.dbMissing = true; setStatus('error', 'Database da preparare'); return; }
    setStatus('offline', 'Supabase non risponde: i dati restano su questo dispositivo e verranno inviati dopo.');
  }
}

async function fetchAll(table, order) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const data = check(await client.from(table).select('*').order(order).range(from, from + 999));
    out.push(...data);
    if (data.length < 1000) break;
  }
  return out;
}

const later = (a, b) => (Date.parse(a || 0) || 0) > (Date.parse(b || 0) || 0);

function merge(ses, sta) {
  for (const r of ses) {
    if (state.sessions[r.id]) continue;
    const { user_id, ...row } = r;
    state.sessions[r.id] = row;
  }
  for (const r of sta) {
    const mine = state.stato[r.chiave];
    if (mine && !later(r.updated_at, mine.updated_at)) continue;       // la mia è più recente: resta in coda
    state.stato[r.chiave] = { dati: r.dati, updated_at: r.updated_at };
    state.queue.stato = state.queue.stato.filter(x => x !== r.chiave);
  }
  const imp = getStato('impostazioni');
  if (imp) { try { localStorage.setItem(QUICK_KEY, JSON.stringify(imp)); } catch (e) { /* niente */ } }
  updatePending();
}

/** Invia la coda. */
async function flush() {
  if (!client || userId === 'locale' || sync.dbMissing) return;
  updatePending();
  if (!sync.pending) { setStatus('ok'); return; }
  setStatus('syncing');
  const q = state.queue;
  const rows = q.sessions.filter(id => state.sessions[id]).map(id => ({ ...state.sessions[id], user_id: userId }));
  const stati = q.stato.filter(k => state.stato[k]).map(k => ({ user_id: userId, chiave: k, dati: state.stato[k].dati, updated_at: state.stato[k].updated_at }));
  const sentStato = new Map(stati.map(r => [r.chiave, r.updated_at]));
  for (let i = 0; i < rows.length; i += 200) {
    check(await client.from(T_SESSIONS).upsert(rows.slice(i, i + 200), { onConflict: 'user_id,id', ignoreDuplicates: true }));
  }
  for (let i = 0; i < stati.length; i += 500) {
    check(await client.from(T_STATE).upsert(stati.slice(i, i + 500), { onConflict: 'user_id,chiave' }));
  }
  // togli dalla coda solo ciò che non è cambiato nel frattempo
  const sentIds = new Set(rows.map(r => r.id));
  q.sessions = q.sessions.filter(id => !sentIds.has(id));
  q.stato = q.stato.filter(k => !(sentStato.has(k) && state.stato[k] && state.stato[k].updated_at === sentStato.get(k)));
  updatePending();
  persist();
  setStatus(sync.pending ? 'syncing' : 'ok');
}

/** Sincronizza adesso (senza sovrapporre due invii). full = riscarica anche i dati dal cloud. */
export function syncNow(full = false) {
  if (syncing) return syncing;
  syncing = (async () => {
    try {
      if (!full && (sync.status === 'ok' || sync.status === 'syncing')) await flush();
      else await pull();
    } catch (e) {
      console.warn('Invio non riuscito', e);
      if (isMissingDb(e)) { sync.dbMissing = true; setStatus('error', 'Database da preparare'); }
      else setStatus('offline', 'Supabase non risponde: i dati restano su questo dispositivo e verranno inviati dopo.');
    } finally { syncing = null; }
  })();
  return syncing;
}

export const isLocalOnly = () => userId === 'locale';
