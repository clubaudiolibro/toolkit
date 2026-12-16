/**
 * planner.js — piano dei prossimi pranzi e cene.
 *
 * Funzione pura: riceve catalogo, pasti registrati, obiettivi e frequenze, restituisce i prossimi pasti.
 * Regole (vedi docs/strumenti/nextmeal.md):
 *   1. guarda i pasti registrati (ultimi 7 giorni per le frequenze, la giornata per le calorie);
 *   2. per ogni pasto sceglie una fonte proteica, un carboidrato, una verdura e, se nella giornata
 *      manca, la frutta — sempre e solo tra i cibi del catalogo;
 *   3. la categoria della proteina segue le frequenze settimanali (prima quelle sotto il minimo,
 *      mai oltre il massimo se c'è altro), mai la stessa di due pasti di fila;
 *   4. dentro la categoria sceglie il cibo che non mangio da più tempo;
 *   5. regola le porzioni (piccola, normale, abbondante) per avvicinarsi alle calorie e alle proteine
 *      che mancano alla giornata, tenendo da parte la quota di colazione e spuntino se non registrati.
 * Le scelte fatte a mano dall'utente («Cambia») arrivano in `overrides` e vengono rispettate.
 */
import { CATEGORIES, PROTEIN_KEYS, SIZES, OIL, SHARE, DEFAULT_FREQ, DEFAULT_FRUIT, sizeFactor } from '../config.js';
import { addDays, dayDiff, emptyTotals, addTo, roundTotals, mealTotals, sumMeals } from './nutrition.js';

const ROLE_OF = Object.fromEntries(CATEGORIES.map(c => [c.key, c.role]));
const SLOT_ORDER = { colazione: 0, pranzo: 1, spuntino: 2, cena: 3 };
export const ROLES = ['protein', 'carb', 'veg', 'fruit'];

/** Numero pseudo-casuale stabile da una stringa (0–1): lo stesso piano a ogni apertura. */
function jitter(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 10000) / 10000;
}

const isMain = slot => slot === 'pranzo' || slot === 'cena';
const order = (day, slot) => day + '#' + SLOT_ORDER[slot];

/**
 * Prossimi pranzi e cene da pianificare: si salta un pasto già registrato; oggi si salta il pranzo
 * dopo le 16 e la cena dopo le 22 (probabilmente già mangiati senza registrarli).
 */
export function upcomingSlots(meals, now, count = 3) {
  const today = isoOf(now);
  const hour = now.getHours() + now.getMinutes() / 60;
  const done = new Set(meals.filter(m => isMain(m.slot)).map(m => m.day + '|' + m.slot));
  const out = [];
  for (let i = 0; out.length < count && i < 30; i++) {
    const day = addDays(today, i);
    for (const slot of ['pranzo', 'cena']) {
      if (out.length >= count) break;
      if (done.has(day + '|' + slot)) continue;
      if (i === 0 && slot === 'pranzo' && hour >= 16) continue;
      if (i === 0 && slot === 'cena' && hour >= 22) continue;
      out.push({ day, slot, key: day + '|' + slot });
    }
  }
  return out;
}

