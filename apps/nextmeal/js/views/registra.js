/**
 * registra.js — registrazione di un pasto (#/registra) e modifica di uno già registrato (#/pasto/<id>).
 * Si sceglie il momento, si aggiungono i cibi (o un pasto tipo) e per ognuno la porzione.
 * La bozza resta in memoria se si passa a creare un nuovo cibo e poi si torna qui.
 */
import { el, icon, toast, confirmDialog, norm, fmtNum, todayIso, dayName, byName } from '../ui.js';
import { SLOTS, CATEGORIES, OIL, slotForHour, slotLabel, categoryLabel } from '../config.js';
import {
  state, activeFoods, getFood, getMeal, templatesSorted, itemFromFood, createMeal, updateMeal, deleteMeal, setOverride,
} from '../store.js';
import { mealTotals, defaultOil } from '../engine/nutrition.js';
import { sizeSeg, segmented, itemSub, macrosText, toggle, foodSub } from '../components.js';
import { addFoodMenu } from './catalogo.js';

let draft = null;        // { mode: 'new'|'edit', id, day, slot, items, oil, oilTouched, dirty, resume, back }
let pendingPlan = null;  // pasto proposto dal piano («Mangiato»)

/** Chiamata da Oggi: la prossima apertura di #/registra?piano=1 parte da questo pasto. */
export function setPlanDraft(d) { pendingPlan = d; }

/** Chiamata dopo la creazione di un nuovo cibo partita da qui: lo aggiunge alla bozza. */
export function addFoodToDraft(food) {
  if (!draft) return;
  draft.items.push(itemFromFood(food));
  draft.dirty = true;
}

const copy = o => JSON.parse(JSON.stringify(o));

function freshDraft(ctx) {
  if (ctx.params[0]) {
    const m = getMeal(ctx.params[0]);
    if (!m) return null;
    return { mode: 'edit', id: m.id, day: m.day, slot: m.slot, items: copy(m.items || []), oil: !!m.oil, oilTouched: true, dirty: false };
  }
  if (ctx.query.get('piano') && pendingPlan) {
    const p = pendingPlan;
    pendingPlan = null;
    return { mode: 'new', day: p.day, slot: p.slot, items: copy(p.items), oil: defaultOil(p.slot, p.items), oilTouched: false, dirty: true, fromPlan: true };
  }
  const now = new Date();
  const day = /^\d{4}-\d{2}-\d{2}$/.test(ctx.query.get('day') || '') ? ctx.query.get('day') : todayIso();
  const slot = SLOTS.some(s => s.key === ctx.query.get('slot')) ? ctx.query.get('slot') : slotForHour(now.getHours() + now.getMinutes() / 60);
  return { mode: 'new', day, slot, items: [], oil: defaultOil(slot, []), oilTouched: false, dirty: false, back: ctx.query.get('day') ? '#/giorno/' + day : null };
}

