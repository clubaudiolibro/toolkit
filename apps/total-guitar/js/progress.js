/**
 * progress.js — progresso (0…1) e «ultima volta» di ogni esercizio e tablatura (nessun DOM, testabile).
 *
 * Fonti:
 *   - esercizi interattivi: le sessioni di Guitar Trainer (guitartrainer_sessioni) dello stesso drill con le
 *     stesse impostazioni del preset (contano anche quelle fatte fuori da Total Guitar);
 *   - tablature: il voto di padronanza di TabShelf (1 → 0%, 5 → 100%);
 *   - esercizi liberi: l'ultimo valore registrato in una sessione di Total Guitar (BPM, voto o livello).
 * Regole complete: docs/TOTAL-GUITAR.md, sezione 5.
 */

/** Impostazioni che identificano «lo stesso esercizio» per ogni drill (le altre, es. il numero di domande, no). */
export const MATCH_FIELDS = {
  scale: ['scale', 'pos', 'sub'],                 // come il record di Guitar Trainer: la tonica non conta
  'trova-gradi': ['pc', 'scale', 'all', 'shapes', 'degrees'],
  'trova-nota': ['strings', 'from', 'to'],
  'che-nota': ['strings', 'from', 'to'],
  intervalli: ['mode', 'ids'],
  'accordi-orecchio': ['level'],
  'costruisci-accordo': ['level'],
  gradi: ['keys'],
  'scale-maggiori': [],
};

/** Quante sessioni recenti contano per la precisione. */
export const RECENT = 3;
export const BPM_DEFAULT = 100;

const norm = (v) => (Array.isArray(v) ? JSON.stringify([...v].map(String).sort()) : JSON.stringify(v ?? null));
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const time = (iso) => Date.parse(iso || 0) || 0;

/** La sessione di Guitar Trainer corrisponde al preset? I campi che il preset non ha valgono come «qualsiasi». */
export function sessionMatches(drill, preset, session) {
  if (!session || session.esercizio !== drill) return false;
  const imp = session.impostazioni || {};
  for (const f of MATCH_FIELDS[drill] || []) {
    if (!preset || preset[f] === undefined) continue;
    if (norm(preset[f]) !== norm(imp[f])) return false;
  }
  return true;
}

/** Sessioni di Guitar Trainer di un esercizio interattivo, dalla più vecchia alla più recente. */
export function trainerSessionsOf(es, trainerSessions) {
  return trainerSessions.filter((s) => sessionMatches(es.drill, es.preset || {}, s))
    .sort((a, b) => time(a.creata_il) - time(b.creata_il));
}

/** Progresso di un esercizio interattivo dalle sue sessioni (null = mai fatto). */
export function interactiveProgress(es, list) {
  if (!list.length) return null;
  const m = (s) => s.metriche || {};
  if (es.drill === 'scale') {
    const best = Math.max(0, ...list.map((s) => Number(m(s).bpm) || 0));
    return clamp01(best / (es.obiettivo_bpm || BPM_DEFAULT));
  }
  if (es.drill === 'scale-maggiori') {
    const last = list[list.length - 1];
    if (m(last).mastered != null) return clamp01(Number(m(last).mastered));
  }
  const recent = list.slice(-RECENT);
  if (es.drill === 'trova-gradi') {
    const vals = recent.map((s) => { const d = Number(m(s).degrees) || 0, e = Number(m(s).errors) || 0; return d + e ? d / (d + e) : 0; });
    return clamp01(vals.reduce((x, y) => x + y, 0) / vals.length);
  }
  const vals = recent.map((s) => Number(m(s).accuracy)).filter((x) => isFinite(x));
  return vals.length ? clamp01(vals.reduce((x, y) => x + y, 0) / vals.length) : 0;
}

/** Progresso da un valore registrato per un esercizio libero. */
export function freeProgress(es, valore) {
  if (valore == null || !isFinite(valore)) return null;
  if (es.misura === 'bpm') return clamp01(valore / (es.obiettivo_bpm || BPM_DEFAULT));
  if (es.misura === 'livelli') return clamp01(valore / (es.livelli || 5));
  return clamp01((valore - 1) / 4);       // voto 1…5
}

/** Progresso di una tablatura dal voto di padronanza (null se non ha voto). */
export const tabProgress = (mastery) => (mastery ? clamp01((Number(mastery) - 1) / 4) : null);

/**
 * Prepara le funzioni di lettura per tutti gli elementi.
 *   esercizi: righe di totalguitar_esercizi; docs: Map(id → documento TabShelf);
 *   trainerSessions: sessioni di Guitar Trainer; esecuzioni: righe di totalguitar_esecuzioni.
 * Restituisce { of(key) → { progress (0…1, mai fatto = 0), lastAt (ms o null), done (bool) } }.
 * key = 'e:<id esercizio>' oppure 't:<id documento>'.
 */
export function progressIndex({ esercizi = [], docs = new Map(), trainerSessions = [], esecuzioni = [] }) {
  const execByKey = new Map();
  for (const x of esecuzioni) {
    if (x.deleted_at || x.saltato) continue;
    const key = x.esercizio_id ? 'e:' + x.esercizio_id : x.document_id ? 't:' + x.document_id : null;
    if (!key) continue;
    if (!execByKey.has(key)) execByKey.set(key, []);
    execByKey.get(key).push(x);
  }
  for (const l of execByKey.values()) l.sort((a, b) => time(a.creata_il) - time(b.creata_il));
  const esById = new Map(esercizi.map((e) => [e.id, e]));
  const cache = new Map();

  function compute(key) {
    const [kind, id] = [key.slice(0, 1), key.slice(2)];
    const ex = execByKey.get(key) || [];
    const lastExec = ex.length ? time(ex[ex.length - 1].creata_il) : null;
    if (kind === 't') {
      const d = docs.get(id);
      const p = d ? tabProgress(d.mastery) : null;
      return { progress: p ?? 0, lastAt: lastExec, done: lastExec != null || p != null };
    }
    const es = esById.get(id);
    if (!es) return { progress: 0, lastAt: null, done: false };
    if (es.variante === 'interattivo') {
      const list = trainerSessionsOf(es, trainerSessions);
      const p = interactiveProgress(es, list);
      const lastT = list.length ? time(list[list.length - 1].creata_il) : null;
      const lastAt = Math.max(lastT || 0, lastExec || 0) || null;
      return { progress: p ?? 0, lastAt, done: lastAt != null };
    }
    const withValue = ex.filter((x) => x.valore != null);
    const p = withValue.length ? freeProgress(es, Number(withValue[withValue.length - 1].valore)) : null;
    return { progress: p ?? 0, lastAt: lastExec, done: lastExec != null };
  }

  return {
    of(key) {
      if (!cache.has(key)) cache.set(key, compute(key));
      return cache.get(key);
    },
    /** Ultimo valore registrato (per precompilare la domanda di fine esercizio). */
    lastValue(key) {
      const ex = (execByKey.get(key) || []).filter((x) => x.valore != null);
      return ex.length ? Number(ex[ex.length - 1].valore) : null;
    },
  };
}

/** Progresso di un sottobiettivo: media dei suoi elementi (null se è vuoto). */
export function groupProgress(keys, index) {
  if (!keys.length) return null;
  return keys.reduce((sum, k) => sum + index.of(k).progress, 0) / keys.length;
}
