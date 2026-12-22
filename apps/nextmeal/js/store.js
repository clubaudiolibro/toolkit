/**
 * store.js — dati di NextMeal in memoria + operazioni sul database.
 * Ogni operazione scrive subito su Supabase; solo se riesce aggiorna i dati in memoria.
 */
import { run, fetchAll, uid, getClient, MISSING_CODES } from './db.js';
import { OUT_SEEDS, DEFAULT_FREQ, DEFAULT_FRUIT, KEYS, PROTEIN_KEYS } from './config.js';
import { dailyTargets, isoDay, addDays } from './engine/nutrition.js';
import { byName } from './ui.js';

export const state = {
  foods: [],        // catalogo, anche quelli in archivio (archived_at)
  templates: [],    // pasti tipo
  meals: [],        // pasti registrati
  settings: null,   // riga di nm_settings
  weight: null,     // { kg, day, source: 'gymlog' | 'nextmeal' } oppure null
  gymlog: false,    // la tabella gym_measurements esiste?
};

const newId = () => (crypto.randomUUID ? crypto.randomUUID()
  : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16);
  }));
const nowIso = () => new Date().toISOString();

/** PostgREST restituisce i numeric come testo: li riporta a numero. */
const NUM_FOOD = ['kcal', 'protein', 'carbs', 'fat', 'portion_grams'];
function numify(row, keys) {
  for (const k of keys) if (row[k] != null) row[k] = Number(row[k]);
  return row;
}
const numFood = f => numify(f, NUM_FOOD);
const numSettings = s => (s ? numify(s, ['birth_year', 'height_cm', 'activity', 'weight_kg']) : s);

/* ---------------------------------------------------------------------
   Avvio
   --------------------------------------------------------------------- */

/** Al primo avvio crea la riga delle impostazioni e i pasti fuori casa predefiniti. */
async function ensureSeed() {
  const rows = await run(c => c.from('nm_settings').select('*').limit(1), { action: 'il caricamento' });
  const settings = rows[0] || null;
  if (settings && settings.seeded_at) { state.settings = numSettings(settings); return; }
  const existing = await run(c => c.from('nm_foods').select('id').eq('category', 'fuori').limit(1), { action: 'il caricamento' });
  if (!existing.length) {
    await run(c => c.from('nm_foods').insert(OUT_SEEDS.map(s => ({ ...s, category: 'fuori', source: 'predefinito' }))),
      { action: 'la preparazione' });
  }
  const saved = await run(c => c.from('nm_settings')
    .upsert({ user_id: uid(), seeded_at: nowIso(), updated_at: nowIso() }, { onConflict: 'user_id' })
    .select().single(), { action: 'la preparazione' });
  state.settings = numSettings(saved);
}

export async function loadAll() {
  await ensureSeed();
  const [foods, templates, meals] = await Promise.all([
    fetchAll('nm_foods'),
    fetchAll('nm_templates'),
    fetchAll('nm_meals'),
  ]);
  state.foods = foods.map(numFood);
  state.templates = templates;
  state.meals = meals;
  await loadWeight();
  pruneOverrides();
}

/* ---------------------------------------------------------------------
   Peso: nella tabella gym_measurements (creata da GymLog, strumento ritirato: i dati restano);
   se la tabella non c'è, nm_settings.weight_kg
   --------------------------------------------------------------------- */

async function loadWeight() {
  const c = getClient();
  try {
    const res = await c.from('gym_measurements').select('id,day,weight').not('weight', 'is', null)
      .order('day', { ascending: false }).limit(1);
    if (res.error) throw res.error;
    state.gymlog = true;
    if (res.data[0]) { state.weight = { kg: Number(res.data[0].weight), day: res.data[0].day, source: 'gymlog' }; return; }
  } catch (e) {
    state.gymlog = !(e && MISSING_CODES.includes(e.code));
  }
  const s = state.settings;
  state.weight = s && s.weight_kg ? { kg: Number(s.weight_kg), day: s.updated_at ? s.updated_at.slice(0, 10) : null, source: 'nextmeal' } : null;
}

