/**
 * progress.js — progresso (0…1) e «ultima volta» di ogni esercizio (nessun DOM, testabile).
 *
 * Il progresso di un esercizio è la MEDIA delle fonti che ha:
 *   - esercizi del tool collegati (drill di Guitar Trainer): media del loro progresso, dalle sessioni di
 *     Guitar Trainer con le stesse impostazioni (contano anche quelle fatte fuori da Total Guitar);
 *   - task: task fatti ÷ task totali;
 *   - tablature collegate: media del voto di padronanza di TabShelf (1 → 0%, 5 → 100%; senza voto 0%).
 * Se non ha nessuna di queste fonti vale il progresso impostato a mano (progresso_manuale, 0–100).
 * Regole complete: docs/TOTAL-GUITAR.md, sezione 5.
 */

/** Impostazioni che identificano «lo stesso esercizio» per ogni drill (le altre, es. il numero di domande, no). */
export const MATCH_FIELDS = {
  scale: ['scale', 'pos', 'sub'],                 // come il record di Guitar Trainer: la tonica non conta
  'trova-gradi': ['pc', 'scale', 'all', 'shapes', 'degrees'],
  'suona-brano': ['song', 'from', 'to'],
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
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;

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

/** Sessioni di Guitar Trainer di un collegamento a un drill, dalla più vecchia alla più recente. */
export function trainerSessionsOf(link, trainerSessions) {
  return trainerSessions.filter((s) => sessionMatches(link.drill, link.preset || {}, s))
    .sort((a, b) => time(a.creata_il) - time(b.creata_il));
}

/** Progresso di un drill dalle sue sessioni (null = mai fatto). link = { drill, obiettivo_bpm }. */
export function drillProgress(link, list) {
  if (!list.length) return null;
  const m = (s) => s.metriche || {};
  if (link.drill === 'scale') {
    const best = Math.max(0, ...list.map((s) => Number(m(s).bpm) || 0));
    return clamp01(best / (link.obiettivo_bpm || BPM_DEFAULT));
  }
  if (link.drill === 'scale-maggiori') {
    const last = list[list.length - 1];
    if (m(last).mastered != null) return clamp01(Number(m(last).mastered));
  }
  const recent = list.slice(-RECENT);
  if (link.drill === 'trova-gradi') {
    return clamp01(mean(recent.map((s) => { const d = Number(m(s).degrees) || 0, e = Number(m(s).errors) || 0; return d + e ? d / (d + e) : 0; })));
  }
  const vals = recent.map((s) => Number(m(s).accuracy)).filter((x) => isFinite(x));
  return vals.length ? clamp01(mean(vals)) : 0;
}

/** Progresso di una tablatura dal voto di padronanza (0 se non ha voto). */
export const tabProgress = (mastery) => (mastery ? clamp01((Number(mastery) - 1) / 4) : 0);

/** Collegamenti di un tipo. */
export const linksOf = (es, tipo) => (Array.isArray(es.collegamenti) ? es.collegamenti : []).filter((l) => l && l.tipo === tipo);

/** L'esercizio ha almeno una fonte automatica (drill, task o tablature)? Se no, il progresso si imposta a mano. */
export function hasAutoProgress(es, tasks) {
  return linksOf(es, 'drill').length > 0 || linksOf(es, 'tab').length > 0 || tasks.length > 0;
}

/**
 * Prepara la lettura del progresso di tutti gli esercizi.
 *   esercizi: righe di totalguitar_esercizi; tasks: righe di totalguitar_task;
 *   docs: Map(id → documento TabShelf); trainerSessions: sessioni di Guitar Trainer;
 *   esecuzioni: righe di totalguitar_esecuzioni.
 * of(id) → { progress (0…1), lastAt (ms o null), done (fatto almeno una volta), parts }
 */
export function progressIndex({ esercizi = [], tasks = [], docs = new Map(), trainerSessions = [], esecuzioni = [] }) {
  const lastExec = new Map();
  for (const x of esecuzioni) {
    if (x.deleted_at || x.saltato || !x.esercizio_id) continue;
    lastExec.set(x.esercizio_id, Math.max(lastExec.get(x.esercizio_id) || 0, time(x.creata_il)));
  }
  const tasksOf = new Map();
  for (const t of tasks) {
    if (!tasksOf.has(t.esercizio_id)) tasksOf.set(t.esercizio_id, []);
    tasksOf.get(t.esercizio_id).push(t);
  }
  const esById = new Map(esercizi.map((e) => [e.id, e]));
  const cache = new Map();

  function compute(id) {
    const es = esById.get(id);
    if (!es) return { progress: 0, lastAt: null, done: false, parts: {} };
    const parts = {};
    let lastT = 0;
    const drills = linksOf(es, 'drill');
    if (drills.length) {
      parts.drill = mean(drills.map((l) => {
        const list = trainerSessionsOf(l, trainerSessions);
        if (list.length) lastT = Math.max(lastT, time(list[list.length - 1].creata_il));
        return drillProgress(l, list) ?? 0;
      }));
    }
    const ts = tasksOf.get(id) || [];
    if (ts.length) parts.task = ts.filter((t) => t.fatto).length / ts.length;
    const tabs = linksOf(es, 'tab');
    if (tabs.length) parts.tab = mean(tabs.map((l) => { const d = docs.get(l.id); return d ? tabProgress(d.mastery) : 0; }));
    const vals = Object.values(parts);
    const progress = vals.length ? mean(vals) : clamp01((Number(es.progresso_manuale) || 0) / 100);
    const lastAt = Math.max(lastT, lastExec.get(id) || 0) || null;
    return { progress, lastAt, done: lastAt != null, parts };
  }

  return {
    of(id) {
      if (!cache.has(id)) cache.set(id, compute(id));
      return cache.get(id);
    },
  };
}

/** Progresso di un Path: media dei suoi esercizi (null se è vuoto). */
export function pathProgress(esIds, index) {
  return esIds.length ? mean(esIds.map((id) => index.of(id).progress)) : null;
}