function isoOf(d) {
  const p = n => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

/** Categorie presenti in un pasto (una volta sola per pasto). */
const mealCats = items => new Set((items || []).map(i => i.category));

/**
 * Costruisce il piano.
 * opts: {
 *   foods      cibi attivi del catalogo [{ id, name, category, kcal, protein, carbs, fat }]
 *   meals      pasti registrati [{ day, slot, items: [{ food_id, category, size, kcal, … }], oil }]
 *   targets    obiettivi giornalieri { kcal, protein } oppure null (porzioni tutte normali)
 *   freq       { categoria: [min, max] } a settimana (14 pranzi e cene)
 *   fruit      [min, max] frutti al giorno
 *   now        Date
 *   count      quanti pasti (3)
 *   overrides  { "AAAA-MM-GG|cena": { pick: { role: foodId }, skip: { role: [foodId] }, skipCats: [cat], noFruit } }
 * }
 * Restituisce { meals: [...], missing: [ruoli senza cibi nel catalogo] }.
 */
export function buildPlan(opts) {
  const foods = (opts.foods || []).filter(f => !f.archived_at);
  const history = opts.meals || [];
  const freq = { ...DEFAULT_FREQ, ...(opts.freq || {}) };
  const fruitRange = opts.fruit || DEFAULT_FRUIT;
  const targets = opts.targets || null;
  const now = opts.now || new Date();
  const overrides = opts.overrides || {};
  const today = isoOf(now);

  const byRole = { protein: [], carb: [], veg: [], fruit: [] };
  for (const f of foods) { const r = ROLE_OF[f.category]; if (byRole[r]) byRole[r].push(f); }
  const missing = ROLES.filter(r => r !== 'fruit' && !byRole[r].length);
  if (!byRole.fruit.length) missing.push('fruit');

  // Storico dei pranzi e cene in ordine (più vecchio prima), con le categorie e i cibi di ognuno
  const timeline = history.filter(m => isMain(m.slot))
    .map(m => ({ day: m.day, slot: m.slot, ord: order(m.day, m.slot), cats: mealCats(m.items), ids: new Set((m.items || []).map(i => i.food_id)) }))
    .sort((a, b) => a.ord.localeCompare(b.ord));

  // Ultima volta in cui ho mangiato ogni cibo (qualsiasi momento della giornata)
  const lastEaten = new Map();
  for (const m of history) for (const it of m.items || []) {
    const o = order(m.day, m.slot);
    if (!lastEaten.has(it.food_id) || lastEaten.get(it.food_id) < o) lastEaten.set(it.food_id, o);
  }

  const slots = upcomingSlots(history, now, opts.count || 3);
  const planned = [];          // pasti già pianificati in questo giro (contano per i successivi)

  for (const s of slots) {
    const ov = overrides[s.key] || {};
    const ord = order(s.day, s.slot);
    const windowStart = addDays(s.day, -6);
    const prev = [...timeline.filter(t => t.ord < ord), ...planned.map(p => ({ ord: p.ord, cats: p.cats, ids: p.ids }))]
      .sort((a, b) => a.ord.localeCompare(b.ord));
    const last = prev[prev.length - 1] || null;
    const beforeLast = prev[prev.length - 2] || null;

    // conteggi della settimana (ultimi 7 giorni fino a questo pasto)
    const counts = {};
    for (const t of [...timeline, ...planned]) {
      if (t.ord >= ord) continue;
      const d = t.day || t.ord.slice(0, 10);
      if (d < windowStart) continue;
      for (const c of t.cats) counts[c] = (counts[c] || 0) + 1;
    }

    const items = [];
    const usedIds = new Set();
    const pickFood = (role, list, avoidIds) => {
      const skip = new Set((ov.skip && ov.skip[role]) || []);
      const forced = ov.pick && ov.pick[role];
      if (forced) {
        const f = foods.find(x => x.id === forced);
        if (f) return f;
      }
      let pool = list.filter(f => !skip.has(f.id) && !usedIds.has(f.id));
      if (!pool.length) pool = list.filter(f => !usedIds.has(f.id));      // tutto scartato: si ricomincia
      if (!pool.length) return null;
      const fresh = pool.filter(f => !avoidIds.has(f.id));
      if (fresh.length) pool = fresh;
      return pool.slice().sort((a, b) => {
        const la = lastEaten.get(a.id) || '', lb = lastEaten.get(b.id) || '';
        if (la !== lb) return la < lb ? -1 : 1;                              // mai mangiato = prima di tutto
        return jitter(s.key + a.id) - jitter(s.key + b.id);
      })[0];
    };
    const recentIds = new Set([...(last ? last.ids : []), ...(beforeLast ? beforeLast.ids : [])]);

    // 1) proteina: categoria secondo le frequenze
    let proteinCat = null;
    const forcedProtein = ov.pick && ov.pick.protein && foods.find(f => f.id === ov.pick.protein);
    if (forcedProtein) proteinCat = forcedProtein.category;
    else {
      const skipCats = new Set(ov.skipCats || []);
      let cats = PROTEIN_KEYS.filter(k => byRole.protein.some(f => f.category === k));
      if (cats.some(k => !skipCats.has(k))) cats = cats.filter(k => !skipCats.has(k));
      let best = -Infinity;
      for (const k of cats) {
        const [min, max] = freq[k] || [0, 1];
        const c = counts[k] || 0;
        let score;
        if (c < min) score = 10 * (min - c) + 4;
        else if (c < max) score = 3 * (max - c);
        else score = -20;
        if (last && last.cats.has(k)) score -= 12;
        if (beforeLast && beforeLast.cats.has(k)) score -= 4;
        score += jitter(s.key + k) * 2;
        if (score > best) { best = score; proteinCat = k; }
      }
    }
    if (proteinCat) {
      const f = pickFood('protein', byRole.protein.filter(x => x.category === proteinCat), recentIds);
      if (f) { items.push({ role: 'protein', food: f, size: 'normale' }); usedIds.add(f.id); }
    }

    // 2) carboidrato e 3) verdura: a rotazione, diversi dall'ultimo pasto
    for (const role of ['carb', 'veg']) {
      const f = pickFood(role, byRole[role], last ? last.ids : new Set());
      if (f) { items.push({ role, food: f, size: 'normale' }); usedIds.add(f.id); }
    }

    // 4) frutta: se nella giornata ne manca (registrata + già pianificata)
    const fruitToday = history.filter(m => m.day === s.day).reduce((n, m) => n + (m.items || []).filter(i => i.category === 'frutta').length, 0)
      + planned.filter(p => p.day === s.day).reduce((n, p) => n + p.items.filter(i => i.role === 'fruit').length, 0);
    const wantFruit = ov.fruit === true || (ov.fruit !== false && fruitToday < fruitRange[0]);
    if (wantFruit) {
      const f = pickFood('fruit', byRole.fruit, new Set());
      if (f) { items.push({ role: 'fruit', food: f, size: 'normale' }); usedIds.add(f.id); }
    }

    // 5) porzioni
    const target = mealTarget({ s, history, planned, targets, slots, today });
    if (target && items.length) fitSizes(items, target, ov.sizes || {});
    else for (const it of items) if (ov.sizes && ov.sizes[it.role]) it.size = ov.sizes[it.role];

    const totals = planTotals(items);
    const p = {
      key: s.key, day: s.day, slot: s.slot, ord, items, totals, target, proteinCat,
      cats: new Set(items.map(i => i.food.category)), ids: new Set(items.map(i => i.food.id)),
    };
    planned.push(p);
    for (const it of items) lastEaten.set(it.food.id, ord);
  }

  return {
    meals: planned.map(({ cats, ids, ord, ...rest }) => rest),
    missing,
  };
}

/** Totali di un pasto pianificato (olio compreso). */
export function planTotals(items) {
  const t = emptyTotals();
  for (const it of items) addTo(t, it.food, sizeFactor(it.size));
  if (items.length) addTo(t, OIL);
  return roundTotals(t);
}

/**
 * Calorie e proteine a cui deve puntare un pasto: quello che manca alla giornata, diviso tra i
 * pranzi/cene ancora da fare, tenendo da parte la quota di colazione e spuntino non registrati.
 * Se ieri era completo (pranzo e cena registrati) e si è andati oltre del 10%, oggi si toglie
 * metà dell'eccesso (al massimo il 10% dell'obiettivo); lo stesso, al contrario, se si è mangiato poco.
 */
export function mealTarget({ s, history, planned, targets, slots, today }) {
  if (!targets || !targets.kcal) return null;
  const T = targets.kcal, P = targets.protein || 0;
  const dayMeals = history.filter(m => m.day === s.day);
  const eaten = sumMeals(dayMeals);
  const plannedBefore = planned.filter(p => p.day === s.day).reduce((t, p) => addTo(t, p.totals), emptyTotals());

  let reserveK = 0, reserveP = 0;
  for (const slot of ['colazione', 'spuntino']) {
    if (!dayMeals.some(m => m.slot === slot)) { reserveK += SHARE[slot] * T; reserveP += SHARE[slot] * P; }
  }

  // pranzi/cene della giornata ancora da fare, compreso questo
  const doneMain = new Set(dayMeals.filter(m => isMain(m.slot)).map(m => m.slot));
  const skippedToday = s.day === today ? new Set(['pranzo', 'cena'].filter(x => !slots.some(z => z.day === s.day && z.slot === x) && !doneMain.has(x))) : new Set();
  const pendingMain = ['pranzo', 'cena'].filter(x => !doneMain.has(x) && !skippedToday.has(x) && SLOT_ORDER[x] >= SLOT_ORDER[s.slot]).length || 1;

  let adjust = 0;
  const y = addDays(s.day, -1);
  const yMeals = history.filter(m => m.day === y);
  if (dayDiff(s.day, today) <= 0 && yMeals.some(m => m.slot === 'pranzo') && yMeals.some(m => m.slot === 'cena')) {
    const diff = sumMeals(yMeals).kcal - T;
    if (Math.abs(diff) > 0.1 * T) adjust = -Math.max(-0.1 * T, Math.min(0.1 * T, diff * 0.5));
  }

  const kcal = Math.max(0.15 * T, (T + adjust - eaten.kcal - plannedBefore.kcal - reserveK) / pendingMain);
  const protein = Math.max(0.1 * P, (P - eaten.protein - plannedBefore.protein - reserveP) / pendingMain);
  return { kcal: Math.round(kcal), protein: Math.round(protein), adjust: Math.round(adjust) };
}

/** Sceglie le porzioni di proteina e carboidrato che avvicinano il pasto all'obiettivo. */
export function fitSizes(items, target, fixed = {}) {
  const prot = items.find(i => i.role === 'protein');
  const carb = items.find(i => i.role === 'carb');
  const opts = role => (fixed[role] ? [fixed[role]] : SIZES.map(z => z.key));
  let best = null;
  for (const ps of prot ? opts('protein') : [null]) {
    for (const cs of carb ? opts('carb') : [null]) {
      if (prot) prot.size = ps;
      if (carb) carb.size = cs;
      const t = planTotals(items);
      let score = Math.abs(t.kcal - target.kcal) / Math.max(1, target.kcal);
      if (target.protein) score += 1.2 * Math.max(0, target.protein - t.protein) / target.protein;
      score += 0.04 * [ps, cs].filter(x => x && x !== 'normale').length;      // a parità, porzioni normali
      if (!best || score < best.score) best = { score, ps, cs };
    }
  }
  if (prot) prot.size = best.ps;
  if (carb) carb.size = best.cs;
  for (const it of items) if (fixed[it.role] && it.role !== 'protein' && it.role !== 'carb') it.size = fixed[it.role];
}

/**
 * Alternative per una voce del piano: cibi del catalogo con lo stesso ruolo (per la proteina, prima
 * quelli della stessa categoria), dal meno recente.
 */
export function alternatives({ foods, meals, role, current }) {
  const lastEaten = new Map();
  for (const m of meals || []) for (const it of m.items || []) {
    const o = order(m.day, m.slot);
    if (!lastEaten.has(it.food_id) || lastEaten.get(it.food_id) < o) lastEaten.set(it.food_id, o);
  }
  const list = (foods || []).filter(f => !f.archived_at && ROLE_OF[f.category] === role && (!current || f.id !== current.id));
  const sameCat = f => (current && f.category === current.category ? 0 : 1);
  return list.sort((a, b) => sameCat(a) - sameCat(b) || (lastEaten.get(a.id) || '').localeCompare(lastEaten.get(b.id) || '') || a.name.localeCompare(b.name, 'it'));
}

/**
 * «Prova qualcosa di nuovo»: cibi della tabella generica della stessa categoria che non sono nel catalogo.
 * Ordine stabile ma diverso ogni giorno (seed).
 */
export function newIdeas({ generic, foods, category, seed = '' }) {
  const have = new Set((foods || []).flatMap(f => [f.source_ref, String(f.name || '').toLocaleLowerCase('it')]).filter(Boolean));
  return (generic || []).filter(g => g.category === category && !have.has(g.id) && !have.has(g.name.toLocaleLowerCase('it')))
    .sort((a, b) => jitter(seed + a.id) - jitter(seed + b.id));
}

/** Pasto pianificato → voci pronte da registrare (stesso formato dei pasti salvati). */
export const planToItems = p => p.items.map(it => ({
  food_id: it.food.id, name: it.food.name, category: it.food.category, size: it.size,
  kcal: it.food.kcal, protein: it.food.protein, carbs: it.food.carbs, fat: it.food.fat,
}));

export { mealTotals };
