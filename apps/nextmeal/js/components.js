/**
 * components.js — pezzi di interfaccia riusati in più schermate.
 */
import { el, icon, norm, fmtNum, customSheet, sheetHead, byName } from './ui.js';
import { CATEGORIES, SIZES, categoryLabel, sizeFactor } from './config.js';
import { itemTotals } from './engine/nutrition.js';

/** «640 kcal · P 32 · C 80 · G 18». */
export function macrosText(t, { kcalOnly = false } = {}) {
  const k = fmtNum(Math.round(t.kcal), 0) + ' kcal';
  if (kcalOnly) return k;
  return k + ' · P ' + fmtNum(t.protein, 0) + ' · C ' + fmtNum(t.carbs, 0) + ' · G ' + fmtNum(t.fat, 0);
}

/** Riga di sottotitolo di un cibo del catalogo: porzione e valori. */
export function foodSub(f) {
  const portion = [f.portion_label, f.portion_grams ? fmtNum(f.portion_grams, 0) + ' g' : null].filter(Boolean).join(' · ');
  return [f.brand, portion, fmtNum(Math.round(f.kcal), 0) + ' kcal', 'P ' + fmtNum(f.protein, 0) + ' g'].filter(Boolean).join(' · ');
}

/** Barra di avanzamento con etichetta: «Proteine 62 / 120 g». */
export function macroBar({ label, value, target, unit = 'g', big = false }) {
  const pct = target ? Math.min(100, Math.round((value / target) * 100)) : 0;
  const over = target && value > target * 1.1;
  return el('div', { class: 'mbar' + (big ? ' big' : '') + (over ? ' over' : '') },
    el('div', { class: 'mbar-head' },
      el('span', { class: 'mbar-label', text: label }),
      el('span', { class: 'mbar-value' },
        el('strong', { text: fmtNum(Math.round(value), 0) }),
        target ? ' / ' + fmtNum(Math.round(target), 0) + ' ' + unit : ' ' + unit)),
    target ? el('div', { class: 'mbar-track', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(Math.round(target)),
      'aria-valuenow': String(Math.round(value)), 'aria-label': label },
    el('span', { class: 'mbar-fill', style: 'width:' + pct + '%' })) : null);
}

/** Riepilogo di una giornata (calorie grandi + tre macro) rispetto agli obiettivi. */
export function dayTotalsCard(totals, targets, title) {
  return el('section', { class: 'card pad day-totals' },
    title ? el('h2', { class: 'card-title', text: title }) : null,
    macroBar({ label: 'Calorie', value: totals.kcal, target: targets && targets.kcal, unit: 'kcal', big: true }),
    el('div', { class: 'mbar-grid' },
      macroBar({ label: 'Proteine', value: totals.protein, target: targets && targets.protein }),
      macroBar({ label: 'Carboidrati', value: totals.carbs, target: targets && targets.carbs }),
      macroBar({ label: 'Grassi', value: totals.fat, target: targets && targets.fat })));
}

/** Controllo a tre posizioni per la porzione (Piccola / Normale / Abbondante). */
export function sizeSeg(value, onChange, { compact = true, label = 'Porzione' } = {}) {
  const box = el('div', { class: 'tk-seg size-seg', role: 'group', 'aria-label': label });
  const draw = v => {
    box.textContent = '';
    for (const s of SIZES) {
      box.appendChild(el('button', { type: 'button', 'aria-pressed': String(v === s.key), title: s.label,
        'aria-label': s.label, text: compact ? s.short : s.label,
        on: { click: () => { if (v !== s.key) { draw(s.key); onChange(s.key); } } } }));
    }
  };
  draw(value || 'normale');
  return box;
}

/** Controllo segmentato generico: options [{ key, label }]. */
export function segmented(options, value, onChange, label) {
  const box = el('div', { class: 'tk-seg', role: 'group', 'aria-label': label });
  const draw = v => {
    box.textContent = '';
    for (const o of options) {
      box.appendChild(el('button', { type: 'button', 'aria-pressed': String(v === o.key), text: o.label,
        on: { click: () => { draw(o.key); onChange(o.key); } } }));
    }
  };
  draw(value);
  return box;
}

