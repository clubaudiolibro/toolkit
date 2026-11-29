/**
 * Progresso — solo la percentuale di lezioni completate per percorso (sulle lezioni pubblicate).
 */
import { el } from '../ui.js';
import { content } from '../content.js';
import { percent } from './common.js';
import { syncLine } from './today.js';

export function render(ctx) {
  ctx.setTitle('Progresso');
  const card = el('section', { class: 'tk-card block' });
  for (const p of content.manifest.paths) {
    const pc = percent(p.id);
    const empty = pc.total === 0;
    const value = Math.floor(pc.percent);
    card.appendChild(el('div', { class: 'prog' },
      el('div', { class: 'prog-head' },
        el('span', { class: 'prog-title', text: p.title }),
        el('span', { class: 'prog-value' + (empty ? ' is-soon' : ''), text: empty ? 'In arrivo' : value + '%' })),
      empty ? null : el('div', {
        class: 'prog-bar', role: 'progressbar', 'aria-label': p.title, 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(value),
      }, el('span', { style: `width:${value}%` }))));
  }
  ctx.view.appendChild(card);
  ctx.view.appendChild(syncLine());
}
