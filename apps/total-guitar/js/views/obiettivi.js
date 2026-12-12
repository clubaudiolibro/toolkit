/**
 * obiettivi.js — scheda Obiettivi: macrobiettivi con i loro sottobiettivi, e i traguardi raggiunti.
 */
import { obiettivi, sottobiettiviOf, members, loadLibrary, createCagedProposal, save, reorder, data, progressNow, subgoalProgress } from '../data.js';
import { el, icon, ready, attempt, pageHead, pesoDots, confirmBox } from '../tg-ui.js';

const fmtDate = (iso) => new Date(iso).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' });

export async function render(ctx) {
  const view = ctx.view;
  ctx.setTitle('Obiettivi');
  if (!(await ready(ctx))) return;
  await loadLibrary();

  const list = obiettivi();
  view.appendChild(pageHead(null,
    'Il macrobiettivo è dove vuoi arrivare; i sottobiettivi sono i pezzi da allenare, ognuno con il suo peso nella routine.',
    el('a', { class: 'tk-btn tk-btn--primary', href: '#/obiettivi/nuovo' }, icon('plus'), el('span', { text: 'Nuovo obiettivo' }))));

  if (!list.length) {
    const btn = el('button', { type: 'button', class: 'tk-btn tk-btn--primary', text: 'Crea l\'obiettivo CAGED proposto' });
    btn.addEventListener('click', async () => {
      btn.disabled = true; btn.textContent = 'Creazione in corso…';
      if (await attempt(() => createCagedProposal(), 'Obiettivo creato')) ctx.rerender();
      else { btn.disabled = false; btn.textContent = 'Crea l\'obiettivo CAGED proposto'; }
    });
    view.appendChild(el('div', { class: 'tk-card block' },
      el('h2', { text: 'Parti da una proposta' }),
      el('p', { text: '«Improvvisare col sistema CAGED»: 6 sottobiettivi (le 5 forme, gradi dentro le forme, note sul manico, collegare le forme, lick per forma, improvvisazione) e 13 esercizi nel catalogo, già legati agli esercizi interattivi. Puoi cambiare tutto dopo.' }),
      el('div', { class: 'tg-actions tg-actions--start' }, btn)));
  }

  const index = progressNow();
  const reached = [];
  for (const ob of list) {
    const subs = sottobiettiviOf(ob.id);
    reached.push(...subs.filter((s) => s.stato === 'raggiunto').map((s) => ({ s, ob })));
    const active = subs.filter((s) => s.stato !== 'raggiunto');
    const card = el('section', { class: 'tk-card block tg-goal' + (ob.attivo ? '' : ' is-off') });
    card.appendChild(el('div', { class: 'block-head' },
      el('div', {}, el('h2', { text: ob.nome }), ob.descrizione ? el('p', { class: 'tg-sub', text: ob.descrizione }) : null,
        ob.attivo ? null : el('span', { class: 'tk-badge tk-badge--neutral', text: 'In pausa: non entra nella routine' })),
      el('a', { class: 'tk-btn tk-btn--sm', href: '#/obiettivi/' + ob.id, text: 'Modifica' })));
    const box = el('div', { class: 'tg-list' });
    active.forEach((s, i) => box.appendChild(subRow(ctx, s, i, active, subgoalProgress(s, index))));
    if (!active.length) box.appendChild(el('p', { class: 'tg-sub', text: subs.length ? 'Tutti i sottobiettivi sono raggiunti.' : 'Nessun sottobiettivo: aggiungine uno.' }));
    card.appendChild(box);
    card.appendChild(el('div', { class: 'tg-actions tg-actions--start' },
      el('a', { class: 'tk-btn tk-btn--tint tk-btn--sm', href: '#/sotto/nuovo/' + ob.id }, icon('plus'), el('span', { text: 'Sottobiettivo' }))));
    view.appendChild(card);
  }

  if (reached.length) {
    const box = el('div', { class: 'tg-list' });
    reached.sort((a, b) => String(b.s.raggiunto_il).localeCompare(String(a.s.raggiunto_il)));
    for (const { s, ob } of reached) {
      box.appendChild(el('div', { class: 'tk-card tg-row' },
        el('span', { class: 'tk-icon-disc' }, icon('trophy')),
        el('span', { class: 'tg-row-text' }, el('strong', { text: s.nome }),
          el('span', { class: 'tg-row-sub', text: `${ob.nome} · raggiunto il ${s.raggiunto_il ? fmtDate(s.raggiunto_il) : '–'}` })),
        el('span', { class: 'tg-row-actions' },
          el('button', { type: 'button', class: 'tk-btn tk-btn--sm', text: 'Riapri', on: { click: async () => {
            if (!(await confirmBox({ title: 'Riaprire il sottobiettivo?', text: `«${s.nome}» torna nella routine.`, ok: 'Riapri' }))) return;
            if (await attempt(() => save('sottobiettivi', { ...s, stato: 'attivo', raggiunto_il: null }), 'Sottobiettivo riaperto')) ctx.rerender();
          } } }))));
    }
    view.appendChild(el('section', { class: 'group' }, el('h2', { class: 'group-title' }, icon('trophy', 'ico'), el('span', { text: ' Traguardi' })), box));
  }
  if (data.dbMissing === false && list.length) view.appendChild(el('p', { class: 'sync-line', text: 'Il peso (pallini) decide quanto spesso un sottobiettivo entra nella routine.' }));
}

