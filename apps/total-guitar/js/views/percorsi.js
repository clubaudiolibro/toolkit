/**
 * percorsi.js — scheda Percorsi: i Path con il loro progresso, gli esercizi senza Path e i traguardi
 * (esercizi completati). Da qui si crea un Path, si importa da testo o si copia tutto come testo.
 */
import { paths, membersOf, loose, save, reorder, loadLibrary, progressNow, pathProgressOf, esercizi, tasksOf } from '../data.js';
import { el, icon, ready, attempt, pageHead, confirmBox } from '../tg-ui.js';
import { progressBar, svgIcon } from './sessione-ui.js';

const fmtDate = (iso) => new Date(iso).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' });

export async function render(ctx) {
  const view = ctx.view;
  ctx.setTitle('Percorsi');
  if (!(await ready(ctx))) return;
  await loadLibrary();
  const index = progressNow();
  const list = paths();

  view.appendChild(pageHead(null,
    'Un Path è dove vuoi arrivare; dentro ci sono gli esercizi, e un esercizio può avere dei task. Lo stesso esercizio può stare in più Path.',
    el('a', { class: 'tk-btn tk-btn--primary', href: '#/path/nuovo' }, icon('plus'), el('span', { text: 'Nuovo Path' })),
    el('a', { class: 'tk-btn', href: '#/percorsi/testo' }, svgIcon('task'), el('span', { text: 'Da testo' }))));

  if (!list.length && !esercizi().length) {
    view.appendChild(el('div', { class: 'tk-card block' },
      el('h2', { text: 'Crea i tuoi percorsi' }),
      el('p', { text: 'Il modo più veloce: «Da testo». Scrivi (o fatti scrivere da Claude) uno schema con # per i Path, ## per gli esercizi e - per i task, e l\'app crea tutto in una volta. Oppure parti da «Nuovo Path» e aggiungi gli esercizi uno alla volta.' }),
      el('div', { class: 'tg-actions tg-actions--start' },
        el('a', { class: 'tk-btn tk-btn--primary', href: '#/percorsi/testo', text: 'Crea da testo' }),
        el('a', { class: 'tk-btn', href: '#/path/nuovo', text: 'Nuovo Path' }))));
    return;
  }

  const box = el('div', { class: 'tg-list' });
  list.forEach((p, i) => {
    const members = membersOf(p.id);
    const active = members.filter((e) => e.stato !== 'completato');
    const prog = pathProgressOf(p.id, index);
    const move = async (d) => {
      const arr = list.slice();
      const [x] = arr.splice(i, 1);
      arr.splice(i + d, 0, x);
      if (await attempt(() => reorder('path', arr))) ctx.rerender();
    };
    box.appendChild(el('div', { class: 'tk-card tg-row tg-path-row' + (p.attivo ? '' : ' is-off') },
      el('span', { class: 'tg-order' },
        el('button', { type: 'button', class: 'tk-btn tk-btn--icon tk-btn--sm', 'aria-label': 'Sposta su', disabled: i === 0 ? true : null, on: { click: () => move(-1) } }, icon('next', 'ico tg-up')),
        el('button', { type: 'button', class: 'tk-btn tk-btn--icon tk-btn--sm', 'aria-label': 'Sposta giù', disabled: i === list.length - 1 ? true : null, on: { click: () => move(1) } }, icon('next', 'ico tg-down'))),
      el('a', { class: 'tg-row-text tg-row-link', href: '#/path/' + p.id },
        el('strong', { class: 'tg-path-name', text: p.nome }),
        p.descrizione ? el('span', { class: 'tg-row-sub tg-clamp', text: p.descrizione }) : null,
        el('span', { class: 'tg-meta' },
          el('span', { class: 'tg-meta-text', text: `${active.length} ${active.length === 1 ? 'esercizio' : 'esercizi'}` + (members.length > active.length ? ` · ${members.length - active.length} completati` : '') }),
          p.attivo ? null : el('span', { class: 'tk-badge tk-badge--neutral', text: 'In pausa' })),
        prog != null ? progressBar(prog) : null),
      icon('next', 'ico chevron')));
  });
  if (list.length) view.appendChild(box);

  const free = loose().filter((e) => e.stato !== 'completato');
  if (free.length) {
    const l = el('div', { class: 'tg-chiplinks' });
    for (const e of free) l.appendChild(el('a', { class: 'tk-btn tk-btn--sm', href: '#/ex/' + e.id, text: e.titolo }));
    view.appendChild(el('section', { class: 'tk-card block' },
      el('h2', { text: 'Esercizi senza Path' }),
      el('p', { class: 'tg-sub', text: 'Non entrano nella routine finché non li metti in un Path.' }), l));
  }

  const done = esercizi().filter((e) => e.stato === 'completato').sort((a, b) => String(b.completato_il).localeCompare(String(a.completato_il)));
  if (done.length) {
    const l = el('div', { class: 'tg-list' });
    for (const e of done) {
      const t = tasksOf(e.id);
      l.appendChild(el('div', { class: 'tk-card tg-row tg-row--sub' },
        el('span', { class: 'tk-icon-disc' }, icon('trophy')),
        el('a', { class: 'tg-row-text tg-row-link', href: '#/ex/' + e.id }, el('strong', { text: e.titolo }),
          el('span', { class: 'tg-row-sub', text: 'Completato il ' + (e.completato_il ? fmtDate(e.completato_il) : '–') + (t.length ? ` · ${t.filter((x) => x.fatto).length}/${t.length} task` : '') })),
        el('button', { type: 'button', class: 'tk-btn tk-btn--sm', text: 'Riapri', on: { click: async () => {
          if (!(await confirmBox({ title: 'Riaprire l\'esercizio?', text: `«${e.titolo}» torna nella routine.`, ok: 'Riapri' }))) return;
          if (await attempt(() => save('esercizi', { ...e, stato: 'attivo', completato_il: null }), 'Esercizio riaperto')) ctx.rerender();
        } } })));
    }
    view.appendChild(el('section', { class: 'group' }, el('h2', { class: 'group-title' }, icon('trophy', 'ico'), el('span', { text: ' Traguardi' })), l));
  }
}
