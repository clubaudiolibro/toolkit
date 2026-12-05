/**
 * config.js — impostazioni fisse di NextMeal.
 * APP_VERSION va tenuta uguale al campo version di "nextmeal" in assets/js/apps.js.
 * SCHEMA_VERSION deve corrispondere a nm_schema_version() in supabase/nextmeal.sql.
 * Nessun modulo qui dentro usa il DOM: lo importano anche i test (node) e il backup globale.
 */
export const APP_VERSION = '1.0';
export const SCHEMA_VERSION = 1;

/**
 * Categorie dei cibi. role dice come le usa il piano:
 *   protein = fonte proteica del pasto (con frequenza settimanale), carb, veg, fruit,
 *   other = registrabile ma mai suggerita, out = pasto fuori casa (mai suggerito, niente olio aggiunto).
 */
export const CATEGORIES = [
  { key: 'carboidrati', label: 'Carboidrati', role: 'carb' },
  { key: 'carne_bianca', label: 'Carne bianca', role: 'protein' },
  { key: 'carne_rossa', label: 'Carne rossa', role: 'protein' },
  { key: 'pesce', label: 'Pesce', role: 'protein' },
  { key: 'uova', label: 'Uova', role: 'protein' },
  { key: 'legumi', label: 'Legumi', role: 'protein' },
  { key: 'formaggi', label: 'Formaggi e latticini', role: 'protein' },
  { key: 'salumi', label: 'Salumi', role: 'protein' },
  { key: 'verdura', label: 'Verdura', role: 'veg' },
  { key: 'frutta', label: 'Frutta', role: 'fruit' },
  { key: 'colazione', label: 'Colazione e snack', role: 'other' },
  { key: 'altro', label: 'Altro', role: 'other' },
  { key: 'fuori', label: 'Fuori casa', role: 'out' },
];
export const categoryOf = key => CATEGORIES.find(c => c.key === key) || CATEGORIES.find(c => c.key === 'altro');
export const categoryLabel = key => categoryOf(key).label;
export const PROTEIN_KEYS = CATEGORIES.filter(c => c.role === 'protein').map(c => c.key);

/** Porzioni: fattore rispetto alla porzione normale. */
export const SIZES = [
  { key: 'piccola', label: 'Piccola', short: 'P', factor: 0.7 },
  { key: 'normale', label: 'Normale', short: 'N', factor: 1 },
  { key: 'abbondante', label: 'Abbondante', short: 'A', factor: 1.4 },
];
export const sizeFactor = key => (SIZES.find(s => s.key === key) || SIZES[1]).factor;
export const sizeLabel = key => (SIZES.find(s => s.key === key) || SIZES[1]).label;

/** Momenti della giornata. main = pranzo e cena: sono quelli che il piano suggerisce. */
export const SLOTS = [
  { key: 'colazione', label: 'Colazione', main: false },
  { key: 'pranzo', label: 'Pranzo', main: true },
  { key: 'spuntino', label: 'Spuntino', main: false },
  { key: 'cena', label: 'Cena', main: true },
];
export const slotLabel = key => (SLOTS.find(s => s.key === key) || { label: key }).label;

/** Momento proposto quando si registra un pasto, in base all'ora. */
export function slotForHour(h) {
  if (h < 11) return 'colazione';
  if (h < 15) return 'pranzo';
  if (h < 18.5) return 'spuntino';
  return 'cena';
}

/** Condimento aggiunto da solo a pranzo e cena: un cucchiaio d'olio extravergine (10 g). */
export const OIL = { label: 'Olio (1 cucchiaio)', kcal: 90, protein: 0, carbs: 0, fat: 10 };

/** Frequenze settimanali predefinite su 14 pranzi e cene: [minimo, massimo]. */
export const DEFAULT_FREQ = {
  pesce: [2, 3],
  carne_bianca: [2, 3],
  legumi: [2, 3],
  uova: [1, 2],
  formaggi: [1, 2],
  carne_rossa: [0, 1],
  salumi: [0, 1],
};
/** Frutta al giorno (spuntini compresi): [minimo, massimo]. */
export const DEFAULT_FRUIT = [2, 3];

/** Obiettivi: calorie rispetto al fabbisogno e proteine per kg di peso. */
export const GOALS = [
  { key: 'mantenimento', label: 'Mantenimento', short: 'Mantieni', kcal: 1, proteinPerKg: 1.6, text: 'Calorie pari al fabbisogno' },
  { key: 'perdita', label: 'Perdita di peso', short: 'Dimagrisci', kcal: 0.85, proteinPerKg: 2.0, text: 'Fabbisogno − 15%' },
  { key: 'massa', label: 'Massa', short: 'Massa', kcal: 1.1, proteinPerKg: 1.8, text: 'Fabbisogno + 10%' },
];
export const goalOf = key => GOALS.find(g => g.key === key) || GOALS[0];

/** Livello di attività: moltiplica il metabolismo a riposo. */
export const ACTIVITY = [
  { value: 1.2, label: 'Sedentario' },
  { value: 1.375, label: 'Sedentario + 3 allenamenti' },
  { value: 1.55, label: 'Attivo, 4–5 allenamenti' },
];
export const DEFAULT_ACTIVITY = 1.375;

/** Quota dei grassi sulle calorie; i carboidrati coprono il resto. */
export const FAT_SHARE = 0.28;

/** Ripartizione indicativa delle calorie e delle proteine tra i momenti della giornata. */
export const SHARE = { colazione: 0.2, pranzo: 0.35, spuntino: 0.1, cena: 0.35 };

/** Pasti fuori casa inseriti nel catalogo al primo avvio (valori stimati, modificabili). */
export const OUT_SEEDS = [
  { name: 'Pizza', portion_label: '1 pizza', kcal: 850, protein: 32, carbs: 115, fat: 28 },
  { name: 'Ristorante', portion_label: 'pasto completo', kcal: 1000, protein: 45, carbs: 100, fat: 42 },
  { name: 'Mensa', portion_label: 'pasto completo', kcal: 750, protein: 35, carbs: 90, fat: 25 },
  { name: 'Pasto libero', portion_label: 'pasto completo', kcal: 800, protein: 30, carbs: 90, fat: 32 },
];

/** Limiti dei dati del profilo (stessi controlli del database). */
export const LIMITS = { weight: [20, 400], height: [100, 250], birthYear: [1900, 2100] };

/** Giorni dopo cui compare l'avviso del backup. */
export const BACKUP_MAX_DAYS = 30;

/** Chiavi in localStorage (solo comodità di questo dispositivo). */
export const KEYS = {
  overrides: 'nextmeal.overrides',
  diaryView: 'nextmeal.diaryView',
  catalogView: 'nextmeal.catalogView',
};
