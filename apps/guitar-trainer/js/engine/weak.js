/**
 * weak.js — punti deboli del manico (condivisi da «Trova la nota» e «Che nota è»).
 *
 * Ogni risposta è un tentativo { s, f, ok, ms } (corda, tasto, giusta?, millisecondi).
 * Per ogni posizione contano gli ultimi RECENT tentativi: errori e lentezza (rispetto al tuo tempo
 * tipico, non a un tempo fisso). Le posizioni deboli pesano di più quando si pescano le domande.
 */
export const RECENT = 8;

export const key = (s, f) => s + '-' + f;

/** Statistiche per posizione da un elenco di tentativi in ordine cronologico. */
export function positionStats(attempts) {
  const by = new Map();
  for (const a of attempts) {
    const k = key(a.s, a.f);
    if (!by.has(k)) by.set(k, []);
    by.get(k).push(a);
  }
  const okTimes = attempts.filter(a => a.ok && a.ms > 0).map(a => a.ms).sort((x, y) => x - y);
  const typical = okTimes.length ? okTimes[Math.floor(okTimes.length / 2)] : 0;
  const out = new Map();
  for (const [k, list] of by) {
    const last = list.slice(-RECENT);
    const errors = last.filter(a => !a.ok).length;
    const times = last.filter(a => a.ok && a.ms > 0).map(a => a.ms);
    const avgMs = times.length ? times.reduce((x, y) => x + y, 0) / times.length : 0;
    const errRate = errors / last.length;
    const slow = typical && avgMs ? clamp(avgMs / typical - 1, 0, 1.5) : 0;
    out.set(k, { n: list.length, recent: last.length, errRate, avgMs, slow, score: errRate + 0.4 * slow });
  }
  return { byPos: out, typical };
}

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/** Peso di una posizione per la scelta delle domande. Mai vista = un po' più probabile (per coprire il manico). */
export function weight(stat) {
  if (!stat) return 2;
  return 1 + 5 * stat.errRate + 2.5 * stat.slow;
}

/** Livello per la mappa: 'none' (mai vista), 'good', 'mid', 'weak'. */
export function heat(stat) {
  if (!stat) return 'none';
  if (stat.score < 0.15) return 'good';
  if (stat.score < 0.45) return 'mid';
  return 'weak';
}

/**
 * Scelta pesata di una posizione tra quelle candidate ([{ s, f }]), evitando di ripetere `avoid`.
 */
export function pickWeighted(cands, byPos, avoid = null, rnd = Math.random) {
  const pool = cands.length > 1 && avoid ? cands.filter(c => !(c.s === avoid.s && c.f === avoid.f)) : cands;
  const ws = pool.map(c => weight(byPos.get(key(c.s, c.f))));
  const tot = ws.reduce((x, y) => x + y, 0);
  let r = rnd() * tot;
  for (let i = 0; i < pool.length; i++) { r -= ws[i]; if (r <= 0) return pool[i]; }
  return pool[pool.length - 1];
}
