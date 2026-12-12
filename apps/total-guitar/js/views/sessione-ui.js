/**
 * sessione-ui.js — piccoli pezzi condivisi da Percorsi, Oggi e Sessione.
 */
import { el, icon } from '../../../guitar-trainer/js/ui.js';
import { esercizio } from '../data.js';
import { DRILLS } from '../presets.js';
import { kindOf } from '../engine.js';

const SVG = {
  lib: '<path d="M4 4h4v16H4zM10 6h4v14h-4z"/><path d="m16 6.5 3.8-1 3 13.5-3.8 1z"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  task: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
  path: '<circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M8.5 18H14a4 4 0 0 0 0-8h-4a4 4 0 0 1 0-8h5.5"/>',
};
/** Icone proprie di Total Guitar (stesso stile di quelle di Guitar Trainer). */
export function svgIcon(name, cls = 'ico') {
  const s = icon('home', cls);
  s.innerHTML = SVG[name] || '';
  return s;
}

/** Icona di un esercizio: quella del suo primo drill, della libreria o del metronomo. */
export function kindIcon(esOrCand) {
  const e = esercizio(esOrCand.id) || esOrCand;
  const kind = esOrCand.kind || kindOf(e);
  if (kind === 'tablatura') return svgIcon('lib');
  if (kind === 'interattivo') {
    const d = (e.collegamenti || []).find((l) => l && l.tipo === 'drill');
    return icon((DRILLS.find((x) => x.id === (d && d.drill)) || {}).icon || 'target');
  }
  return icon('metronome');
}

export const pctText = (p) => (p == null ? '–' : Math.round(p * 100) + '%');

/** Barra del progresso (eventuale segno a destra con la percentuale). */
export function progressBar(p, { small = false } = {}) {
  const pct = Math.round((p || 0) * 100);
  return el('span', { class: 'tg-prog' + (small ? ' tg-prog--sm' : ''), title: `Progresso ${pct}%` },
    el('span', { class: 'tg-prog-track' }, el('span', { class: 'tg-prog-fill', style: `width:${pct}%` })),
    el('span', { class: 'tg-prog-num', text: pct + '%' }));
}

/** Nome leggibile di un indirizzo (per i pulsanti dei link senza etichetta). */
export function hostOf(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch (e) { return url; }
}

/** mm:ss (con il segno + quando si va oltre il tempo previsto). */
export function clock(sec) {
  const over = sec < 0;
  const s = Math.floor(Math.abs(sec));
  return (over ? '+' : '') + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}
