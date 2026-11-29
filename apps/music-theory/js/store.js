/**
 * store.js — progressi dell'utente: prima nel browser, poi su Supabase.
 *
 * Ogni modifica viene salvata subito in questo browser (localStorage) e messa in coda;
 * la coda viene inviata a Supabase appena possibile (subito, al ritorno della rete,
 * quando l'app torna in primo piano e ogni 60 secondi). Se Supabase non risponde l'app
 * resta utilizzabile e sincronizza dopo. Tra due dispositivi vince la modifica più recente
 * (campo updated_at); una lezione completata resta completata.
 *
 * Tabelle (supabase/music-theory.sql): musictheory_lezioni, musictheory_schede, musictheory_impostazioni.
 */
import { SCHEMA_VERSION } from './config.js';

const AUTH_KEY = 'tabshelf.auth';            // sessione del login unico della Toolbox
const NOTATION_KEY = 'musictheory.notation';      // copia rapida della notazione (vale anche prima del login)

let client = null;
let userId = null;
let key = null;
let state = emptyState();
let syncing = null;
const listeners = new Set();
export const sync = { status: 'local', pending: 0, message: '', dbMissing: false };

function emptyState() {
  return {
    lessons: {}, cards: {},
    settings: { notation: readNotation(), unlocked: [], updated_at: null },
    queue: { lessons: [], cards: [], settings: false },
  };
}

function readNotation() { try { return localStorage.getItem(NOTATION_KEY) === 'it' ? 'it' : 'anglo'; } catch (e) { return 'anglo'; } }
export function getNotation() { return state.settings.notation === 'it' ? 'it' : 'anglo'; }
export function getState() { return state; }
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
  location.replace(home + '?next=' + encodeURIComponent('apps/music-theory/'));
}

/**
 * Avvio: identifica l'utente (anche senza rete, dalla sessione salvata), carica i dati del browser.
 * Restituisce false se non c'è nessun accesso (rimanda alla home).
 */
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
  key = 'musictheory.v1.' + userId;
  try {
    const saved = JSON.parse(localStorage.getItem(key) || 'null');
    if (saved && saved.lessons) {
      state = { ...emptyState(), ...saved, queue: { ...emptyState().queue, ...(saved.queue || {}) } };
      state.settings = { ...emptyState().settings, ...(saved.settings || {}) };
    }
  } catch (e) { /* dati locali illeggibili: si riparte dal cloud */ }
  updatePending();
  setInterval(() => syncNow(), 60000);
  window.addEventListener('online', () => syncNow(true));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncNow(true); });
  return true;
}

/* ---------- Modifiche ---------- */

const now = () => new Date().toISOString();

function enqueue(kind, id) {
  if (kind === 'settings') state.queue.settings = true;
  else if (!state.queue[kind].includes(id)) state.queue[kind].push(id);
  updatePending();
  persist();
  syncNow();
}

/** Lezione completata (la prima volta) + nuove schede di ripasso. */
export function completeLesson(lessonId, cards) {
  if (state.lessons[lessonId]) return false;
  const t = now();
  state.lessons[lessonId] = { completed_at: t, updated_at: t };
  for (const c of cards) {
    if (state.cards[c.id]) continue;
    const { id, ...rest } = c;
    state.cards[id] = { ...rest, updated_at: t };
    if (!state.queue.cards.includes(id)) state.queue.cards.push(id);
  }
  enqueue('lessons', lessonId);
  emit('lessons');
  return true;
}

export function saveCard(card) {
  const { id, ...rest } = card;
  state.cards[id] = { ...rest, updated_at: now() };
  enqueue('cards', id);
  emit('cards');
}

export function setSetting(name, value) {
  state.settings = { ...state.settings, [name]: value, updated_at: now() };
  if (name === 'notation') { try { localStorage.setItem(NOTATION_KEY, value); } catch (e) { /* niente */ } }
  enqueue('settings');
  emit('settings');
}

/** Aggiunge percorsi allo sblocco permanente (non toglie mai). */
export function rememberUnlocked(ids) {
  const set = new Set(state.settings.unlocked || []);
  const before = set.size;
  ids.forEach(i => set.add(i));
  if (set.size !== before) setSetting('unlocked', [...set]);
}

/* ---------- Sincronizzazione ---------- */

function updatePending() {
  sync.pending = state.queue.lessons.length + state.queue.cards.length + (state.queue.settings ? 1 : 0);
}

function setStatus(status, message = '') {
  sync.status = status; sync.message = message;
  emit('sync');
}

function check(res) {
  if (res && res.error) { const e = new Error(res.error.message || 'Errore'); e.code = res.error.code; throw e; }
  return res ? res.data : null;
}

function isMissingDb(e) {
  return e && (e.code === 'PGRST202' || e.code === 'PGRST205' || e.code === '42P01' || /could not find|does not exist/i.test(e.message || ''));
}

