/**
 * frequenze.js — frequenze settimanali delle fonti proteiche (minimo e massimo su 14 pranzi e cene)
 * e frutti al giorno. Valori predefiniti ispirati alle Linee guida per una sana alimentazione (CREA).
 */
import { el, icon, toast, confirmDialog } from '../ui.js';
import { PROTEIN_KEYS, DEFAULT_FREQ, DEFAULT_FRUIT, categoryLabel } from '../config.js';
import { freq, fruitRange, saveSettings } from '../store.js';

/** Contatore con − e + (0–max). */
function stepper(value, min, max, label, onChange) {
  let v = value;
  const out = el('output', { class: 'step-value', text: String(v), 'aria-live': 'polite' });
  const dec = el('button', { type: 'button', class: 'round-btn', 'aria-label': 'Meno (' + label + ')' }, '−');
  const inc = el('button', { type: 'button', class: 'round-btn', 'aria-label': 'Più (' + label + ')' }, icon('plus'));
  const sync = () => { out.textContent = String(v); dec.disabled = v <= min; inc.disabled = v >= max; };
  dec.addEventListener('click', () => { if (v > min) { v--; sync(); onChange(v); } });
  inc.addEventListener('click', () => { if (v < max) { v++; sync(); onChange(v); } });
  sync();
  return el('div', { class: 'stepper', role: 'group', 'aria-label': label }, dec, out, inc);
}

export function render(ctx) {
  ctx.setTitle('Frequenze');
  ctx.setBack('#/impostazioni');
  const f = freq();
  const fruit = fruitRange();
  let dirty = false;
  ctx.setLeaveGuard(() => dirty);

  const rows = el('div', { class: 'freq-edit' });
  const draw = () => {
    rows.textContent = '';
    rows.appendChild(el('div', { class: 'freq-edit-head', 'aria-hidden': 'true' }, el('span'), el('span', { text: 'Minimo' }), el('span', { text: 'Massimo' })));
    for (const k of PROTEIN_KEYS) {
      rows.appendChild(el('div', { class: 'freq-edit-row' },
        el('span', { class: 'freq-name', text: categoryLabel(k) }),
        stepper(f[k][0], 0, 14, categoryLabel(k) + ', minimo', v => { f[k][0] = v; if (f[k][1] < v) { f[k][1] = v; draw(); } dirty = true; }),
        stepper(f[k][1], 0, 14, categoryLabel(k) + ', massimo', v => { f[k][1] = v; if (f[k][0] > v) { f[k][0] = v; draw(); } dirty = true; })));
    }
    rows.appendChild(el('div', { class: 'freq-edit-row fruit' },
      el('span', { class: 'freq-name', text: 'Frutta al giorno' }),
      stepper(fruit[0], 0, 6, 'Frutta, minimo', v => { fruit[0] = v; if (fruit[1] < v) { fruit[1] = v; draw(); } dirty = true; }),
      stepper(fruit[1], 0, 6, 'Frutta, massimo', v => { fruit[1] = v; if (fruit[0] > v) { fruit[0] = v; draw(); } dirty = true; })));
  };
  draw();

  const minSum = () => PROTEIN_KEYS.reduce((s, k) => s + f[k][0], 0);
  const saveBtn = el('button', { type: 'button', class: 'tk-btn tk-btn--primary btn-big grow', on: { click: async () => {
    if (minSum() > 14) { toast('I minimi sommati superano i 14 pranzi e cene della settimana: abbassane qualcuno.', 'error'); return; }
    saveBtn.disabled = true;
    try {
      await saveSettings({ freq: f, fruit });
      dirty = false;
      toast('Frequenze salvate: il piano le usa da subito.', 'ok');
      ctx.go('#/impostazioni');
    } catch (e) { saveBtn.disabled = false; }
  } } }, icon('check'), 'Salva');

  const reset = el('button', { type: 'button', class: 'tk-btn btn-block', on: { click: async () => {
    const ok = await confirmDialog({ title: 'Valori predefiniti', text: 'Rimetto le frequenze iniziali (pesce, carne bianca e legumi 2–3 volte, uova e formaggi 1–2, carne rossa e salumi al massimo 1; frutta 2–3 al giorno).', ok: 'Ripristina' });
    if (!ok) return;
    try { await saveSettings({ freq: null, fruit: null }); dirty = false; toast('Frequenze predefinite ripristinate.', 'ok'); ctx.rerender(); } catch (e) { /* avviso già mostrato */ }
  } } }, icon('restore'), 'Valori predefiniti');

  ctx.view.append(
    el('p', { class: 'hint', text: 'Quante volte a settimana, su 14 pranzi e cene, vuoi mangiare ogni fonte proteica. Il piano propone prima quelle sotto il minimo e, se può, non supera il massimo. La verdura è proposta a ogni pasto.' }),
    el('section', { class: 'card pad' }, rows),
    el('p', { class: 'hint', text: 'Predefiniti: ' + PROTEIN_KEYS.map(k => categoryLabel(k).toLowerCase() + ' ' + DEFAULT_FREQ[k].join('–')).join(', ') + '; frutta ' + DEFAULT_FRUIT.join('–') + ' al giorno.' }),
    el('div', { class: 'stack' }, reset),
    el('div', { class: 'form-actions' }, saveBtn));
}