/** Salva il peso di oggi: in gym_measurements se c'è (stessa riga del giorno), altrimenti nelle impostazioni. */
export async function saveWeight(kg) {
  const day = isoDay();
  if (state.gymlog) {
    const rows = await run(c => c.from('gym_measurements').select('id').eq('day', day).limit(1), { action: 'il salvataggio del peso' });
    if (rows[0]) {
      await run(c => c.from('gym_measurements').update({ weight: kg, updated_at: nowIso() }).eq('id', rows[0].id), { action: 'il salvataggio del peso' });
    } else {
      await run(c => c.from('gym_measurements').insert({ id: newId(), day, weight: kg }), { action: 'il salvataggio del peso' });
    }
    state.weight = { kg, day, source: 'gymlog' };
    return;
  }
  await saveSettings({ weight_kg: kg });
  state.weight = { kg, day, source: 'nextmeal' };
}

/* ---------------------------------------------------------------------
   Impostazioni, profilo, obiettivi
   --------------------------------------------------------------------- */

export async function saveSettings(patch) {
  const saved = await run(c => c.from('nm_settings').update({ ...patch, updated_at: nowIso() }).eq('user_id', uid()).select().single());
  state.settings = numSettings(saved);
}

export const profileComplete = () => {
  const s = state.settings;
  return !!(s && s.sex && s.birth_year && s.height_cm);
};

/** Obiettivi del giorno (null se mancano profilo o peso). */
export const targets = () => dailyTargets(state.settings, state.weight && state.weight.kg);

/** Frequenze settimanali in uso (salvate oppure predefinite). */
export function freq() {
  const saved = state.settings && state.settings.freq;
  const out = { ...DEFAULT_FREQ };
  if (saved && typeof saved === 'object') {
    for (const k of PROTEIN_KEYS) if (Array.isArray(saved[k]) && saved[k].length === 2) out[k] = saved[k].map(Number);
  }
  return out;
}
export function fruitRange() {
  const f = state.settings && state.settings.fruit;
  return Array.isArray(f) && f.length === 2 ? f.map(Number) : DEFAULT_FRUIT.slice();
}

/* ---------------------------------------------------------------------
   Catalogo
   --------------------------------------------------------------------- */

export const activeFoods = () => state.foods.filter(f => !f.archived_at).sort(byName);
export const archivedFoods = () => state.foods.filter(f => f.archived_at).sort(byName);
export const getFood = id => state.foods.find(f => f.id === id) || null;

const FOOD_FIELDS = ['name', 'category', 'brand', 'portion_label', 'portion_grams', 'kcal', 'protein', 'carbs', 'fat', 'per100', 'source', 'source_ref'];
const pickFood = data => Object.fromEntries(FOOD_FIELDS.filter(k => k in data).map(k => [k, data[k] === '' ? null : data[k]]));

export async function createFood(data) {
  const saved = numFood(await run(c => c.from('nm_foods').insert({ id: newId(), ...pickFood(data) }).select().single()));
  state.foods.push(saved);
  return saved;
}
export async function updateFood(id, data) {
  const saved = numFood(await run(c => c.from('nm_foods').update({ ...pickFood(data), updated_at: nowIso() }).eq('id', id).select().single()));
  Object.assign(getFood(id), saved);
  return getFood(id);
}
export async function archiveFood(id) {
  const t = nowIso();
  await run(c => c.from('nm_foods').update({ archived_at: t, updated_at: t }).eq('id', id));
  getFood(id).archived_at = t;
}
export async function restoreFood(id) {
  await run(c => c.from('nm_foods').update({ archived_at: null, updated_at: nowIso() }).eq('id', id), { action: 'il ripristino' });
  getFood(id).archived_at = null;
}
/** Elimina per sempre (i pasti registrati conservano nome e valori; i pasti tipo lo perdono). */
export async function deleteFood(id) {
  await run(c => c.from('nm_foods').delete().eq('id', id), { action: "l'eliminazione" });
  state.foods = state.foods.filter(f => f.id !== id);
  for (const t of state.templates.filter(x => (x.items || []).some(i => i.food_id === id))) {
    try { await updateTemplate(t.id, { items: t.items.filter(i => i.food_id !== id) }); } catch (e) { /* avviso già mostrato */ }
  }
}

