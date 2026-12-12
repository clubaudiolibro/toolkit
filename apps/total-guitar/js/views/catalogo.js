/**
 * catalogo.js — «Il mio catalogo»: gli esercizi interattivi (un drill con impostazioni fisse) e liberi.
 * Le tablature non sono qui: entrano nei sottobiettivi tramite i tag della Libreria.
 */
import * as gtStore from '../../../guitar-trainer/js/store.js';
import { VARIANTI, MISURE } from '../config.js';
import { esercizi, sottobiettiviWith, loadLibrary, tagById, progressNow, candidatesNow } from '../data.js';
import { drillTitle, DRILLS } from '../presets.js';
import { el, icon, ready, pageHead, exerciseSwitch } from '../tg-ui.js';

export async function render(ctx) {
  const view = ctx.view;
  ctx.setTitle('Il mio catalogo');
  view.appendChild(exerciseSwitch('catalogo'));
  if (!(await ready(ctx))) return;
  await loadLibrary();

  const index = progressNow();
  const locked = new Set(candidatesNow(index).filter((c) => c.locked).map((c) => c.id));
  const list = esercizi().sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  view.appendChild(pageHead(null,
    'Esercizi pronti da usare nella routine: interattivi (un esercizio con impostazioni fisse) o liberi (istruzioni, timer e metronomo).',
    el('a', { class: 'tk-btn tk-btn--primary', href: '#/catalogo/nuovo' }, icon('plus'), el('span', { text: 'Nuovo esercizio' }))));

  if (!list.length) {
    view.appendChild(el('div', { class: 'tk-card block empty' },
      el('strong', { text: 'Il catalogo è vuoto' }),
      el('p', { text: 'Crea un esercizio, oppure apri un esercizio interattivo, impostalo come ti serve e tocca il segnalibro in alto per salvarlo qui. Dalla scheda Obiettivi puoi anche creare l\'obiettivo CAGED proposto, che riempie il catalogo.' })));
  }

  for (const [variante, label] of [['interattivo', 'Interattivi'], ['libero', 'Liberi']]) {
    const items = list.filter((e) => e.variante === variante);
    if (!items.length) continue;
    const sec = el('section', { class: 'group' }, el('h2', { class: 'group-title', text: label }));
    const box = el('div', { class: 'tg-list' });
    for (const e of items) box.appendChild(row(ctx, e, index.of('e:' + e.id), locked.has(e.id)));
    sec.appendChild(box);
    view.appendChild(sec);
  }
  view.appendChild(el('p', { class: 'sync-line', text: 'Le tablature della Libreria non vanno aggiunte qui: entrano nei sottobiettivi con i loro tag.' }));
}

function row(ctx, e, prog, isLocked) {
  const iconName = e.variante === 'interattivo' ? ((DRILLS.find((d) => d.id === e.drill) || {}).icon || 'target') : 'metronome';
  // per gli interattivi basta il nome del drill: le impostazioni sono nel titolo e nella scheda dell'esercizio
  const detail = e.variante === 'interattivo'
    ? drillTitle(e.drill)
    : ['Libero', e.misura !== 'auto' ? 'misura: ' + MISURE[e.misura].toLowerCase() : null].filter(Boolean).join(' · ');
  const subs = sottobiettiviWith(e.id);
  const tags = (e.tag_ids || []).map(tagById).filter(Boolean);
  const meta = el('span', { class: 'tg-meta' },
    isLocked ? el('span', { class: 'tk-badge tk-badge--neutral', title: 'Bloccato da un prerequisito' }, lockIcon(), el('span', { text: 'Bloccato' })) : null,
    el('span', { class: 'tk-badge', text: prog.done ? `Progresso ${Math.round(prog.progress * 100)}%` : 'Mai fatto' }),
    el('span', { class: 'tk-badge tk-badge--neutral', text: `${e.durata_min}–${e.durata_max} min` }),
    ...tags.map((t) => el('span', { class: 'tk-badge', text: t.name })),
    subs.length ? el('span', { class: 'tg-meta-text', text: 'In: ' + subs.map((s) => s.nome).join(', ') }) : el('span', { class: 'tg-meta-text', text: 'In nessun sottobiettivo' }));
  const actions = el('span', { class: 'tg-row-actions' });
  if (e.variante === 'interattivo' && e.drill) {
    actions.appendChild(el('button', {
      type: 'button', class: 'tk-btn tk-btn--sm tk-btn--tint', title: 'Apri l\'esercizio con queste impostazioni',
      on: { click: () => { gtStore.setLast(e.drill, { ...(gtStore.getStato('ultimo:' + e.drill) || {}), ...e.preset }); ctx.go('#/es/' + e.drill); } },
    }, icon('play'), el('span', { text: 'Prova' })));
  }
  actions.appendChild(el('a', { class: 'tk-btn tk-btn--sm', href: '#/catalogo/' + e.id, text: 'Modifica' }));
  return el('div', { class: 'tk-card tg-row' },
    el('span', { class: 'tk-icon-disc' }, icon(iconName)),
    el('span', { class: 'tg-row-text' }, el('strong', { text: e.titolo }), el('span', { class: 'tg-row-sub', text: detail }), meta),
    actions);
}


function lockIcon() {
  const s = icon('home', 'ico ico-xs');
  s.innerHTML = '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>';
  return s;
}
