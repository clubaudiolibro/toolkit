/**
 * cibo.js — scheda di un cibo del catalogo: nuovo (#/cibo/nuovo, precompilato da tabella, Open Food Facts
 * o a mano) e modifica (#/cibo/<id>), con archivio ed eliminazione.
 */
import { el, icon, toast, confirmDialog, fmtNum, parseNum } from '../ui.js';
import { CATEGORIES, categoryLabel } from '../config.js';
import { getFood, createFood, updateFood, archiveFood, restoreFood, deleteFood, foodUsage, state } from '../store.js';
import { fromPer100 } from '../engine/nutrition.js';
import { genericSheet } from './catalogo.js';
import { addFoodToDraft } from './registra.js';
import { addFoodToTemplate } from './pasto-tipo.js';

let pending = null;   // bozza di un nuovo cibo, preparata dal catalogo

export function setFoodDraft(d) { pending = d; }

const SOURCE_TEXT = {
  generico: 'Dalla tabella dei cibi comuni',
  off: 'Da Open Food Facts',
  manuale: 'Inserito a mano',
  predefinito: 'Pasto fuori casa predefinito',
};

export function render(ctx) {
  const id = ctx.params[0];
  const food = id ? getFood(id) : null;
  if (id && !food) {
    ctx.setTitle('Cibo');
    ctx.setBack('#/catalogo');
    ctx.view.appendChild(el('div', { class: 'placeholder' }, el('strong', { text: 'Cibo non trovato' }), el('a', { class: 'tk-btn', href: '#/catalogo', text: 'Torna al catalogo' })));
    return;
  }
  if (!id && !pending) { ctx.go('#/catalogo'); return; }
  const d = id ? { ...food } : { ...pending };
  const returnTo = id ? null : d.returnTo;
  ctx.setTitle(id ? 'Modifica cibo' : 'Nuovo cibo');
  ctx.setBack(returnTo || '#/catalogo');

  let dirty = !id;
  ctx.setLeaveGuard(() => dirty);
  const mark = () => { dirty = true; };

  const field = (label, input, opt) => el('div', { class: 'field' },
    el('label', { class: 'field-label', for: input.id }, label, opt ? el('span', { class: 'opt', text: ' (facoltativo)' }) : null), input);
  const numInput = (key, ph) => el('input', { class: 'tk-input num-input', id: 'f-' + key, type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: ph,
    value: d[key] == null ? '' : String(d[key]).replace('.', ','), on: { input: mark } });

  const name = el('input', { class: 'tk-input', id: 'f-name', type: 'text', value: d.name || '', autocomplete: 'off', placeholder: 'Es. Yogurt greco', autofocus: !id && !d.name, on: { input: mark } });
  const brand = el('input', { class: 'tk-input', id: 'f-brand', type: 'text', value: d.brand || '', autocomplete: 'off', on: { input: mark } });
  const category = el('select', { class: 'tk-input', id: 'f-cat', on: { change: mark } },
    CATEGORIES.map(c => el('option', { value: c.key, text: c.label, selected: c.key === d.category })));
  const catHint = el('p', { class: 'hint', text: hintFor(d.category) });
  category.addEventListener('change', () => { catHint.textContent = hintFor(category.value); });
  const portion = el('input', { class: 'tk-input', id: 'f-portion', type: 'text', value: d.portion_label || '', autocomplete: 'off', placeholder: 'Es. 1 piatto, 1 vasetto', on: { input: mark } });
  const grams = numInput('portion_grams', 'g');
  const kcal = numInput('kcal', 'kcal');
  const protein = numInput('protein', 'g');
  const carbs = numInput('carbs', 'g');
  const fat = numInput('fat', 'g');
  let per100 = d.per100 || null;

  const per100Note = el('p', { class: 'hint' });
  const drawNote = () => {
    per100Note.textContent = per100
      ? 'Per 100 g: ' + fmtNum(per100.kcal, 0) + ' kcal, proteine ' + fmtNum(per100.protein) + ' g, carboidrati ' + fmtNum(per100.carbs) + ' g, grassi ' + fmtNum(per100.fat) + ' g. Se cambi i grammi della porzione, i valori si aggiornano da soli.'
      : 'Scrivi i valori di una porzione normale (li trovi sull\'etichetta o in una tabella nutrizionale).';
  };
  const fill = v => { kcal.value = fmtIn(v.kcal); protein.value = fmtIn(v.protein); carbs.value = fmtIn(v.carbs); fat.value = fmtIn(v.fat); };
  grams.addEventListener('input', () => {
    const g = parseNum(grams.value);
    if (per100 && g && g > 0) fill(fromPer100(per100, g));
  });
  // se si cambiano i valori a mano, quelli per 100 g non valgono più
  for (const inp of [kcal, protein, carbs, fat]) inp.addEventListener('input', () => { if (per100) { per100 = null; drawNote(); } });
  drawNote();

  const copyBtn = el('button', { type: 'button', class: 'tk-btn tk-btn--sm', on: { click: async () => {
    const g = await genericSheet({ title: 'Copia i valori da…', sub: 'Scegli un cibo simile: ne copio porzione e valori' });
    if (!g) return;
    per100 = g.per100;
    if (!name.value.trim()) name.value = g.name;
    category.value = g.category;
    if (!portion.value.trim() || portion.value === '1 porzione') portion.value = g.portion_label;
    grams.value = fmtIn(g.portion_grams);
    fill(g);
    drawNote();
    mark();
  } } }, icon('book'), 'Copia da un cibo comune');

  const saveBtn = el('button', { type: 'button', class: 'tk-btn tk-btn--primary btn-big grow', on: { click: save } }, icon('check'), id ? 'Salva' : 'Aggiungi al catalogo');

  async function save() {
    const data = {
      name: name.value.trim(), brand: brand.value.trim() || null, category: category.value,
      portion_label: portion.value.trim() || null,
      portion_grams: parseNum(grams.value), kcal: parseNum(kcal.value), protein: parseNum(protein.value), carbs: parseNum(carbs.value), fat: parseNum(fat.value),
      per100, source: d.source || 'manuale', source_ref: d.source_ref || null,
    };
    if (!data.name) { toast('Scrivi il nome.', 'error'); name.focus(); return; }
    const bad = [['portion_grams', grams, 5000], ['kcal', kcal, 5000], ['protein', protein, 500], ['carbs', carbs, 1000], ['fat', fat, 500]]
      .find(([k, , max]) => Number.isNaN(data[k]) || (data[k] != null && (data[k] < 0 || data[k] > max)));
    if (bad) { toast('Valore non valido: scrivi un numero (es. 12,5).', 'error'); bad[1].focus(); return; }
    if (data.portion_grams === 0) data.portion_grams = null;
    for (const k of ['protein', 'carbs', 'fat']) if (data[k] == null) data[k] = 0;
    if (data.kcal == null) {
      if (!data.protein && !data.carbs && !data.fat) { toast('Scrivi almeno le calorie della porzione.', 'error'); kcal.focus(); return; }
      data.kcal = Math.round(data.protein * 4 + data.carbs * 4 + data.fat * 9);
    }
    if (!id && data.source_ref && state.foods.some(f => f.source_ref === data.source_ref && !f.archived_at)) {
      const ok = await confirmDialog({ title: 'Già nel catalogo', text: 'Questo cibo è già nel catalogo. Aggiungerlo un\'altra volta?', ok: 'Aggiungi comunque' });
      if (!ok) return;
    }
    saveBtn.disabled = true;
    try {
      const saved = id ? await updateFood(id, data) : await createFood(data);
      dirty = false;
      pending = null;
      toast(id ? 'Modifiche salvate.' : 'Aggiunto al catalogo: ' + saved.name + '.', 'ok');
      if (returnTo && /^#\/(registra|pasto\/)/.test(returnTo)) addFoodToDraft(saved);
      if (returnTo && returnTo.startsWith('#/pasto-tipo')) addFoodToTemplate(saved);
      ctx.go(returnTo || '#/catalogo');
    } catch (e) { saveBtn.disabled = false; }
  }

  const info = [];
  if (d.source) {
    const ref = d.source === 'off' && d.source_ref ? ' · codice ' + d.source_ref : '';
    info.push(el('p', { class: 'hint', text: SOURCE_TEXT[d.source] + ref + '.' }));
  }
  if (d.incomplete) info.push(el('p', { class: 'hint warn-text', text: 'Su Open Food Facts mancano alcuni valori: completali copiandoli dall\'etichetta.' }));

  ctx.view.append(
    ...info,
    el('section', { class: 'card pad form' },
      field('Nome', name),
      field('Marca', brand, true),
      field('Categoria', category),
      catHint),
    el('section', { class: 'card pad form' },
      el('h2', { class: 'card-title', text: 'Porzione normale' }),
      el('div', { class: 'grid-2' }, field('Descrizione', portion), field('Grammi', grams, true)),
      el('h3', { class: 'card-sub', text: 'Valori di una porzione' }),
      el('div', { class: 'grid-2' }, field('Calorie (kcal)', kcal), field('Proteine (g)', protein), field('Carboidrati (g)', carbs), field('Grassi (g)', fat)),
      per100Note,
      d.source === 'manuale' || d.source === 'predefinito' ? copyBtn : null),
    el('div', { class: 'form-actions' }, saveBtn));


  if (id) ctx.view.appendChild(dangerZone(ctx, food));
}

const fmtIn = v => (v == null ? '' : String(Math.round(Number(v) * 10) / 10).replace('.', ','));

function hintFor(cat) {
  if (cat === 'colazione' || cat === 'altro') return 'Categoria registrabile ma mai proposta da sola nel piano dei pranzi e delle cene.';
  if (cat === 'fuori') return 'Pasto fuori casa: non viene mai suggerito e non riceve l\'olio automatico.';
  return 'Il piano propone questo cibo nei pranzi e nelle cene come ' + categoryLabel(cat).toLowerCase() + '.';
}

function dangerZone(ctx, food) {
  const use = foodUsage(food.id);
  const usage = 'Usato in ' + use.meals + (use.meals === 1 ? ' pasto registrato' : ' pasti registrati') + ' e in ' + use.templates + (use.templates === 1 ? ' pasto tipo.' : ' pasti tipo.');
  if (!food.archived_at) {
    return el('div', { class: 'danger-zone' }, el('p', { class: 'hint', text: usage }),
      el('button', { type: 'button', class: 'tk-btn btn-block', on: { click: async () => {
        const ok = await confirmDialog({ title: 'Archiviare ' + food.name + '?', text: 'Non comparirà più nei suggerimenti né tra i cibi da registrare. I pasti già salvati non cambiano e puoi ripristinarlo dall\'archivio.', ok: 'Archivia' });
        if (!ok) return;
        try { await archiveFood(food.id); toast('Archiviato.', 'ok'); ctx.setLeaveGuard(null); ctx.go('#/catalogo'); } catch (e) { /* avviso già mostrato */ }
      } } }, icon('archive'), 'Archivia'));
  }
  return el('div', { class: 'danger-zone' }, el('p', { class: 'hint', text: 'Questo cibo è in archivio. ' + usage }),
    el('div', { class: 'stack' },
      el('button', { type: 'button', class: 'tk-btn btn-block', on: { click: async () => {
        try { await restoreFood(food.id); toast('Ripristinato nel catalogo.', 'ok'); ctx.setLeaveGuard(null); ctx.go('#/catalogo'); } catch (e) { /* avviso già mostrato */ }
      } } }, icon('restore'), 'Ripristina nel catalogo'),
      el('button', { type: 'button', class: 'tk-btn btn-block danger-text', on: { click: async () => {
        const ok = await confirmDialog({ title: 'Eliminare per sempre?', text: 'I pasti già registrati conservano nome e valori, ma ' + food.name + ' sparirà dai pasti tipo. Non si può annullare.', ok: 'Elimina', danger: true });
        if (!ok) return;
        try { await deleteFood(food.id); toast('Eliminato.', 'ok'); ctx.setLeaveGuard(null); ctx.go('#/catalogo/archivio'); } catch (e) { /* avviso già mostrato */ }
      } } }, icon('trash'), 'Elimina per sempre')));
}
