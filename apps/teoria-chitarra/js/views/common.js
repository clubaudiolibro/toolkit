/**
 * common.js — calcoli condivisi dalle schermate (stato delle lezioni, quota, ripassi).
 */
import { content, pathById } from '../content.js';
import * as store from '../store.js';
import { lessonStatuses, quota, dueCards, localDay, pathPercent } from '../progress.js';
import { UNLOCK, WEEKLY_QUOTA } from '../config.js';
import { el, icon, notes } from '../ui.js';

export const cfg = () => ({ unlock: UNLOCK, weekly: WEEKLY_QUOTA, lessons: content.lessons });
export const statuses = () => lessonStatuses(content.manifest, store.getState(), cfg(), new Date());
export const weekQuota = () => quota(store.getState(), new Date(), WEEKLY_QUOTA);
export const due = () => dueCards(store.getState(), localDay(), new Set(Object.keys(content.lessons)));
export const percent = id => pathPercent(content.manifest, store.getState(), id);

export function lessonTitle(id) {
  const l = content.lessons[id];
  return l ? notes(l.title) : id;
}

/** Spiegazione breve del perché una lezione o un percorso è bloccato. */
export function lockText(st) {
  if (!st) return '';
  if (st.status === 'quota') return 'Pronta: si apre lunedì con la nuova settimana.';
  const r = st.reason || {};
  if (r.type === 'path') {
    return 'Si sblocca con ' + r.missing.map(m => `il ${m.percent}% di ${(pathById(m.path) || {}).title || m.path}`).join(' e ') + '.';
  }
  if (r.type === 'order') return 'Prima: ' + lessonTitle(r.lesson) + '.';
  if (r.type === 'requires') return 'Prima completa: ' + r.lessons.map(lessonTitle).join(', ') + '.';
  return '';
}

/** Riga di una lezione (Oggi e Percorsi). */
export function lessonRow(id, st, opts = {}) {
  const l = content.lessons[id];
  const p = pathById(content.pathOf[id]);
  const num = p ? p.lessons.indexOf(id) + 1 : '';
  const open = st.status === 'done' || st.status === 'available';
  const tag = open ? 'a' : 'div';
  const stateIcon = st.status === 'done' ? el('span', { class: 'state state--done', title: 'Completata' }, icon('check'))
    : st.status === 'available' ? el('span', { class: 'state state--open', title: 'Disponibile' }, icon('play'))
      : st.status === 'quota' ? el('span', { class: 'state state--wait', title: 'Pronta da lunedì' }, icon('clock'))
        : el('span', { class: 'state state--lock', title: 'Bloccata' }, icon('lock'));
  const sub = st.status === 'done' ? 'Completata' : st.status === 'available' ? (l.minutes ? `Circa ${l.minutes} minuti` : 'Disponibile') : lockText(st);
  return el(tag, {
    class: 'lesson-row is-' + st.status, href: open ? '#/lezione/' + id : null,
    'aria-disabled': open ? null : 'true',
  },
  stateIcon,
  el('span', { class: 'lesson-row-text' },
    el('span', { class: 'lesson-row-meta', text: (opts.showPath && p ? p.title + ' · ' : '') + 'Lezione ' + num }),
    el('span', { class: 'lesson-row-title', text: notes(l.title) }),
    el('span', { class: 'lesson-row-sub', text: sub })),
  open ? icon('next', 'ico chevron') : null);
}
