// NextMeal — test del fabbisogno, del piano dei pasti e della vista settimanale.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dailyTargets, bmr, mealTotals, sumMeals, fromPer100, defaultOil, addDays } from '../js/engine/nutrition.js';
import { buildPlan, upcomingSlots, alternatives, newIdeas, planToItems, planTotals } from '../js/engine/planner.js';
import { weeklyStats } from '../js/engine/stats.js';
import { GENERIC_FOODS, genericById } from '../js/data/generic-foods.js';
import { CATEGORIES, DEFAULT_FREQ, SIZES } from '../js/config.js';

const at = (day, h = 12) => new Date(day + 'T' + String(h).padStart(2, '0') + ':00:00');

/** Catalogo di prova: cibi della tabella generica, con id uguali al loro id generico. */
function catalog(ids) {
  return ids.map(id => { const g = genericById(id); assert.ok(g, id); return { ...g, source_ref: g.id }; });
}
const CAT = catalog(['pasta', 'riso', 'pane', 'petto-pollo', 'petto-tacchino', 'vitello', 'merluzzo', 'salmone',
  'uova', 'ceci-scatola', 'lenticchie-scatola', 'mozzarella', 'bresaola', 'zucchine', 'spinaci', 'insalata', 'mela', 'banana']);
const food = id => CAT.find(f => f.id === id);
const meal = (day, slot, ids, extra = {}) => ({
  day, slot, oil: slot === 'pranzo' || slot === 'cena',
  items: ids.map(id => ({ food_id: id, name: food(id).name, category: food(id).category, size: 'normale',
    kcal: food(id).kcal, protein: food(id).protein, carbs: food(id).carbs, fat: food(id).fat })),
  ...extra,
});
const TARGETS = { kcal: 2400, protein: 120 };

test('tabella generica: id unici, categorie valide, porzioni coerenti', () => {
  const ids = new Set();
  const cats = new Set(CATEGORIES.map(c => c.key));
  assert.ok(GENERIC_FOODS.length >= 180);
  for (const g of GENERIC_FOODS) {
    assert.ok(!ids.has(g.id), 'id doppio ' + g.id);
    ids.add(g.id);
    assert.ok(cats.has(g.category), g.id);
    assert.ok(g.portion_grams > 0 && g.kcal >= 0, g.id);
    const est = g.per100.protein * 4 + g.per100.carbs * 4 + g.per100.fat * 9;
    if (!['vino', 'birra'].includes(g.id)) assert.ok(Math.abs(g.per100.kcal - est) / g.per100.kcal < 0.25, g.id + ': kcal e macro non tornano');
  }
  // ogni ruolo del piano ha cibi nella tabella
  for (const k of ['carboidrati', 'pesce', 'carne_bianca', 'legumi', 'verdura', 'frutta']) assert.ok(GENERIC_FOODS.some(g => g.category === k), k);
});

test('fabbisogno: Mifflin-St Jeor e obiettivi', () => {
  assert.equal(Math.round(bmr({ sex: 'uomo', weight: 75, height: 179, age: 35 })), 1699);
  assert.equal(Math.round(bmr({ sex: 'donna', weight: 60, height: 165, age: 35 })), 1295);
  const p = { sex: 'uomo', birth_year: 1991, height_cm: 179, activity: 1.375, goal: 'mantenimento' };
  const t = dailyTargets(p, 75, new Date('2026-12-05T12:00:00'));
  assert.equal(t.kcal, 2340);
  assert.equal(t.protein, 120);
  assert.ok(Math.abs(t.protein * 4 + t.carbs * 4 + t.fat * 9 - t.kcal) < 10);
  assert.equal(dailyTargets({ ...p, goal: 'perdita' }, 75, new Date('2026-12-05')).kcal, 1990);
  assert.equal(dailyTargets({ ...p, goal: 'massa' }, 75, new Date('2026-12-05')).kcal, 2570);
  assert.equal(dailyTargets({ ...p, height_cm: null }, 75), null);
  assert.equal(dailyTargets(p, null), null);
});

test('totali: porzioni, olio e valori per 100 g', () => {
  const m = meal('2026-12-01', 'pranzo', ['pasta', 'zucchine']);
  const t = mealTotals(m);
  assert.equal(t.kcal, food('pasta').kcal + food('zucchine').kcal + 90);
  const big = { ...m, oil: false, items: m.items.map(i => ({ ...i, size: 'abbondante' })) };
  assert.equal(mealTotals(big).kcal, Math.round((food('pasta').kcal + food('zucchine').kcal) * 1.4));
  assert.deepEqual(fromPer100({ kcal: 353, protein: 10.9, carbs: 79.1, fat: 1.4 }, 80), { kcal: 282, protein: 8.7, carbs: 63.3, fat: 1.1 });
  assert.equal(defaultOil('cena', []), true);
  assert.equal(defaultOil('colazione', []), false);
  assert.equal(defaultOil('cena', [{ category: 'fuori' }]), false);
  assert.equal(sumMeals([m, m]).kcal, t.kcal * 2);
});

