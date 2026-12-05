/**
 * pasto-tipo.js — pasto tipo nuovo (#/pasto-tipo/nuovo) o da modificare (#/pasto-tipo/<id>):
 * un nome e un elenco di cibi con la porzione, da aggiungere con un tocco quando si registra un pasto.
 */
import { el, icon, toast, confirmDialog } from '../ui.js';
import { SLOTS } from '../config.js';
import { getTemplate, getFood, activeFoods, createTemplate, updateTemplate, deleteTemplate, itemFromFood } from '../store.js';
import { mealTotals } from '../engine/nutrition.js';
import { sizeSeg, segmented, itemSub, macrosText, pickFood } from '../components.js';
import { addFoodMenu } from './catalogo.js';

let draft = null;   // { id, name, slot, items: [{ food_id, size }], dirty, resume }

/** Dopo la creazione di un nuovo cibo partita da qui: lo aggiunge al pasto tipo in modifica. */
export function addFoodToTemplate(food) {
  if (!draft) return;
  draft.items.push({ food_id: food.id, size: 'normale' });
  draft.dirty = true;
}

export function render(ctx) {
  const id = ctx.params[0] || null;
  const resumable = draft && draft.resume && draft.id === id;
  if (!resumable) {
    const t = id ? getTemplate(id) : null;
    if (id && !t) {
      ctx.setTitle('Pasto tipo');
      ctx.setBack('#/catalogo');
      ctx.view.appendChild(el('div', { class: 'placeholder' }, el('strong', { text: 'Pasto tipo non trovato' }), el('a', { class: 'tk-btn', href: '#/catalogo', text: 'Torna al catalogo' })));
      return;
    }
    draft = t ? { id, name: t.name, slot: t.slot || '', items: JSON.parse(JSON.stringify(t.items || [])), dirty: false }
      : { id: null, name: '', slot: '', items: [], dirty: false };
  }
  const d = draft;
  d.resume = false;
  ctx.setTitle(id ? 'Pasto tipo' : 'Nuovo pasto tipo');
  ctx.setBack('#/catalogo');
  ctx.setLeaveGuard(() => d.dirty);
  if (id) {
    ctx.setActions(el('button', { type: 'button', class: 'round-btn', 'aria-label': 'Elimina il pasto tipo', on: { click: async () => {
      const ok = await confirmDialog({ title: 'Eliminare «' + d.name + '»?', text: 'I pasti già registrati non cambiano.', ok: 'Elimina', danger: true });
      if (!ok) return;
      try { await deleteTemplate(id); d.dirty = false; draft = null; toast('Pasto tipo eliminato.', 'ok'); ctx.go('#/catalogo'); } catch (e) { /* avviso già mostrato */ }
    } } }, icon('trash')));
  }

  const name = el('input', { class: 'tk-input', type: 'text', id: 't-name', value: d.name, autocomplete: 'off', placeholder: 'Es. Pranzo classico', autofocus: !id,
    on: { input: () => { d.name = name.value; d.dirty = true; } } });

  const box = el('div');
  const totals = el('p', { class: 'plate-totals' });
  const items = () => d.items.map(i => { const f = getFood(i.food_id); return f ? { ...itemFromFood(f, i.size), ref: i } : null; }).filter(Boolean);
  const drawTotals = () => { const it = items(); totals.textContent = it.length ? 'Totale: ' + macrosText(mealTotals({ items: it })) + ' (olio escluso)' : ''; };
  const draw = () => {
    box.textContent = '';
    const list = items();
    if (!list.length) box.appendChild(el('p', { class: 'hint', text: 'Ancora nessun cibo.' }));
    else box.appendChild(el('ul', { class: 'plate' }, list.map(it => {
      const sub = el('div', { class: 'row-sub', text: itemSub(it) });
      return el('li', { class: 'plate-item' },
        el('div', { class: 'plate-top' },
          el('div', { class: 'row-main' }, el('div', { class: 'row-title', text: it.name }), sub),
          el('button', { type: 'button', class: 'round-btn subtle', 'aria-label': 'Togli ' + it.name, on: { click: () => {
            d.items.splice(d.items.indexOf(it.ref), 1); d.dirty = true; draw();
          } } }, icon('close'))),
        sizeSeg(it.size, size => { it.ref.size = size; it.size = size; d.dirty = true; sub.textContent = itemSub(it); drawTotals(); }, { compact: false }));
    })));
    drawTotals();
  };
  draw();

  const addBtn = el('button', { type: 'button', class: 'tk-btn btn-block dashed', on: { click: async () => {
    const f = await pickFood({ title: 'Aggiungi un cibo', foods: activeFoods(), footer: close => el('div', { class: 'sheet-actions' },
      el('button', { type: 'button', class: 'tk-btn', on: { click: () => {
        close(null);
        d.resume = true;
        ctx.setLeaveGuard(null);
        addFoodMenu(ctx, { returnTo: '#/' + ctx.path, onCancel: () => { d.resume = false; ctx.setLeaveGuard(() => d.dirty); } });
      } } }, icon('plus'), 'Nuovo cibo')) });
    if (!f) return;
    d.items.push({ food_id: f.id, size: 'normale' });
    d.dirty = true;
    draw();
  } } }, icon('plus'), 'Aggiungi un cibo');

  const saveBtn = el('button', { type: 'button', class: 'tk-btn tk-btn--primary btn-big grow', on: { click: async () => {
    const n = d.name.trim();
    if (!n) { toast('Scrivi il nome del pasto tipo.', 'error'); name.focus(); return; }
    if (!d.items.length) { toast('Aggiungi almeno un cibo.', 'error'); return; }
    saveBtn.disabled = true;
    try {
      const data = { name: n, slot: d.slot || null, items: d.items.filter(i => getFood(i.food_id)) };
      if (id) await updateTemplate(id, data); else await createTemplate(data);
      d.dirty = false; draft = null;
      toast('Pasto tipo salvato.', 'ok');
      ctx.go('#/catalogo');
    } catch (e) { saveBtn.disabled = false; }
  } } }, icon('check'), 'Salva');

  ctx.view.append(
    el('section', { class: 'card pad form' },
      el('div', { class: 'field' }, el('label', { class: 'field-label', for: 't-name', text: 'Nome' }), name),
      el('div', { class: 'field' }, el('span', { class: 'field-label', text: 'Di solito per' }),
        segmented([{ key: '', label: 'Tutti' }, ...SLOTS.map(s => ({ key: s.key, label: s.label }))], d.slot, v => { d.slot = v; d.dirty = true; }, 'Momento'))),
    el('section', { class: 'card pad' }, el('h2', { class: 'card-title', text: 'Cibi' }), box, totals, addBtn),
    el('div', { class: 'form-actions' }, saveBtn));
}