/** Quante volte un cibo compare nei pasti registrati e nei pasti tipo. */
export function foodUsage(id) {
  return {
    meals: state.meals.filter(m => (m.items || []).some(i => i.food_id === id)).length,
    templates: state.templates.filter(t => (t.items || []).some(i => i.food_id === id)).length,
  };
}

/* ---------------------------------------------------------------------
   Pasti tipo
   --------------------------------------------------------------------- */

export const templatesSorted = () => state.templates.slice().sort(byName);
export const getTemplate = id => state.templates.find(t => t.id === id) || null;

export async function createTemplate({ name, slot = null, items = [] }) {
  const saved = await run(c => c.from('nm_templates').insert({ id: newId(), name: name.trim(), slot, items }).select().single());
  state.templates.push(saved);
  return saved;
}
export async function updateTemplate(id, patch) {
  const saved = await run(c => c.from('nm_templates').update({ ...patch, updated_at: nowIso() }).eq('id', id).select().single());
  Object.assign(getTemplate(id), saved);
  return getTemplate(id);
}
export async function deleteTemplate(id) {
  await run(c => c.from('nm_templates').delete().eq('id', id), { action: "l'eliminazione" });
  state.templates = state.templates.filter(t => t.id !== id);
}

/* ---------------------------------------------------------------------
   Pasti registrati
   --------------------------------------------------------------------- */

const SLOT_POS = { colazione: 0, pranzo: 1, spuntino: 2, cena: 3 };
export const sortMeals = list => list.slice().sort((a, b) => a.day.localeCompare(b.day) || SLOT_POS[a.slot] - SLOT_POS[b.slot]
  || String(a.created_at).localeCompare(String(b.created_at)));
export const mealsOn = day => sortMeals(state.meals.filter(m => m.day === day));
export const getMeal = id => state.meals.find(m => m.id === id) || null;

/** Voce del pasto con una copia dei valori del cibo (lo storico non cambia se poi si modifica il cibo). */
export const itemFromFood = (f, size = 'normale') => ({
  food_id: f.id, name: f.name, category: f.category, size,
  kcal: f.kcal, protein: f.protein, carbs: f.carbs, fat: f.fat,
});

export async function createMeal({ day, slot, items, oil }) {
  const saved = await run(c => c.from('nm_meals').insert({ id: newId(), day, slot, items, oil: !!oil }).select().single());
  state.meals.push(saved);
  return saved;
}
export async function updateMeal(id, { day, slot, items, oil }) {
  const saved = await run(c => c.from('nm_meals').update({ day, slot, items, oil: !!oil, updated_at: nowIso() }).eq('id', id).select().single());
  Object.assign(getMeal(id), saved);
  return getMeal(id);
}
export async function deleteMeal(id) {
  await run(c => c.from('nm_meals').delete().eq('id', id), { action: "l'eliminazione" });
  state.meals = state.meals.filter(m => m.id !== id);
}

/* ---------------------------------------------------------------------
   Scelte manuali sul piano («Cambia»): solo su questo dispositivo, si puliscono da sole
   --------------------------------------------------------------------- */

export function getOverrides() {
  try { return JSON.parse(localStorage.getItem(KEYS.overrides) || '{}') || {}; } catch (e) { return {}; }
}
export function setOverride(key, fn) {
  const all = getOverrides();
  const cur = all[key] || {};
  const next = fn(JSON.parse(JSON.stringify(cur)));
  if (next && Object.keys(next).length) all[key] = next; else delete all[key];
  try { localStorage.setItem(KEYS.overrides, JSON.stringify(all)); } catch (e) { /* niente */ }
}
function pruneOverrides() {
  const all = getOverrides();
  const limit = addDays(isoDay(), -1);
  let changed = false;
  for (const k of Object.keys(all)) if (k.slice(0, 10) < limit) { delete all[k]; changed = true; }
  if (changed) try { localStorage.setItem(KEYS.overrides, JSON.stringify(all)); } catch (e) { /* niente */ }
}