test('prossimi pasti: salta quelli registrati e quelli ormai passati', () => {
  const day = '2026-12-05';
  assert.deepEqual(upcomingSlots([], at(day, 9)).map(s => s.key), [day + '|pranzo', day + '|cena', addDays(day, 1) + '|pranzo']);
  assert.deepEqual(upcomingSlots([meal(day, 'pranzo', ['pasta'])], at(day, 14)).map(s => s.slot), ['cena', 'pranzo', 'cena']);
  assert.equal(upcomingSlots([], at(day, 17))[0].key, day + '|cena');
  assert.equal(upcomingSlots([], at(day, 23))[0].key, addDays(day, 1) + '|pranzo');
});

test('piano: tre pasti, solo cibi del catalogo, proteine diverse di fila', () => {
  const plan = buildPlan({ foods: CAT, meals: [], targets: TARGETS, now: at('2026-12-05', 9) });
  assert.equal(plan.meals.length, 3);
  assert.deepEqual(plan.missing, []);
  const ids = new Set(CAT.map(f => f.id));
  for (const m of plan.meals) {
    for (const it of m.items) assert.ok(ids.has(it.food.id));
    assert.ok(m.items.some(i => i.role === 'protein'));
    assert.ok(m.items.some(i => i.role === 'carb'));
    assert.ok(m.items.some(i => i.role === 'veg'));
  }
  const cats = plan.meals.map(m => m.proteinCat);
  assert.notEqual(cats[0], cats[1]);
  assert.notEqual(cats[1], cats[2]);
  // stabile: stessi dati, stesso piano
  const again = buildPlan({ foods: CAT, meals: [], targets: TARGETS, now: at('2026-12-05', 9) });
  assert.deepEqual(again.meals.map(m => m.items.map(i => i.food.id)), plan.meals.map(m => m.items.map(i => i.food.id)));
});

test('piano: segue le frequenze (dopo tanta carne propone pesce o legumi)', () => {
  const meals = [];
  for (let i = 1; i <= 6; i++) {
    const d = addDays('2026-12-05', -i);
    meals.push(meal(d, 'pranzo', ['pasta', 'petto-pollo', 'zucchine']), meal(d, 'cena', ['pane', 'vitello', 'insalata']));
  }
  const plan = buildPlan({ foods: CAT, meals, targets: TARGETS, now: at('2026-12-05', 9) });
  const cats = plan.meals.map(m => m.proteinCat);
  assert.ok(!cats.includes('carne_rossa'), cats.join());
  assert.ok(!cats.includes('carne_bianca'), cats.join());
  for (const c of cats) assert.ok(['pesce', 'legumi', 'uova', 'formaggi'].includes(c), c);
});

test('piano: dentro la categoria sceglie il cibo non mangiato da più tempo', () => {
  const meals = [meal('2026-12-03', 'cena', ['riso', 'merluzzo', 'spinaci'])];
  const plan = buildPlan({ foods: CAT, meals, targets: TARGETS, now: at('2026-12-05', 9), freq: { ...DEFAULT_FREQ, pesce: [5, 6] } });
  const fish = plan.meals.flatMap(m => m.items).filter(i => i.food.category === 'pesce');
  assert.ok(fish.length);
  assert.equal(fish[0].food.id, 'salmone');
});

test('piano: porzioni adattate a quanto manca alla giornata', () => {
  const day = '2026-12-05';
  const light = buildPlan({ foods: CAT, meals: [], targets: TARGETS, now: at(day, 9) }).meals[0];
  // colazione abbondante e pranzo fuori casa enorme: la cena deve essere più leggera
  const heavy = [
    { day, slot: 'colazione', oil: false, items: [{ food_id: 'x', category: 'colazione', size: 'normale', kcal: 700, protein: 20, carbs: 90, fat: 25 }] },
    { day, slot: 'pranzo', oil: false, items: [{ food_id: 'pizza', category: 'fuori', size: 'normale', kcal: 1300, protein: 45, carbs: 160, fat: 50 }] },
  ];
  const dinner = buildPlan({ foods: CAT, meals: heavy, targets: TARGETS, now: at(day, 15) }).meals[0];
  assert.equal(dinner.slot, 'cena');
  assert.ok(dinner.target.kcal < light.target.kcal);
  assert.ok(dinner.totals.kcal < 900, String(dinner.totals.kcal));
  const carb = dinner.items.find(i => i.role === 'carb');
  assert.notEqual(carb.size, 'abbondante');
});