export function render(ctx) {
  const editing = !!ctx.params[0];
  const resumable = draft && draft.resume && (editing ? draft.mode === 'edit' && draft.id === ctx.params[0] : draft.mode === 'new');
  if (!resumable) draft = freshDraft(ctx);
  if (!draft) {
    ctx.setTitle('Pasto');
    ctx.setBack('#/diario');
    ctx.view.appendChild(el('div', { class: 'placeholder' }, el('strong', { text: 'Pasto non trovato' }),
      el('p', { text: 'Forse è stato eliminato.' }), el('a', { class: 'tk-btn', href: '#/diario', text: 'Vai al diario' })));
    return;
  }
  draft.resume = false;
  const d = draft;
  const back = d.mode === 'edit' ? '#/giorno/' + d.day : (d.back || '#/oggi');
  ctx.setTitle(d.mode === 'edit' ? 'Modifica pasto' : 'Registra pasto');
  ctx.setBack(back);
  ctx.setLeaveGuard(() => d.dirty);
  if (d.mode === 'edit') {
    ctx.setActions(el('button', { type: 'button', class: 'round-btn', 'aria-label': 'Elimina il pasto', on: { click: async () => {
      const ok = await confirmDialog({ title: 'Eliminare il pasto?', text: slotLabel(d.slot) + ' di ' + dayName(d.day).toLowerCase() + '. Non si può annullare.', ok: 'Elimina', danger: true });
      if (!ok) return;
      try { await deleteMeal(d.id); d.dirty = false; draft = null; toast('Pasto eliminato.', 'ok'); ctx.go('#/giorno/' + d.day); } catch (e) { /* avviso già mostrato */ }
    } } }, icon('trash')));
  }

  const setDirty = () => { d.dirty = true; };
  const refreshOil = () => { if (!d.oilTouched) d.oil = defaultOil(d.slot, d.items); };

  /* ---- quando ---- */
  const dateInput = el('input', { class: 'tk-input', type: 'date', value: d.day, max: todayIso(), 'aria-label': 'Giorno',
    on: { change: () => { if (dateInput.value) { d.day = dateInput.value; setDirty(); } } } });
  const when = el('section', { class: 'card pad' },
    el('div', { class: 'field' }, el('span', { class: 'field-label', text: 'Momento' }),
      segmented(SLOTS.map(s => ({ key: s.key, label: s.label })), d.slot, v => { d.slot = v; setDirty(); refreshOil(); drawPlate(); }, 'Momento del pasto')),
    el('div', { class: 'field' }, el('label', { class: 'field-label', text: 'Giorno' }), dateInput));

  /* ---- nel piatto ---- */
  const plate = el('section', { class: 'card pad' });
  const drawPlate = () => {
    plate.textContent = '';
    plate.appendChild(el('h2', { class: 'card-title', text: 'Nel piatto' }));
    if (!d.items.length) {
      plate.appendChild(el('p', { class: 'hint', text: 'Ancora nessun cibo: sceglili qui sotto o tocca un pasto tipo.' }));
    } else {
      plate.appendChild(el('ul', { class: 'plate' }, d.items.map((it, i) => {
        const sub = el('div', { class: 'row-sub', text: itemSub(it) });
        return el('li', { class: 'plate-item' },
          el('div', { class: 'plate-top' },
            el('div', { class: 'row-main' }, el('div', { class: 'row-title', text: it.name }), sub),
            el('button', { type: 'button', class: 'round-btn subtle', 'aria-label': 'Togli ' + it.name, on: { click: () => {
              d.items.splice(i, 1); setDirty(); refreshOil(); drawPlate(); drawList();
            } } }, icon('close'))),
          sizeSeg(it.size, size => { it.size = size; setDirty(); sub.textContent = itemSub(it); drawTotals(); }, { compact: false, label: 'Porzione di ' + it.name }));
      })));
    }
    plate.appendChild(toggle({ label: 'Condimento', sub: OIL.label + ', ' + OIL.kcal + ' kcal', checked: d.oil,
      onChange: v => { d.oil = v; d.oilTouched = true; setDirty(); drawTotals(); } }));
    plate.appendChild(totalsLine);
    drawTotals();
  };
  const totalsLine = el('p', { class: 'plate-totals' });
  const drawTotals = () => { totalsLine.textContent = d.items.length || d.oil ? 'Totale: ' + macrosText(mealTotals(d)) : ''; };

  /* ---- pasti tipo ---- */
  const templates = templatesSorted().filter(t => (t.items || []).some(i => getFood(i.food_id)));
  const tplBox = templates.length ? el('section', { class: 'tpl-box' },
    el('h2', { class: 'section-title', text: 'Pasti tipo' }),
    el('div', { class: 'chips scroll' }, templates.map(t => el('button', { type: 'button', class: 'tk-chip', on: { click: () => {
      for (const ti of t.items || []) {
        const f = getFood(ti.food_id);
        if (f && !f.archived_at) d.items.push(itemFromFood(f, ti.size || 'normale'));
      }
      setDirty(); refreshOil(); drawPlate(); drawList();
      toast('Aggiunto «' + t.name + '».');
    } } }, icon('layers'), t.name)))) : null;

  /* ---- scelta dei cibi ---- */
  let cat = null;
  const search = el('input', { class: 'tk-input', type: 'search', placeholder: 'Cerca nel catalogo', autocomplete: 'off', 'aria-label': 'Cerca nel catalogo', on: { input: () => drawList() } });
  const chips = el('div', { class: 'chips scroll' });
  const list = el('ul', { class: 'list' });
  const foods = activeFoods();
  const usage = new Map();
  const since = new Date(Date.now() - 60 * 86400000).toISOString().slice(0, 10);
  for (const m of state.meals) {
    if (m.day < since) continue;
    for (const i of m.items || []) usage.set(i.food_id, (usage.get(i.food_id) || 0) + (m.slot === d.slot ? 3 : 1));
  }
  const cats = CATEGORIES.filter(c => foods.some(f => f.category === c.key));
  const drawChips = () => {
    chips.textContent = '';
    chips.appendChild(el('button', { type: 'button', class: 'tk-chip', 'aria-pressed': String(!cat), text: 'Più usati', on: { click: () => { cat = null; drawChips(); drawList(); } } }));
    for (const c of cats) chips.appendChild(el('button', { type: 'button', class: 'tk-chip', 'aria-pressed': String(cat === c.key), text: c.label,
      on: { click: () => { cat = c.key; drawChips(); drawList(); } } }));
  };
  const drawList = () => {
    const q = norm(search.value.trim());
    list.textContent = '';
    let shown = foods.filter(f => (!cat || f.category === cat) && (!q || norm(f.name + ' ' + (f.brand || '')).includes(q)));
    if (!cat && !q) shown = shown.sort((a, b) => (usage.get(b.id) || 0) - (usage.get(a.id) || 0) || byName(a, b)).slice(0, 12);
    else shown.sort(byName);
    if (!foods.length) { list.appendChild(el('li', {}, el('p', { class: 'empty', text: 'Il catalogo è vuoto: aggiungi il primo cibo.' }))); return; }
    if (!shown.length) { list.appendChild(el('li', {}, el('p', { class: 'empty', text: 'Nessun cibo trovato.' }))); return; }
    const inPlate = new Set(d.items.map(i => i.food_id));
    for (const f of shown) {
      const added = inPlate.has(f.id);
      list.appendChild(el('li', {}, el('button', { type: 'button', class: 'row' + (added ? ' added' : ''), 'aria-pressed': String(added), on: { click: () => {
        if (added) { const k = d.items.findIndex(i => i.food_id === f.id); d.items.splice(k, 1); }
        else d.items.push(itemFromFood(f));
        setDirty(); refreshOil(); drawPlate(); drawList();
      } } },
        el('span', { class: 'add-mark' }, icon(added ? 'check' : 'plus')),
        el('div', { class: 'row-main' }, el('div', { class: 'row-title', text: f.name }),
          el('div', { class: 'row-sub', text: categoryLabel(f.category) + ' · ' + foodSub(f) })))));
    }
  };

  const newFoodBtn = el('button', { type: 'button', class: 'tk-btn btn-block dashed', on: { click: () => {
    d.resume = true;
    ctx.setLeaveGuard(null);                 // si va a creare il cibo e poi si torna qui: la bozza resta
    addFoodMenu(ctx, { returnTo: '#/' + ctx.path, onCancel: () => { d.resume = false; ctx.setLeaveGuard(() => d.dirty); } });
  } } }, icon('plus'), 'Nuovo cibo');

  const saveBtn = el('button', { type: 'button', class: 'tk-btn tk-btn--primary btn-big grow', on: { click: save } }, icon('check'), d.mode === 'edit' ? 'Salva le modifiche' : 'Salva il pasto');

  async function save() {
    if (!d.items.length) { toast('Aggiungi almeno un cibo.', 'error'); return; }
    if (!d.day || d.day > todayIso()) { toast('Il giorno non può essere nel futuro.', 'error'); return; }
    saveBtn.disabled = true;
    try {
      const data = { day: d.day, slot: d.slot, items: d.items, oil: d.oil };
      if (d.mode === 'edit') await updateMeal(d.id, data); else await createMeal(data);
      setOverride(d.day + '|' + d.slot, () => null);       // le scelte manuali sul piano per quel pasto non servono più
      d.dirty = false;
      draft = null;
      toast((d.mode === 'edit' ? 'Modifiche salvate' : 'Pasto registrato') + ': ' + fmtNum(mealTotals(data).kcal, 0) + ' kcal.', 'ok');
      ctx.go(d.mode === 'edit' || d.back ? '#/giorno/' + d.day : '#/oggi');
    } catch (e) { saveBtn.disabled = false; }
  }

  drawPlate();
  drawChips();
  drawList();
  ctx.view.append(
    d.fromPlan ? el('p', { class: 'hint', text: 'Ecco il pasto proposto: correggi cibi e porzioni se hai mangiato qualcosa di diverso, poi salva.' }) : null,
    when, plate, tplBox,
    el('h2', { class: 'section-title', text: 'Aggiungi cibi' }),
    el('div', { class: 'stack' }, search, chips),
    list,
    el('div', { class: 'stack top-gap' }, newFoodBtn),
    el('div', { class: 'form-actions' }, saveBtn));
}
