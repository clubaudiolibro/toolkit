/**
 * session.js — la sessione di pratica in corso.
 *
 * Lo stato vive in questo browser (localStorage), così una sessione sopravvive a un ricaricamento o a un
 * cambio di scheda; ogni passo (inizio, esercizio fatto o saltato, fine) va anche su Supabase
 * (totalguitar_sessioni e totalguitar_esecuzioni).
 *
 * Forma: { id, startedAt, plannedMinutes, current, items: [Item], timer: { acc, since } }
 *   Item = { key, kind, id, title, variante, sottoId, minutes, status ('todo'|'done'|'skipped'), spentSec, startedAt }
 *   timer.acc = secondi già contati per l'esercizio attuale; timer.since = ms dell'ultimo avvio (null = in pausa)
 */
import { save } from './data.js';

const KEY = 'totalguitar.sessione.v1';

let active = read();

function read() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    return s && Array.isArray(s.items) ? s : null;
  } catch (e) { return null; }
}
function persist() {
  try {
    if (active) localStorage.setItem(KEY, JSON.stringify(active)); else localStorage.removeItem(KEY);
  } catch (e) { /* memoria del browser non disponibile: la sessione vale finché la pagina resta aperta */ }
}

export const get = () => active;
export const current = () => (active ? active.items[active.current] || null : null);

const pick = (c) => ({
  key: c.key, kind: c.kind, id: c.id, title: c.title, variante: c.variante, sottoId: c.sottoId,
  minutes: c.minutes, status: 'todo', spentSec: 0, startedAt: null,
});

/** Avvia una sessione con la routine scelta. */
export async function start(routine, plannedMinutes) {
  active = {
    id: crypto.randomUUID(), startedAt: new Date().toISOString(), plannedMinutes,
    current: 0, items: routine.map(pick), timer: { acc: 0, since: null },
  };
  persist();
  await saveSession();
  return active;
}

/** Aggiunge esercizi alla sessione («Hai ancora tempo?») e va al primo nuovo. */
export async function extend(routine, minutes) {
  if (!active) return;
  active.plannedMinutes += minutes;
  active.current = active.items.length;
  active.items.push(...routine.map(pick));
  active.timer = { acc: 0, since: null };
  persist();
  await saveSession();
}

/* ---------------------------------------------------------------- timer */

export function elapsedSec() {
  if (!active) return 0;
  const t = active.timer;
  return t.acc + (t.since ? (Date.now() - t.since) / 1000 : 0);
}
export const running = () => !!(active && active.timer.since);

export function resume() {
  if (!active || active.timer.since) return;
  const it = current();
  if (it && !it.startedAt) it.startedAt = new Date().toISOString();
  active.timer.since = Date.now();
  persist();
}
export function pause() {
  if (!active || !active.timer.since) return;
  active.timer.acc = elapsedSec();
  active.timer.since = null;
  persist();
}

/* ---------------------------------------------------------------- avanzamento */

/**
 * Chiude l'esercizio attuale (fatto o saltato) e passa al successivo.
 * extra = { valore, metriche, nota, trainerSessionId } (solo per «fatto»).
 */
export async function finishCurrent(status, extra = {}) {
  const it = current();
  if (!it) return;
  const sec = elapsedSec();
  it.status = status;
  it.spentSec = Math.round(sec);
  active.timer = { acc: 0, since: null };
  active.current++;
  persist();
  await save('esecuzioni', {
    id: crypto.randomUUID(),
    sessione_id: active.id,
    esercizio_id: it.kind === 'esercizio' ? it.id : null,
    document_id: it.kind === 'tab' ? it.id : null,
    sottobiettivo_id: it.sottoId || null,
    minuti: Math.round(sec / 6) / 10,
    valore: extra.valore ?? null,
    metriche: extra.metriche || {},
    nota: extra.nota || '',
    saltato: status === 'skipped',
    trainer_sessione_id: extra.trainerSessionId || null,
    creata_il: new Date().toISOString(),
  });
  await saveSession();
}

/** Minuti effettivi della sessione (esercizi chiusi + quello in corso). */
export function minutesSoFar() {
  if (!active) return 0;
  const closed = active.items.reduce((s, it) => s + (it.status !== 'todo' ? it.spentSec : 0), 0);
  return (closed + (current() ? elapsedSec() : 0)) / 60;
}

function saveSession(finished = false) {
  return save('sessioni', {
    id: active.id, iniziata_il: active.startedAt, finita_il: finished ? new Date().toISOString() : null,
    minuti_previsti: Math.min(600, active.plannedMinutes), minuti_effettivi: Math.round(minutesSoFar() * 10) / 10,
  });
}

/** Chiude la sessione (gli esercizi non fatti restano non fatti) e la toglie da questo browser. */
export async function end() {
  if (!active) return null;
  pause();
  const summary = { ...active, minutes: minutesSoFar() };
  try { await saveSession(true); } finally { active = null; persist(); }
  return summary;
}

/** Abbandona senza salvare la fine (es. sessione rimasta aperta giorni fa e già salvata passo passo). */
export function discard() { active = null; persist(); }