/** Valori di una voce alla porzione scelta: «Abbondante · 395 kcal». */
export function itemSub(item) {
  const t = itemTotals(item);
  const size = SIZES.find(s => s.key === item.size);
  return (item.size && item.size !== 'normale' ? size.label + ' · ' : '') + fmtNum(t.kcal, 0) + ' kcal · P ' + fmtNum(t.protein, 0) + ' g';
}

/** Valori di un cibo alla porzione scelta (per i cibi del catalogo). */
export const scaled = (f, size) => ({ kcal: f.kcal * sizeFactor(size), protein: f.protein * sizeFactor(size) });

/**
 * Foglio per scegliere un cibo del catalogo, con ricerca e filtro per categoria.
 * opts: { title, foods, categories (limita), sub }. Restituisce il cibo scelto o null.
 */
export function pickFood({ title = 'Scegli un cibo', foods, categories, sub, footer }) {
  return customSheet((sheet, close) => {
    const list = el('ul', { class: 'list pick-list' });
    const cats = CATEGORIES.filter(c => (!categories || categories.includes(c.key)) && foods.some(f => f.category === c.key));
    let cat = null;
    const search = el('input', { class: 'tk-input', type: 'search', placeholder: 'Cerca', autocomplete: 'off', 'aria-label': 'Cerca un cibo',
      on: { input: () => draw() } });
    const chips = el('div', { class: 'chips scroll' });
    const drawChips = () => {
      chips.textContent = '';
      chips.appendChild(el('button', { type: 'button', class: 'tk-chip', 'aria-pressed': String(!cat), text: 'Tutti', on: { click: () => { cat = null; drawChips(); draw(); } } }));
      for (const c of cats) chips.appendChild(el('button', { type: 'button', class: 'tk-chip', 'aria-pressed': String(cat === c.key), text: c.label,
        on: { click: () => { cat = c.key; drawChips(); draw(); } } }));
    };
    const draw = () => {
      const q = norm(search.value.trim());
      list.textContent = '';
      const shown = foods.filter(f => (!categories || categories.includes(f.category)) && (!cat || f.category === cat)
        && (!q || norm(f.name + ' ' + (f.brand || '')).includes(q))).sort(byName);
      if (!shown.length) { list.appendChild(el('li', {}, el('p', { class: 'empty', text: foods.length ? 'Nessun risultato.' : 'Il catalogo è ancora vuoto.' }))); return; }
      for (const f of shown) {
        list.appendChild(el('li', {}, el('button', { type: 'button', class: 'row', on: { click: () => close(f) } },
          el('div', { class: 'row-main' },
            el('div', { class: 'row-title', text: f.name }),
            el('div', { class: 'row-sub', text: categoryLabel(f.category) + ' · ' + foodSub(f) })))));
      }
    };
    sheet.add(sheetHead(title, close, sub), foods.length > 8 ? search : null, cats.length > 1 ? chips : null, list, footer ? footer(close) : null);
    drawChips();
    draw();
  }, { tall: true }).then(v => v || null);
}

/** Riquadro di avviso con icona, testo e un'azione facoltativa (link). */
export function notice({ icon: ic = 'info', label, title, text, href, action, tone = 'info' }) {
  const body = el('div', { class: 'row-main' },
    label ? el('div', { class: 'notice-label', text: label }) : null,
    el('div', { class: 'row-title', text: title }),
    text ? el('div', { class: 'row-sub', text }) : null);
  const kids = [el('span', { class: 'row-icon' }, icon(ic)), body, action ? el('span', { class: 'tk-btn tk-btn--sm', text: action }) : null];
  return href ? el('a', { class: 'notice ' + tone, href }, kids) : el('div', { class: 'notice ' + tone }, kids);
}

/** Interruttore (checkbox con aspetto a levetta). */
export function toggle({ label, sub, checked, onChange }) {
  const input = el('input', { type: 'checkbox', class: 'switch-input', checked: !!checked, on: { change: () => onChange(input.checked) } });
  return el('label', { class: 'switch-row' },
    el('div', { class: 'row-main' }, el('div', { class: 'row-title', text: label }), sub ? el('div', { class: 'row-sub', text: sub }) : null),
    input, el('span', { class: 'switch', 'aria-hidden': 'true' }));
}
