/**
 * catalogo.js — «I miei esercizi» (#/catalogo, nella scheda Esercizi): tutti gli esercizi, con i loro Path,
 * il progresso e il pulsante «Prova» per quelli collegati a un esercizio del tool.
 * «Seleziona» permette di sceglierne più d'uno ed eliminarli insieme.
 */
import * as gtStore from '../trainer/store.js';
import { esercizi, pathsOf, tasksOf, loadLibrary, progressNow, trash } from '../data.js';
import { el, icon, toast, ready, pageHead, exerciseSwitch, confirmBox, errText } from '../tg-ui.js';
import { kindIcon, progressBar, svgIcon } from './sessione-ui.js';

let selecting = false;
const picked = new Set();

export async function render(ctx) {
  const view = ctx.view;
  ctx.setTitle('I miei esercizi');
  view.appendChild(exerciseSwitch('catalogo'));
  if (!(await ready(ctx))) return;
  await loadLibrary();
  const index = progressNow();
  const all = esercizi();
  for (const id of [...picked]) if (!all.some((e) => e.id === id)) picked.delete(id);
  if (!all.length) selecting = false;
  // uscendo dalla schermata la selezione si chiude (ma non quando la schermata si ridisegna)
  ctx.onLeave(() => { if (location.hash !== '#/catalogo') { selecting = false; picked.clear(); } });

  const selBtn = el('button', { type: 'button', class: 'tk-btn' + (selecting ? ' tk-btn--tint' : ''), text: selecting ? 'Fine selezione' : 'Seleziona',
    on: { click: () => { selecting = !selecting; picked.clear(); ctx.rerender(); } } });
  view.appendChild(pageHead(null, 'Tutti gli esercizi dei tuoi percorsi. Per organizzarli in Path e task vai nella scheda Percorsi.',
    all.length ? selBtn : null,
    el('a', { class: 'tk-btn tk-btn--primary', href: '#/ex/nuovo' }, icon('plus'), el('span', { text: 'Nuovo esercizio' }))));
  if (!all.length) {
    view.appendChild(el('div', { class: 'tk-card block empty' }, el('strong', { text: 'Nessun esercizio' }),
      el('p', { text: 'Crea i percorsi dalla scheda Percorsi (anche da testo), oppure apri un esercizio interattivo e tocca il segnalibro in alto per salvarlo con le sue impostazioni.' }),
      el('a', { class: 'tk-btn tk-btn--primary', href: '#/percorsi', text: 'Vai ai percorsi' })));
    return;
  }

  /* ---------- barra della selezione ---------- */
  const count = el('strong');
  const delBtn = el('button', { type: 'button', class: 'tk-btn tk-btn--danger' }, icon('close'), el('span', { text: 'Elimina' }));
  const allBtn = el('button', { type: 'button', class: 'tk-btn tk-btn--sm' });
  const paintBar = () => {
    count.textContent = picked.size ? `${picked.size} ${picked.size === 1 ? 'selezionato' : 'selezionati'}` : 'Tocca gli esercizi da eliminare';
    delBtn.disabled = !picked.size;
    allBtn.textContent = picked.size === all.length ? 'Nessuno' : 'Tutti';
  };
  allBtn.addEventListener('click', () => {
    if (picked.size === all.length) picked.clear(); else all.forEach((e) => picked.add(e.id));
    view.querySelectorAll('.tg-pick').forEach((cb) => { cb.checked = picked.has(cb.value); });
    paintBar();
  });
  delBtn.addEventListener('click', async () => {
    const list = all.filter((e) => picked.has(e.id));
    if (!list.length) return;
    const ok = await confirmBox({
      title: list.length === 1 ? 'Eliminare l\'esercizio?' : `Eliminare ${list.length} esercizi?`,
      text: (list.length <= 5 ? list.map((e) => '«' + e.titolo + '»').join(', ') + '. ' : '') + 'Escono da tutti i Path. Lo storico già registrato resta.',
      ok: 'Elimina', danger: true,
    });
    if (!ok) return;
    delBtn.disabled = true;
    let done = 0;
    try {
      for (const e of list) { await trash('esercizi', e); done++; }
      toast(done === 1 ? 'Esercizio eliminato' : `${done} esercizi eliminati`);
    } catch (err) {
      toast((done ? `Eliminati ${done} su ${list.length}. ` : '') + errText(err), 5000);
    }
    picked.clear();
    selecting = false;
    ctx.rerender();
  });
  if (selecting) {
    view.appendChild(el('div', { class: 'tk-card tg-selbar', role: 'region', 'aria-label': 'Selezione' }, count, allBtn, delBtn));
    paintBar();
  }

  /* ---------- elenco ---------- */
  for (const [label, list] of [['Attivi', all.filter((e) => e.stato !== 'completato')], ['Completati', all.filter((e) => e.stato === 'completato')]]) {
    if (!list.length) continue;
    const box = el('div', { class: 'tg-list' });
    for (const e of list) {
      const ps = pathsOf(e.id);
      const t = tasksOf(e.id);
      const drill = (e.collegamenti || []).find((l) => l && l.tipo === 'drill');
      const text = el('span', { class: 'tg-row-text' },
        el('strong', { text: e.titolo }),
        el('span', { class: 'tg-meta' },
          ...ps.map((p) => el('span', { class: 'tk-badge', text: p.nome })),
          ps.length ? null : el('span', { class: 'tk-badge tk-badge--neutral', text: 'Senza Path' }),
          t.length ? el('span', { class: 'tg-meta-text' }, svgIcon('task', 'ico ico-xs'), el('span', { text: ` ${t.filter((x) => x.fatto).length}/${t.length}` })) : null),
        progressBar(index.of(e.id).progress, { small: true }));
      if (selecting) {
        const cb = el('input', { type: 'checkbox', class: 'tg-pick', value: e.id, checked: picked.has(e.id) ? true : null, 'aria-label': 'Seleziona ' + e.titolo });
        cb.addEventListener('change', () => { if (cb.checked) picked.add(e.id); else picked.delete(e.id); paintBar(); });
        box.appendChild(el('label', { class: 'tk-card tg-row tg-row--pick' + (picked.has(e.id) ? ' is-picked' : '') }, cb, text));
        cb.addEventListener('change', () => cb.closest('.tg-row').classList.toggle('is-picked', cb.checked));
        continue;
      }
      const actions = el('span', { class: 'tg-row-actions' });
      if (drill) {
        actions.appendChild(el('button', { type: 'button', class: 'tk-btn tk-btn--sm tk-btn--tint', title: 'Apri l\'esercizio del tool con queste impostazioni', on: { click: () => {
          gtStore.setLast(drill.drill, { ...(gtStore.getStato('ultimo:' + drill.drill) || {}), ...(drill.preset || {}) });
          ctx.go('#/es/' + drill.drill);
        } } }, icon('play'), el('span', { text: 'Prova' })));
      }
      actions.appendChild(el('a', { class: 'tk-btn tk-btn--sm', href: '#/ex/' + e.id, text: 'Modifica' }));
      box.appendChild(el('div', { class: 'tk-card tg-row' }, el('span', { class: 'tk-icon-disc' }, kindIcon(e)), text, actions));
    }
    view.appendChild(el('section', { class: 'group' }, el('h2', { class: 'group-title', text: label }), box));
  }
}
