/**
 * sessione-ui.js — piccoli pezzi condivisi da Oggi e Sessione.
 */
import { icon } from '../../../guitar-trainer/js/ui.js';
import { esercizio } from '../data.js';
import { DRILLS } from '../presets.js';

const LIB_ICON = '<path d="M4 4h4v16H4zM10 6h4v14h-4z"/><path d="m16 6.5 3.8-1 3 13.5-3.8 1z"/>';

/** Icona di un elemento della routine: quella del drill, della libreria o del metronomo. */
export function kindIcon(c) {
  if (c.kind === 'tab') { const s = icon('home'); s.innerHTML = LIB_ICON; return s; }
  const e = esercizio(c.id);
  if (e && e.variante === 'interattivo') return icon((DRILLS.find((d) => d.id === e.drill) || {}).icon || 'target');
  return icon('metronome');
}

export const kindLabel = (c) => ({ interattivo: 'Interattivo', tablatura: 'Tablatura', libero: 'Libero' })[c.variante] || '';
export const pctText = (p) => (p == null ? '–' : Math.round(p * 100) + '%');

/** mm:ss (con il segno + quando si va oltre il tempo previsto). */
export function clock(sec) {
  const over = sec < 0;
  const s = Math.floor(Math.abs(sec));
  return (over ? '+' : '') + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}
