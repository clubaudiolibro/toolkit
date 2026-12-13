/**
 * stats.js — record personali e storico, calcolati dalle sessioni salvate (nessun DOM).
 *
 * Una sessione è { id, esercizio, config, impostazioni, metriche, dettagli, creata_il }.
 * metriche dei quiz: { total, correct, accuracy (0..1), avgMs }; scale: { bpm }; scale maggiori: + mastered (0..1).
 * I record non si salvano a parte: si ricalcolano sempre dalle sessioni, così non possono «sbagliarsi».
 */

/** Sotto questo numero di domande una sessione non vale per il record di precisione. */
export const MIN_FOR_RECORD = 10;
/** Per il record di velocità la sessione deve essere quasi senza errori. */
export const FAST_MIN_ACCURACY = 0.9;

const byDate = (a, b) => (Date.parse(a.creata_il) || 0) - (Date.parse(b.creata_il) || 0);

export function sessionsOf(sessions, esercizio, filter = null) {
  return sessions.filter(s => s.esercizio === esercizio && (!filter || filter(s))).sort(byDate);
}

/** Record dei quiz: migliore precisione e miglior tempo medio (con precisione ≥ 90%). */
export function quizRecord(list) {
  let bestAcc = null, bestFast = null;
  for (const s of list) {
    const m = s.metriche || {};
    if (!(m.total >= MIN_FOR_RECORD)) continue;
    if (!bestAcc || m.accuracy > bestAcc.accuracy || (m.accuracy === bestAcc.accuracy && m.avgMs < bestAcc.avgMs)) bestAcc = { ...m, at: s.creata_il };
    if (m.accuracy >= FAST_MIN_ACCURACY && m.avgMs > 0 && (!bestFast || m.avgMs < bestFast.avgMs)) bestFast = { ...m, at: s.creata_il };
  }
  return { bestAcc, bestFast, count: list.length };
}

/** Record del metronomo: BPM più alto per ogni configurazione (scala + posizione + suddivisione). */
export function bpmRecords(list) {
  const out = {};
  for (const s of list) {
    const bpm = s.metriche && s.metriche.bpm;
    if (!bpm) continue;
    if (!out[s.config] || bpm > out[s.config].bpm) out[s.config] = { bpm, at: s.creata_il };
  }
  return out;
}

/** Storico per il grafico: [{ t, v }] (t = data ISO, v = valore). */
export function series(list, value) {
  return list.map(s => ({ t: s.creata_il, v: value(s) })).filter(p => p.v != null && isFinite(p.v));
}

/** Somma i dettagli per una chiave: { chiave: { n, ok, ms } } (es. precisione per intervallo o per tipo di accordo). */
export function breakdown(list, keyOf, filter = null) {
  const out = {};
  for (const s of list) {
    for (const d of s.dettagli || []) {
      if (filter && !filter(d, s)) continue;
      const k = keyOf(d, s);
      if (k == null) continue;
      const b = out[k] || (out[k] = { n: 0, ok: 0, ms: 0, msN: 0 });
      b.n++;
      if (d.ok) b.ok++;
      if (d.ms > 0) { b.ms += d.ms; b.msN++; }
    }
  }
  for (const b of Object.values(out)) { b.accuracy = b.n ? b.ok / b.n : 0; b.avgMs = b.msN ? b.ms / b.msN : 0; }
  return out;
}

/** Tabella delle confusioni degli accordi: { giusto: { risposta: volte } }, solo gli errori. */
export function confusions(list) {
  const out = {};
  for (const s of list) {
    for (const d of s.dettagli || []) {
      if (d.ok || !d.type || !d.answer) continue;
      const row = out[d.type] || (out[d.type] = {});
      row[d.answer] = (row[d.answer] || 0) + 1;
    }
  }
  return out;
}

/** Metriche di una sessione di quiz a partire dalle risposte [{ ok, ms }]. */
export function quizMetrics(answers) {
  const total = answers.length;
  const correct = answers.filter(a => a.ok).length;
  const times = answers.filter(a => a.ms > 0).map(a => a.ms);
  // tempo medio per risposta (cioè già diviso per il numero di domande), a decimi di secondo
  const avgMs = times.length ? Math.max(100, Math.round(times.reduce((x, y) => x + y, 0) / times.length / 100) * 100) : 0;
  return { total, correct, accuracy: total ? correct / total : 0, avgMs };
}

/**
 * Tentativi sul manico (per la mappa dei punti deboli), in ordine cronologico.
 * `ids` = esercizi da includere: di base entrambi (per la scelta delle domande); la mappa in Progressi ne passa uno solo.
 */
export function fretAttempts(sessions, ids = ['trova-nota', 'che-nota']) {
  const out = [];
  for (const s of sessions.filter(x => ids.includes(x.esercizio)).sort(byDate)) {
    for (const d of s.dettagli || []) if (d.s && d.f != null) out.push({ s: d.s, f: d.f, ok: !!d.ok, ms: d.ms || 0 });
  }
  return out;
}
