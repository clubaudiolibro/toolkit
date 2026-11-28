/**
 * Ripasso — al massimo REVIEW_SESSION schede per sessione; le altre restano in attesa
 * e si possono chiedere con «Altre schede». Giusta: scatola successiva; sbagliata: prima scatola.
 */
import { el, icon, notes } from '../ui.js';
import { content } from '../content.js';
import * as store from '../store.js';
import { answerCard, localDay } from '../progress.js';
import { REVIEW_INTERVALS, REVIEW_SESSION } from '../config.js';
import { renderQuestion } from '../questions.js';
import { due } from './common.js';

let session = null;           // { ids, index, right }
export const liveRefresh = false;

function findQuestion(cardId) {
  const [lessonId, qId] = cardId.split(':');
  const lesson = content.lessons[lessonId];
  const q = lesson && (lesson.questions || []).find(x => x.id === qId);
  return q ? { lesson, q } : null;
}

function newSession() {
  const ids = due().map(c => c.id).filter(id => findQuestion(id)).slice(0, REVIEW_SESSION);
  session = { ids, index: 0, right: 0 };
}

export function render(ctx) {
  ctx.setTitle('Ripasso');
  ctx.setBack('#/oggi');
  ctx.keepAwake();
  if (!session) newSession();
  const card = el('section', { class: 'tk-card block questions' });
  ctx.view.appendChild(card);
  let current = null;
  ctx.onLeave(() => { if (current) current.destroy(); if (session && session.index >= session.ids.length) session = null; });

  function show() {
    card.textContent = '';
    if (session.index >= session.ids.length) { end(); return; }
    const id = session.ids[session.index];
    const found = findQuestion(id);
    card.appendChild(el('div', { class: 'block-head' },
      el('span', { class: 'review-from', text: notes(found.lesson.title) }),
      el('span', { class: 'tk-badge tk-badge--neutral', text: `${session.index + 1} di ${session.ids.length}` })));
    current = renderQuestion(found.q, {
      review: true,
      nextLabel: session.index === session.ids.length - 1 ? 'Concludi' : 'Avanti',
      onDone(correct) {
        const c = store.getState().cards[id];
        if (c) store.saveCard({ id, ...answerCard(c, correct, localDay(), REVIEW_INTERVALS) });
        if (correct) session.right++;
        session.index++;
        current.destroy();
        show();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      },
    });
    card.appendChild(current.el);
  }

  function end() {
    const left = due().filter(c => findQuestion(c.id)).length;
    const done = session.ids.length;
    card.appendChild(el('div', { class: 'done' },
      el('span', { class: 'done-icon' }, icon('check')),
      el('h2', { text: done ? 'Ripasso fatto' : 'Niente da ripassare' }),
      el('p', { class: 'muted', text: done
        ? `${session.right} giuste su ${done}. ` + (left ? `Ne restano ${left} in attesa: puoi farle adesso o un altro giorno.` : 'Per oggi non ci sono altre schede.')
        : 'Nessuna scheda in scadenza oggi.' }),
      el('div', { class: 'done-actions' },
        el('a', { class: 'tk-btn' + (left ? '' : ' tk-btn--primary'), href: '#/oggi', text: 'Torna a Oggi' }),
        left ? el('button', {
          class: 'tk-btn tk-btn--primary', type: 'button', text: `Altre ${Math.min(left, REVIEW_SESSION)} schede`,
          on: { click: () => { newSession(); show(); } },
        }) : null)));
  }

  show();
}
