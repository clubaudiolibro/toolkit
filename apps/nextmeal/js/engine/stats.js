/**
 * stats.js — vista settimanale semplice: quante volte ho mangiato ogni categoria nei pranzi e nelle
 * cene di 7 giorni, confrontate con le frequenze; verdura, frutta e calorie medie.
 */
import { PROTEIN_KEYS, DEFAULT_FREQ, DEFAULT_FRUIT } from '../config.js';
import { addDays, sumMeals } from './nutrition.js';

/**
 * meals: pasti registrati; endDay: ultimo giorno della settimana ("AAAA-MM-GG", compreso).
 * Restituisce { from, to, mainMeals, categories: [{ key, count, min, max, state }], veg, fruit, kcal, days }.
 * state: 'basso' (sotto il minimo), 'ok', 'alto' (oltre il massimo).
 */
export function weeklyStats({ meals, endDay, freq, fruit, targets }) {
  const from = addDays(endDay, -6);
  const week = (meals || []).filter(m => m.day >= from && m.day <= endDay);
  const main = week.filter(m => m.slot === 'pranzo' || m.slot === 'cena');
  const f = { ...DEFAULT_FREQ, ...(freq || {}) };
  const fr = fruit || DEFAULT_FRUIT;

  const categories = PROTEIN_KEYS.map(key => {
    const count = main.filter(m => (m.items || []).some(i => i.category === key)).length;
    const [min, max] = f[key] || [0, 1];
    return { key, count, min, max, state: count < min ? 'basso' : count > max ? 'alto' : 'ok' };
  });

  const vegMeals = main.filter(m => (m.items || []).some(i => i.category === 'verdura')).length;
  const days = [];
  for (let i = 0; i < 7; i++) {
    const day = addDays(from, i);
    const dm = week.filter(m => m.day === day);
    days.push({
      day,
      meals: dm.length,
      main: dm.filter(m => m.slot === 'pranzo' || m.slot === 'cena').length,
      fruit: dm.reduce((n, m) => n + (m.items || []).filter(x => x.category === 'frutta').length, 0),
      totals: sumMeals(dm),
    });
  }
  // giorni «completi»: pranzo e cena registrati (gli altri falserebbero le medie)
  const full = days.filter(d => d.main >= 2);
  const avg = k => (full.length ? full.reduce((s, d) => s + d.totals[k], 0) / full.length : null);
  return {
    from, to: endDay,
    mainMeals: main.length,
    categories,
    veg: { meals: vegMeals, of: main.length },
    fruit: { avg: full.length ? full.reduce((s, d) => s + d.fruit, 0) / full.length : null, min: fr[0], max: fr[1] },
    kcal: { avg: avg('kcal') == null ? null : Math.round(avg('kcal')), target: targets ? targets.kcal : null },
    protein: { avg: avg('protein') == null ? null : Math.round(avg('protein')), target: targets ? targets.protein : null },
    fullDays: full.length,
    days,
  };
}
