/**
 * nutrition.js — fabbisogno, obiettivi giornalieri e totali dei pasti.
 * Funzioni pure (nessun DOM, nessun database): le usano l'app e i test.
 */
import { sizeFactor, goalOf, OIL, FAT_SHARE, DEFAULT_ACTIVITY } from '../config.js';

const r1 = n => Math.round(n * 10) / 10;

/* ---------------------------------------------------------------------
   Date in formato "AAAA-MM-GG" (ora locale)
   --------------------------------------------------------------------- */
const pad = n => String(n).padStart(2, '0');
export const isoDay = (d = new Date()) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
export const parseDay = day => new Date(day + 'T12:00:00');
export const addDays = (day, n) => { const d = parseDay(day); d.setDate(d.getDate() + n); return isoDay(d); };
export const dayDiff = (a, b) => Math.round((parseDay(a) - parseDay(b)) / 86400000);   // a − b in giorni

/* ---------------------------------------------------------------------
   Fabbisogno
   --------------------------------------------------------------------- */

/** Età in anni compiuti nell'anno di oggi (basta l'anno di nascita: è una stima). */
export const ageFrom = (birthYear, today = new Date()) => today.getFullYear() - birthYear;

/** Metabolismo a riposo, formula di Mifflin-St Jeor (kcal/giorno). */
export function bmr({ sex, weight, height, age }) {
  const base = 10 * weight + 6.25 * height - 5 * age;
  return sex === 'donna' ? base - 161 : base + 5;
}

/**
 * Obiettivi giornalieri. profile: { sex, birth_year, height_cm, activity, goal }; weight in kg.
 * Restituisce null se manca qualcosa (profilo incompleto o peso mai inserito).
 * Risultato: { bmr, tdee, kcal, protein, fat, carbs } (grammi interi, kcal arrotondate a 10).
 */
export function dailyTargets(profile, weight, today = new Date()) {
  if (!profile || !weight || !profile.height_cm || !profile.birth_year || !profile.sex) return null;
  const age = ageFrom(profile.birth_year, today);
  if (age < 14 || age > 110) return null;
  const base = bmr({ sex: profile.sex, weight, height: profile.height_cm, age });
  const tdee = base * (Number(profile.activity) || DEFAULT_ACTIVITY);
  const goal = goalOf(profile.goal);
  const kcal = Math.round((tdee * goal.kcal) / 10) * 10;
  const protein = Math.round(goal.proteinPerKg * weight);
  const fat = Math.round((kcal * FAT_SHARE) / 9);
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return { bmr: Math.round(base), tdee: Math.round(tdee), kcal, protein, fat, carbs, age };
}

/* ---------------------------------------------------------------------
   Totali
   --------------------------------------------------------------------- */
export const emptyTotals = () => ({ kcal: 0, protein: 0, carbs: 0, fat: 0 });

export function addTo(t, v, factor = 1) {
  t.kcal += (Number(v.kcal) || 0) * factor;
  t.protein += (Number(v.protein) || 0) * factor;
  t.carbs += (Number(v.carbs) || 0) * factor;
  t.fat += (Number(v.fat) || 0) * factor;
  return t;
}

export const roundTotals = t => ({ kcal: Math.round(t.kcal), protein: r1(t.protein), carbs: r1(t.carbs), fat: r1(t.fat) });

/** Valori di una voce del pasto (valori della porzione normale × porzione scelta). */
export const itemTotals = item => roundTotals(addTo(emptyTotals(), item, sizeFactor(item.size)));

/** Totali di un pasto registrato: voci + olio (se il pasto lo prevede). */
export function mealTotals(meal) {
  const t = emptyTotals();
  for (const it of meal.items || []) addTo(t, it, sizeFactor(it.size));
  if (meal.oil) addTo(t, OIL);
  return roundTotals(t);
}

/** Totali di più pasti (es. una giornata). */
export function sumMeals(meals) {
  const t = emptyTotals();
  for (const m of meals) addTo(t, mealTotals(m));
  return roundTotals(t);
}

/**
 * Valori della porzione da quelli per 100 g. per100: { kcal, protein, carbs, fat }.
 */
export function fromPer100(per100, grams) {
  const k = (Number(grams) || 0) / 100;
  return {
    kcal: Math.round((Number(per100.kcal) || 0) * k),
    protein: r1((Number(per100.protein) || 0) * k),
    carbs: r1((Number(per100.carbs) || 0) * k),
    fat: r1((Number(per100.fat) || 0) * k),
  };
}

/** Il pasto riceve l'olio in automatico? Solo pranzo e cena, e non se contiene un pasto fuori casa. */
export const defaultOil = (slot, items) => (slot === 'pranzo' || slot === 'cena') && !(items || []).some(i => i.category === 'fuori');
