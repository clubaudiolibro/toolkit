/**
 * records.js — testo del record attuale di ogni esercizio (card della home e pagina Progressi).
 */
import { quizRecord, bpmRecords, sessionsOf } from '../engine/stats.js';
import { majorDeck } from '../engine/quiz.js';
import { mastered } from '../engine/leitner.js';
import { positionLabel, TRAIN_SCALES } from '../engine/neck.js';
import { pct, secs } from '../ui.js';
import * as store from '../store.js';

/** Note per beat (1 o 2). 3 e 4 esistono solo nei record salvati prima della semplificazione del metronomo. */
export const SUBDIV_LABEL = { 1: '1 nota per beat', 2: '2 note per beat', 3: 'terzine', 4: 'semicrome' };

/** Stato delle flashcard: { id: { level, next } }. */
export function cardStates() {
  const out = {};
  for (const k of store.statoKeys('fc:')) out[k.slice(3)] = store.getStato(k);
  return out;
}

export function configLabel(config) {
  const [scale, pos, sub] = config.split('|');
  if (!TRAIN_SCALES[scale]) return config;
  return `${TRAIN_SCALES[scale].label} · ${positionLabel(scale, pos === 'all' ? 'all' : Number(pos))} · ${SUBDIV_LABEL[sub] || sub}`;
}

/** { main, sub } da mostrare; main = null se non c'è ancora un record. */
export function recordSummary(ex) {
  const list = sessionsOf(store.sessions(), ex);
  if (ex === 'scale') {
    const rec = bpmRecords(list);
    const entries = Object.entries(rec).sort((a, b) => b[1].bpm - a[1].bpm);
    if (!entries.length) return { main: null, sub: 'Ancora nessun record' };
    return { main: entries[0][1].bpm + ' BPM', sub: configLabel(entries[0][0]) + (entries.length > 1 ? ` · ${entries.length} record` : '') };
  }
  if (ex === 'scale-maggiori') {
    const m = mastered(majorDeck(), cardStates());
    return { main: list.length || m ? pct(m) : null, sub: list.length || m ? 'carte padroneggiate' : 'Ancora nessuna sessione' };
  }
  const r = quizRecord(list);
  if (!r.bestAcc) return { main: null, sub: list.length ? 'Il record conta da 10 domande' : 'Ancora nessuna sessione' };
  return { main: pct(r.bestAcc.accuracy), sub: r.bestFast ? 'più veloce: ' + secs(r.bestFast.avgMs) + ' di media' : 'tempo medio ' + secs(r.bestAcc.avgMs) };
}
