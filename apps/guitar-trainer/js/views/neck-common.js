/**
 * neck-common.js — impostazioni e dati comuni a «Trova la nota» e «Che nota è».
 */
import { el, chips, ctl, stringName } from '../ui.js';
import { positionStats } from '../engine/weak.js';
import { fretAttempts } from '../engine/stats.js';
import { MAX_FRETS } from '../config.js';
import * as store from '../store.js';

export function neckDefaults() {
  return { strings: [1, 2, 3, 4, 5, 6], from: 0, to: store.settings().frets || 12, count: 20 };
}

/** Statistiche per posizione da tutte le sessioni di A e B (mappa dei punti deboli). */
export function weakStats() { return positionStats(fretAttempts(store.sessions())).byPos; }

/** Controlli: corde, intervallo di tasti, numero di domande. Modificano `s` e chiamano save(). */
export function neckControls(s, save) {
  const maxF = Math.max(store.settings().frets || 12, s.to);
  const frets = [];
  for (let f = 0; f <= MAX_FRETS; f++) frets.push([f, String(f)]);
  const sel = (value, onChange, min, max) => {
    const x = el('select', { class: 'tk-input select-sm' });
    for (let f = min; f <= max; f++) x.appendChild(el('option', { value: f, text: String(f), selected: f === value }));
    x.addEventListener('change', () => onChange(Number(x.value)));
    return x;
  };
  const fromSel = sel(s.from, v => { s.from = Math.min(v, s.to - 1); save(); }, 0, MAX_FRETS - 1);
  const toSel = sel(s.to, v => { s.to = Math.max(v, s.from + 1); save(); }, 1, Math.max(maxF, MAX_FRETS));
  return [
    ctl('Corde', chips('Corde', [6, 5, 4, 3, 2, 1].map(n => [n, `${n}ª ${stringName(n)}`]), s.strings, v => { s.strings = v.sort(); save(); }, true)),
    ctl('Tasti', el('div', { class: 'range-row' }, el('label', { text: 'dal' }), fromSel, el('label', { text: 'al' }), toSel),
      'Di solito 0–12; si può arrivare al 15.'),
    ctl('Domande', chips('Domande', [[10, '10'], [20, '20'], [30, '30']], s.count, v => { s.count = v; save(); })),
  ];
}