function subRow(ctx, s, i, all, prog) {
  const m = members(s);
  const counts = [
    m.esercizi.length ? `${m.esercizi.length} ${m.esercizi.length === 1 ? 'esercizio' : 'esercizi'}` : null,
    m.tabs.length ? `${m.tabs.length} ${m.tabs.length === 1 ? 'tablatura' : 'tablature'}` : null,
  ].filter(Boolean).join(' · ') || 'Ancora vuoto';
  const move = async (d) => {
    const arr = all.slice();
    const [x] = arr.splice(i, 1);
    arr.splice(i + d, 0, x);
    if (await attempt(() => reorder('sottobiettivi', arr))) ctx.rerender();
  };
  return el('div', { class: 'tk-card tg-row tg-row--sub' },
    el('span', { class: 'tg-order' },
      el('button', { type: 'button', class: 'tk-btn tk-btn--icon tk-btn--sm', 'aria-label': 'Sposta su', disabled: i === 0 ? true : null, on: { click: () => move(-1) } }, icon('next', 'ico tg-up')),
      el('button', { type: 'button', class: 'tk-btn tk-btn--icon tk-btn--sm', 'aria-label': 'Sposta giù', disabled: i === all.length - 1 ? true : null, on: { click: () => move(1) } }, icon('next', 'ico tg-down'))),
    el('a', { class: 'tg-row-text tg-row-link', href: '#/sotto/' + s.id },
      el('strong', { text: s.nome }),
      el('span', { class: 'tg-meta' }, pesoDots(s.peso), el('span', { class: 'tg-meta-text', text: counts }),
        prog != null && prog * 100 >= s.soglia ? el('span', { class: 'tk-badge tk-badge--fill', text: 'Soglia superata' }) : null),
      prog != null ? progressBar(prog, s.soglia) : null),
    icon('next', 'ico chevron'));
}

/** Barra del progresso con il segno della soglia. */
function progressBar(p, soglia) {
  const pct = Math.round(p * 100);
  return el('span', { class: 'tg-prog', title: `Progresso ${pct}% (soglia ${soglia}%)` },
    el('span', { class: 'tg-prog-track' }, el('span', { class: 'tg-prog-fill', style: `width:${pct}%` }), el('span', { class: 'tg-prog-mark', style: `left:${soglia}%` })),
    el('span', { class: 'tg-prog-num', text: pct + '%' }));
}