test('piano: compensa l\'eccesso di ieri', () => {
  const y = '2026-12-04';
  const big = { food_id: 'pizza', category: 'fuori', size: 'normale', kcal: 1700, protein: 60, carbs: 200, fat: 70 };
  const meals = [{ day: y, slot: 'pranzo', oil: false, items: [big] }, { day: y, slot: 'cena', oil: false, items: [big] }];
  const normal = buildPlan({ foods: CAT, meals: [], targets: TARGETS, now: at('2026-12-05', 9) }).meals[0];
  const after = buildPlan({ foods: CAT, meals, targets: TARGETS, now: at('2026-12-05', 9) }).meals[0];
  assert.ok(after.target.adjust < 0);
  assert.ok(after.target.kcal < normal.target.kcal);
});

test('piano: frutta solo se nella giornata manca', () => {
  const day = '2026-12-05';
  const withFruit = [meal(day, 'colazione', ['mela', 'banana'])];
  const plan = buildPlan({ foods: CAT, meals: withFruit, targets: TARGETS, now: at(day, 9) });
  assert.ok(!plan.meals.filter(m => m.day === day).some(m => m.items.some(i => i.role === 'fruit')));
  const plan2 = buildPlan({ foods: CAT, meals: [], targets: TARGETS, now: at(day, 9) });
  assert.ok(plan2.meals.filter(m => m.day === day).some(m => m.items.some(i => i.role === 'fruit')));
});

test('piano: rispetta le scelte manuali (scarta, scegli, cambia categoria)', () => {
  const now = at('2026-12-05', 9);
  const base = buildPlan({ foods: CAT, meals: [], targets: TARGETS, now });
  const first = base.meals[0];
  const prot = first.items.find(i => i.role === 'protein').food;
  const carb = first.items.find(i => i.role === 'carb').food;
  const ov = { [first.key]: { skip: { carb: [carb.id] }, skipCats: [prot.category] } };
  const changed = buildPlan({ foods: CAT, meals: [], targets: TARGETS, now, overrides: ov }).meals[0];
  assert.notEqual(changed.items.find(i => i.role === 'carb').food.id, carb.id);
  assert.notEqual(changed.proteinCat, prot.category);
  const picked = buildPlan({ foods: CAT, meals: [], targets: TARGETS, now, overrides: { [first.key]: { pick: { protein: 'bresaola' } } } }).meals[0];
  assert.equal(picked.items.find(i => i.role === 'protein').food.id, 'bresaola');
  assert.equal(picked.proteinCat, 'salumi');
});

test('piano: catalogo incompleto e senza obiettivi', () => {
  const plan = buildPlan({ foods: catalog(['pasta', 'zucchine']), meals: [], targets: null, now: at('2026-12-05', 9) });
  assert.deepEqual(plan.missing.sort(), ['fruit', 'protein']);
  for (const m of plan.meals) {
    assert.equal(m.target, null);
    for (const it of m.items) assert.equal(it.size, 'normale');
  }
  assert.deepEqual(buildPlan({ foods: [], meals: [], now: at('2026-12-05', 9) }).meals.every(m => m.items.length === 0), true);
});

test('alternative, idee nuove e voci da registrare', () => {
  const alt = alternatives({ foods: CAT, meals: [], role: 'protein', current: food('merluzzo') });
  assert.equal(alt[0].id, 'salmone');                       // prima la stessa categoria
  assert.ok(!alt.some(f => f.id === 'merluzzo'));
  const ideas = newIdeas({ generic: GENERIC_FOODS, foods: CAT, category: 'pesce', seed: 'x' });
  assert.ok(ideas.length > 5);
  assert.ok(!ideas.some(g => g.id === 'merluzzo' || g.id === 'salmone'));
  const p = buildPlan({ foods: CAT, meals: [], targets: TARGETS, now: at('2026-12-05', 9) }).meals[0];
  const items = planToItems(p);
  assert.equal(mealTotals({ items, oil: true }).kcal, planTotals(p.items).kcal);
});

test('vista settimanale', () => {
  const meals = [
    meal('2026-12-01', 'pranzo', ['pasta', 'merluzzo', 'zucchine']),
    meal('2026-12-01', 'cena', ['pane', 'vitello']),
    meal('2026-12-02', 'pranzo', ['riso', 'salmone', 'spinaci', 'mela']),
    meal('2026-11-20', 'pranzo', ['riso', 'salmone']),          // fuori dalla settimana
  ];
  const s = weeklyStats({ meals, endDay: '2026-12-07', targets: TARGETS });
  assert.equal(s.from, '2026-12-01');
  assert.equal(s.mainMeals, 3);
  const c = k => s.categories.find(x => x.key === k);
  assert.equal(c('pesce').count, 2);
  assert.equal(c('pesce').state, 'ok');
  assert.equal(c('carne_rossa').count, 1);
  assert.equal(c('legumi').state, 'basso');
  assert.deepEqual(s.veg, { meals: 2, of: 3 });
  assert.equal(s.fullDays, 1);
  assert.ok(s.kcal.avg > 0);
  assert.equal(SIZES.length, 3);
});
