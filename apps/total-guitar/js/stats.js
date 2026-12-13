/**
 * stats.js — conti per la scheda Progressi (nessun DOM, testabile).
 * Fonti: totalguitar_sessioni (minuti), totalguitar_esecuzioni (minuti e progresso a fine esercizio),
 * totalguitar_path_esercizi (a quali Path appartiene un esercizio).
 */

const pad = (n) => String(n).padStart(2, '0');
/** Giorno locale AAAA-MM-GG di una data (ISO o Date). */
export function dayKey(d) {
  const x = d instanceof Date ? d : new Date(d);
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
}
/** Lunedì (locale) della settimana di una data. */
export function weekStart(d) {
  const x = new Date(d instanceof Date ? d : new Date(d));
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}

const live = (rows) => rows.filter((r) => !r.deleted_at);

/** Minuti per giorno (Map giorno → minuti) dalle sessioni. */
export function minutesByDay(sessioni) {
  const m = new Map();
  for (const s of live(sessioni)) {
    const k = dayKey(s.iniziata_il);
    m.set(k, (m.get(k) || 0) + (Number(s.minuti_effettivi) || 0));
  }
  return m;
}

/** Minuti delle ultime `weeks` settimane (la più vecchia per prima): [{ start: Date, minutes }]. */
export function weeklyMinutes(sessioni, weeks = 12, now = new Date()) {
  const first = weekStart(now);
  first.setDate(first.getDate() - 7 * (weeks - 1));
  const out = Array.from({ length: weeks }, (_, i) => { const d = new Date(first); d.setDate(d.getDate() + 7 * i); return { start: d, minutes: 0 }; });
  for (const s of live(sessioni)) {
    const i = Math.round((weekStart(s.iniziata_il) - first) / (7 * 86400000));
    if (i >= 0 && i < weeks) out[i].minutes += Number(s.minuti_effettivi) || 0;
  }
  return out;
}

/** Giorni di un mese in settimane da lunedì a domenica (null = fuori mese). month: 0–11. */
export function monthGrid(year, month) {
  const first = new Date(year, month, 1);
  const lead = (first.getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const cells = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => new Date(year, month, i + 1))];
  while (cells.length % 7) cells.push(null);
  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/** Minuti totali delle sessioni da `since` (Date) in poi. */
export function minutesSince(sessioni, since) {
  return live(sessioni).filter((s) => new Date(s.iniziata_il) >= since).reduce((a, s) => a + (Number(s.minuti_effettivi) || 0), 0);
}

/**
 * Minuti per Path dalle esecuzioni da `since` in poi. Un esercizio in più Path divide i suoi minuti in parti
 * uguali; senza Path finisce in «nessuno». pathsOf(esercizioId) → [pathId].
 */
export function timePerPath(esecuzioni, pathsOf, since) {
  const m = new Map();
  for (const x of live(esecuzioni)) {
    if (x.saltato || !x.esercizio_id || new Date(x.creata_il) < since) continue;
    const ps = pathsOf(x.esercizio_id);
    const keys = ps.length ? ps : ['nessuno'];
    for (const k of keys) m.set(k, (m.get(k) || 0) + (Number(x.minuti) || 0) / keys.length);
  }
  return m;
}

/** Progresso registrato a fine esercizio nel tempo: [{ t, v (0–100) }] in ordine. */
export function progressSeries(esecuzioni, esId) {
  return live(esecuzioni).filter((x) => x.esercizio_id === esId && !x.saltato && x.progresso != null)
    .sort((a, b) => Date.parse(a.creata_il) - Date.parse(b.creata_il))
    .map((x) => ({ t: x.creata_il, v: Number(x.progresso) }));
}

/**
 * Progresso di un Path nel tempo: per ogni giorno in cui si è fatto uno dei suoi esercizi, la media
 * dell'ultimo progresso noto di ciascun esercizio (0 se mai registrato). [{ t: 'AAAA-MM-GG', v }].
 */
export function pathSeries(esIds, esecuzioni) {
  if (!esIds.length) return [];
  const ids = new Set(esIds);
  const rows = live(esecuzioni).filter((x) => ids.has(x.esercizio_id) && !x.saltato && x.progresso != null)
    .sort((a, b) => Date.parse(a.creata_il) - Date.parse(b.creata_il));
  const last = new Map();
  const byDay = new Map();
  for (const x of rows) {
    last.set(x.esercizio_id, Number(x.progresso));
    const avg = esIds.reduce((a, id) => a + (last.get(id) || 0), 0) / esIds.length;
    byDay.set(dayKey(x.creata_il), Math.round(avg));
  }
  return [...byDay].map(([t, v]) => ({ t, v }));
}
