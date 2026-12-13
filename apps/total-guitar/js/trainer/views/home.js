/**
 * Home di Guitar Trainer: esercizi raggruppati (Fretboard, Scale, Orecchio, Teoria), ognuno col suo record.
 */
import { el, icon } from '../ui.js';
import { GROUPS, EXERCISES } from '../config.js';
import { recordSummary } from './records.js';
import * as store from '../store.js';

export function render(ctx) {
  const view = ctx.view;
  view.appendChild(el('p', { class: 'home-intro', text: 'Esercizi brevi, da 2 a 5 minuti. Ogni esercizio ricorda le ultime impostazioni.' }));
  for (const g of GROUPS) {
    const list = EXERCISES.filter(e => e.group === g.id || e.alsoIn === g.id);
    const sec = el('section', { class: 'group', 'aria-labelledby': 'g-' + g.id }, el('h2', { class: 'group-title', id: 'g-' + g.id, text: g.label }));
    const grid = el('div', { class: 'ex-grid' });
    for (const e of list) {
      if (e.alsoIn === g.id) {               // presente in due gruppi: nel secondo un richiamo compatto
        grid.appendChild(el('a', { class: 'tk-card ex-card is-ref', href: '#/es/' + e.id },
          el('span', { class: 'tk-icon-disc' }, icon(e.icon)),
          el('span', { class: 'ex-text' }, el('strong', { class: 'ex-title', text: e.title }), el('span', { class: 'ex-desc', text: 'Anche in Orecchio: per nome, sul manico, a orecchio.' })),
          icon('next', 'ico chevron')));
        continue;
      }
      const r = recordSummary(e.id);
      grid.appendChild(el('a', { class: 'tk-card ex-card', href: '#/es/' + e.id },
        el('span', { class: 'tk-icon-disc' }, icon(e.icon)),
        el('span', { class: 'ex-text' },
          el('strong', { class: 'ex-title', text: e.title }),
          el('span', { class: 'ex-desc', text: e.desc }),
          el('span', { class: 'ex-record' + (r.main ? '' : ' is-empty') },
            r.main ? el('span', { class: 'tk-badge' }, icon('trophy', 'ico ico-xs'), el('span', { text: r.main })) : null,
            el('span', { class: 'ex-record-sub', text: r.sub }))),
        icon('next', 'ico chevron')));
    }
    sec.appendChild(grid);
    view.appendChild(sec);
  }
  if (store.isLocalOnly()) view.appendChild(el('p', { class: 'sync-line', text: 'Prova in locale: i dati restano in questo browser.' }));
}
