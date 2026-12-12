/**
 * catalogo.js — «I miei esercizi» (#/catalogo, nella scheda Esercizi): tutti gli esercizi, con i loro Path,
 * il progresso e il pulsante «Prova» per quelli collegati a un esercizio del tool.
 */
import * as gtStore from '../../../guitar-trainer/js/store.js';
import { esercizi, pathsOf, tasksOf, loadLibrary, progressNow } from '../data.js';
import { el, icon, ready, pageHead, exerciseSwitch } from '../tg-ui.js';
import { kindIcon, progressBar, svgIcon } from './sessione-ui.js';

export async function render(ctx) {
  const view = ctx.view;
  ctx.setTitle('I miei esercizi');
  view.appendChild(exerciseSwitch('catalogo'));
  if (!(await ready(ctx))) return;
  await loadLibrary();
  const index = progressNow();
  const all = esercizi();
  view.appendChild(pageHead(null, 'Tutti gli esercizi dei tuoi percorsi. Per organizzarli in Path e task vai nella scheda Percorsi.',
    el('a', { class: 'tk-btn tk-btn--primary', href: '#/ex/nuovo' }, icon('plus'), el('span', { text: 'Nuovo esercizio' }))));
  if (!all.length) {
    view.appendChild(el('div', { class: 'tk-card block empty' }, el('strong', { text: 'Nessun esercizio' }),
      el('p', { text: 'Crea i percorsi dalla scheda Percorsi (anche da testo), oppure apri un esercizio interattivo e tocca il segnalibro in alto per salvarlo con le sue impostazioni.' }),
      el('a', { class: 'tk-btn tk-btn--primary', href: '#/percorsi', text: 'Vai ai percorsi' })));
    return;
  }
  for (const [label, list] of [['Attivi', all.filter((e) => e.stato !== 'completato')], ['Completati', all.filter((e) => e.stato === 'completato')]]) {
    if (!list.length) continue;
    const box = el('div', { class: 'tg-list' });
    for (const e of list) {
      const ps = pathsOf(e.id);
      const t = tasksOf(e.id);
      const drill = (e.collegamenti || []).find((l) => l && l.tipo === 'drill');
      const actions = el('span', { class: 'tg-row-actions' });
      if (drill) {
        actions.appendChild(el('button', { type: 'button', class: 'tk-btn tk-btn--sm tk-btn--tint', title: 'Apri l\'esercizio del tool con queste impostazioni', on: { click: () => {
          gtStore.setLast(drill.drill, { ...(gtStore.getStato('ultimo:' + drill.drill) || {}), ...(drill.preset || {}) });
          ctx.go('#/es/' + drill.drill);
        } } }, icon('play'), el('span', { text: 'Prova' })));
      }
      actions.appendChild(el('a', { class: 'tk-btn tk-btn--sm', href: '#/ex/' + e.id, text: 'Modifica' }));
      box.appendChild(el('div', { class: 'tk-card tg-row' },
        el('span', { class: 'tk-icon-disc' }, kindIcon(e)),
        el('span', { class: 'tg-row-text' },
          el('strong', { text: e.titolo }),
          el('span', { class: 'tg-meta' },
            ...ps.map((p) => el('span', { class: 'tk-badge', text: p.nome })),
            ps.length ? null : el('span', { class: 'tk-badge tk-badge--neutral', text: 'Senza Path' }),
            t.length ? el('span', { class: 'tg-meta-text' }, svgIcon('task', 'ico ico-xs'), el('span', { text: ` ${t.filter((x) => x.fatto).length}/${t.length}` })) : null),
          progressBar(index.of(e.id).progress, { small: true })),
        actions));
    }
    view.appendChild(el('section', { class: 'group' }, el('h2', { class: 'group-title', text: label }), box));
  }
}