/** Scarica i dati dal cloud e li unisce a quelli del browser, poi invia la coda. */
export async function pull() {
  if (!client && window.Toolbox && userId !== 'locale') {
    try { client = await window.Toolbox.getClient(); } catch (e) { /* ancora senza rete */ }
  }
  if (!client || userId === 'locale') { setStatus(userId === 'locale' ? 'local' : 'offline'); return; }
  try {
    const v = check(await client.rpc('musictheory_schema_version'));
    if (v == null || v < SCHEMA_VERSION) { sync.dbMissing = true; setStatus('error', 'Database da preparare'); return; }
    sync.dbMissing = false;
    const [lez, sch, imp] = await Promise.all([
      fetchAll('musictheory_lezioni', 'lesson_id'),
      fetchAll('musictheory_schede', 'card_id'),
      client.from('musictheory_impostazioni').select('*').maybeSingle().then(check),
    ]);
    merge(lez, sch, imp);
    persist();
    setStatus('ok');
    await flush();
    emit('pull');
  } catch (e) {
    console.warn('Sincronizzazione non riuscita', e);
    if (isMissingDb(e)) { sync.dbMissing = true; setStatus('error', 'Database da preparare'); return; }
    setStatus('offline', 'Supabase non risponde: i progressi restano su questo dispositivo e verranno inviati dopo.');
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

function merge(lez, sch, imp) {
  for (const r of lez) {
    const mine = state.lessons[r.lesson_id];
    if (!mine) state.lessons[r.lesson_id] = { completed_at: r.completed_at, updated_at: r.updated_at };
    else if (later(mine.completed_at, r.completed_at)) mine.completed_at = r.completed_at;   // vale la prima volta
  }
  for (const r of sch) {
    const mine = state.cards[r.card_id];
    if (mine && !later(r.updated_at, mine.updated_at)) continue;      // la mia è più recente: resta in coda
    state.cards[r.card_id] = {
      lesson_id: r.lesson_id, box: r.box, due: r.due, reviews: r.reviews, lapses: r.lapses,
      last_review: r.last_review, updated_at: r.updated_at,
    };
    state.queue.cards = state.queue.cards.filter(x => x !== r.card_id);
  }
  if (imp && later(imp.updated_at, state.settings.updated_at)) {
    const d = imp.dati || {};
    const unlocked = [...new Set([...(state.settings.unlocked || []), ...(d.unlocked || [])])];
    state.settings = { ...state.settings, ...d, unlocked, updated_at: imp.updated_at };
    try { localStorage.setItem(NOTATION_KEY, getNotation()); } catch (e) { /* niente */ }
    state.queue.settings = unlocked.length !== (d.unlocked || []).length;
  }
  updatePending();
}

/** Invia la coda. */
async function flush() {
  if (!client || userId === 'locale' || sync.dbMissing) return;
  updatePending();
  if (!sync.pending) { setStatus('ok'); return; }
  setStatus('syncing');
  const q = state.queue;
  const lessons = q.lessons.filter(id => state.lessons[id]).map(id => ({
    user_id: userId, lesson_id: id, completed_at: state.lessons[id].completed_at, updated_at: state.lessons[id].updated_at || now(),
  }));
  const cards = q.cards.filter(id => state.cards[id]).map(id => {
    const c = state.cards[id];
    return { user_id: userId, card_id: id, lesson_id: c.lesson_id, box: c.box, due: c.due, reviews: c.reviews || 0,
      lapses: c.lapses || 0, last_review: c.last_review, updated_at: c.updated_at || now() };
  });
  const sentAt = { lessons: [...q.lessons], cards: cards.map(c => [c.card_id, c.updated_at]), settings: state.settings.updated_at };
  if (lessons.length) check(await client.from('musictheory_lezioni').upsert(lessons, { onConflict: 'user_id,lesson_id', ignoreDuplicates: true }));
  for (let i = 0; i < cards.length; i += 500) {
    check(await client.from('musictheory_schede').upsert(cards.slice(i, i + 500), { onConflict: 'user_id,card_id' }));
  }
  if (q.settings) {
    const { updated_at, ...dati } = state.settings;
    check(await client.from('musictheory_impostazioni').upsert({ user_id: userId, dati, updated_at: updated_at || now() }, { onConflict: 'user_id' }));
  }
  // togli dalla coda solo ciò che non è cambiato nel frattempo
  q.lessons = q.lessons.filter(id => !sentAt.lessons.includes(id));
  const sent = new Map(sentAt.cards);
  q.cards = q.cards.filter(id => !(sent.has(id) && state.cards[id] && state.cards[id].updated_at === sent.get(id)));
  if (q.settings && state.settings.updated_at === sentAt.settings) q.settings = false;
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
      else setStatus('offline', 'Supabase non risponde: i progressi restano su questo dispositivo e verranno inviati dopo.');
    } finally { syncing = null; }
  })();
  return syncing;
}

export const isLocalOnly = () => userId === 'locale';
