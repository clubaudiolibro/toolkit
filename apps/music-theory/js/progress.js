/**
 * progress.js — regole di avanzamento, senza DOM e senza rete (le prova test/verifica.mjs).
 *  - percentuale per percorso (sulle lezioni pubblicate)
 *  - sblocco dei percorsi e delle lezioni (ordine nel percorso + "requires", disattivabili con FREE_ORDER)
 *  - ripasso a scatole
 *
 * Stato (lo stesso che sta in store.js):
 *   lessons:  { [lessonId]: { completed_at: ISO } }
 *   cards:    { [cardId]: { lesson_id, box, due: "AAAA-MM-GG", reviews, lapses, last_review } }
 *   settings: { notation, unlocked: [pathId] }
 */

/* ---------- Date (sempre ora locale) ---------- */

export function localDay(d = new Date()) {
  const x = new Date(d);
  return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
}

export function addDays(day, n) {
  const [y, m, d] = day.split('-').map(Number);
  return localDay(new Date(y, m - 1, d + n));
}

/* ---------- Percorsi ---------- */

export function pathPercent(manifest, state, pathId) {
  const p = manifest.paths.find(x => x.id === pathId);
  const total = p ? p.lessons.length : 0;
  const done = p ? p.lessons.filter(id => state.lessons[id]).length : 0;
  return { done, total, percent: total ? Math.round((done / total) * 1000) / 10 : 0 };
}

/** Condizioni di sblocco non ancora soddisfatte per un percorso. */
export function missingConditions(manifest, state, pathId, unlockRules) {
  const rules = unlockRules[pathId] || [];
  return rules.filter(r => {
    const pp = pathPercent(manifest, state, r.path);
    return !(pp.total > 0 && pp.percent >= r.percent);
  });
}

/**
 * Percorsi sbloccati. Lo sblocco "resta": chi è in settings.unlocked è sbloccato per sempre.
 * Restituisce { unlocked: Set, newly: [pathId] } — newly va salvato in settings.unlocked.
 */
export function unlockedPaths(manifest, state, unlockRules) {
  const sticky = new Set((state.settings && state.settings.unlocked) || []);
  const unlocked = new Set();
  const newly = [];
  for (const p of manifest.paths) {
    if (sticky.has(p.id)) { unlocked.add(p.id); continue; }
    const rules = unlockRules[p.id] || [];
    if (rules.length && !p.lessons.length) continue;          // percorso ancora vuoto ("in arrivo"): si sblocca quando arriva
    if (missingConditions(manifest, state, p.id, unlockRules).length === 0) {
      unlocked.add(p.id);
      if (rules.length) newly.push(p.id);
    }
  }
  return { unlocked, newly };
}

/* ---------- Stato delle lezioni ---------- */

/**
 * Stato di ogni lezione pubblicata:
 *   done       completata
 *   available  si può iniziare adesso
 *   locked     bloccata; reason = { type: 'path', missing } | { type: 'order', lesson } | { type: 'requires', lessons }
 */
export function lessonStatuses(manifest, state, cfg) {
  const { unlocked } = unlockedPaths(manifest, state, cfg.unlock);
  const out = {};
  for (const p of manifest.paths) {
    const missing = unlocked.has(p.id) ? [] : missingConditions(manifest, state, p.id, cfg.unlock);
    p.lessons.forEach((id, i) => {
      const lesson = cfg.lessons[id] || {};
      if (state.lessons[id]) { out[id] = { status: 'done' }; return; }
      if (!unlocked.has(p.id)) { out[id] = { status: 'locked', reason: { type: 'path', missing } }; return; }
      if (cfg.freeOrder) { out[id] = { status: 'available' }; return; }   // lezioni libere: niente ordine né requires
      const prev = i > 0 ? p.lessons[i - 1] : null;
      if (prev && !state.lessons[prev]) { out[id] = { status: 'locked', reason: { type: 'order', lesson: prev } }; return; }
      const req = (lesson.requires || []).filter(r => !state.lessons[r]);
      if (req.length) { out[id] = { status: 'locked', reason: { type: 'requires', lessons: req } }; return; }
      out[id] = { status: 'available' };
    });
  }
  return out;
}

/* ---------- Ripasso a scatole ---------- */

export function cardId(lessonId, questionId) { return lessonId + ':' + questionId; }

/** Schede create al completamento di una lezione: tutte in prima scatola, da ripassare domani. */
export function newCards(lesson, today) {
  return (lesson.questions || []).map(q => ({
    id: cardId(lesson.id, q.id),
    lesson_id: lesson.id, box: 0, due: addDays(today, 1), reviews: 0, lapses: 0, last_review: null,
  }));
}

/** Nuova versione della scheda dopo una risposta. box è l'indice in intervals (0 = prima scatola). */
export function answerCard(card, correct, today, intervals) {
  const box = correct ? Math.min((card.box || 0) + 1, intervals.length - 1) : 0;
  return {
    ...card, box,
    due: addDays(today, intervals[box]),
    reviews: (card.reviews || 0) + 1,
    lapses: (card.lapses || 0) + (correct ? 0 : 1),
    last_review: new Date().toISOString(),
  };
}

/** Schede in scadenza (oggi o prima), le più vecchie per prime. Solo per lezioni ancora pubblicate. */
export function dueCards(state, today, knownLessons) {
  return Object.entries(state.cards)
    .map(([id, c]) => ({ id, ...c }))
    .filter(c => c.due <= today && (!knownLessons || knownLessons.has(c.lesson_id)))
    .sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.box - b.box || (a.id < b.id ? -1 : 1)));
}
