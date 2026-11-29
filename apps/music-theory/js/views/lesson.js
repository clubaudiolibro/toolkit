/**
 * Lezione — testo breve, manico interattivo, ascolto e 2-3 domande finali.
 * Completare = leggere e rispondere una volta a tutte le domande (anche sbagliando).
 * Al completamento le domande diventano schede di ripasso.
 */
import { el, icon, inline, rich, notes, seg } from '../ui.js';
import { content, pathById, lessonNumber } from '../content.js';
import * as store from '../store.js';
import { newCards, localDay } from '../progress.js';
import { createFretboard } from '../fretboard.js';
import { resolveMarks } from '../blocks.js';
import { renderQuestion, playButton } from '../questions.js';
import { statuses, lockText } from './common.js';

let session = null;               // { id, index, results } — resta se la schermata viene ridisegnata
export const liveRefresh = false;

export function render(ctx) {
  const id = ctx.params[0];
  const lesson = content.lessons[id];
  if (!lesson) { ctx.go('#/percorsi'); return; }
  const pathId = content.pathOf[id];
  const path = pathById(pathId);
  const st = statuses()[id];
  ctx.setBack('#/percorsi/' + pathId);
  ctx.setTitle(`${path.title} · ${lessonNumber(id)}`);

  if (st.status === 'locked' || st.status === 'quota') {
    ctx.view.appendChild(el('section', { class: 'tk-card block' },
      el('h2', { text: notes(lesson.title) }),
      el('p', { class: 'muted', text: lockText(st) }),
      el('a', { class: 'tk-btn btn-block', href: '#/percorsi/' + pathId, text: 'Torna al percorso' })));
    return;
  }

  ctx.keepAwake();
  if (!session || session.id !== id) session = { id, index: 0, results: [], wasDone: st.status === 'done' };
  const destroyers = [];
  ctx.onLeave(() => destroyers.forEach(f => f()));

  const article = el('article', { class: 'tk-card block lesson' });
  article.appendChild(el('h2', { class: 'lesson-title', text: notes(lesson.title) }));
  if (lesson.minutes) article.appendChild(el('p', { class: 'lesson-meta', text: `Circa ${lesson.minutes} minuti` }));
  for (const b of lesson.blocks || []) {
    const node = renderBlock(b, destroyers);
    if (node) article.appendChild(node);
  }
  ctx.view.appendChild(article);

  // domande
  const qs = lesson.questions || [];
  const qCard = el('section', { class: 'tk-card block questions', id: 'domande' });
  ctx.view.appendChild(qCard);

  function showQuestion() {
    qCard.textContent = '';
    if (session.index >= qs.length) { showEnd(); return; }
    qCard.appendChild(el('div', { class: 'block-head' },
      el('h2', { text: 'Domande' }),
      el('span', { class: 'tk-badge tk-badge--neutral', text: `${session.index + 1} di ${qs.length}` })));
    const q = renderQuestion(qs[session.index], {
      nextLabel: session.index === qs.length - 1 ? 'Concludi' : 'Avanti',
      onDone(correct) {
        session.results[session.index] = correct;
        session.index++;
        q.destroy();
        if (session.index >= qs.length) complete();
        showQuestion();
        qCard.scrollIntoView({ block: 'start', behavior: 'smooth' });
      },
    });
    destroyers.push(() => q.destroy());
    qCard.appendChild(q.el);
  }

  function complete() {
    if (store.getState().lessons[id]) return;
    store.completeLesson(id, newCards(lesson, localDay()));
  }

  function showEnd() {
    const right = session.results.filter(Boolean).length;
    qCard.appendChild(el('div', { class: 'done' },
      el('span', { class: 'done-icon' }, icon('check')),
      el('h2', { text: session.wasDone ? 'Ripasso libero fatto' : 'Lezione completata' }),
      el('p', { class: 'muted', text: `${right} risposte giuste su ${qs.length}. ` + (session.wasDone
        ? 'Le schede di ripasso non cambiano.'
        : 'Le domande sono diventate schede di ripasso: le ritrovi in Oggi a partire da domani.') }),
      el('div', { class: 'done-actions' },
        el('a', { class: 'tk-btn tk-btn--primary', href: '#/oggi', text: 'Torna a Oggi' }),
        el('button', { class: 'tk-btn', type: 'button', text: 'Rifai le domande', on: { click: () => { session = { id, index: 0, results: [], wasDone: true }; showQuestion(); } } }))));
  }

  if (!qs.length) { complete(); qCard.hidden = true; } else showQuestion();
}

export function renderBlock(b, destroyers = []) {
  switch (b.type) {
    case 'text':
      return el('div', { class: 'prose' }, rich(b.text));
    case 'tip':
      return el('div', { class: 'tip' }, rich(b.text));
    case 'fretboard': {
      const { marks, context } = resolveMarks(b);
      const box = el('figure', { class: 'fig' });
      const fb = createFretboard({ frets: b.frets || [0, 12], marks, context, labels: b.labels || 'note' });
      destroyers.push(() => fb.destroy());
      box.appendChild(fb.el);
      const tools = el('div', { class: 'fig-tools' });
      if (b.toggle) {
        tools.appendChild(seg('Etichette', [['note', 'Note'], ['interval', 'Intervalli'], ['degree', 'Gradi']], b.labels || 'note', v => fb.update({ labels: v })));
      }
      if (b.play) tools.appendChild(playButton(b.play, b.playLabel || 'Ascolta'));
      if (tools.children.length) box.appendChild(tools);
      if (b.caption) box.appendChild(el('figcaption', {}, inline(b.caption)));
      return box;
    }
    case 'listen': {
      const box = el('div', { class: 'listen' });
      for (const it of b.items || [b]) {
        box.appendChild(playButton(it.play, notes(it.label || 'Ascolta')));
      }
      if (b.caption) box.appendChild(el('p', { class: 'listen-caption' }, inline(b.caption)));
      return box;
    }
    case 'songs': {
      const box = el('div', { class: 'songs' }, el('h3', {}, icon('music'), el('span', { text: b.title || 'Da ascoltare' })));
      const ul = el('ul', {});
      for (const s of b.items || []) {
        ul.appendChild(el('li', {},
          el('strong', { text: s.title }), ' — ', el('span', { text: s.artist }),
          s.listen ? el('div', { class: 'song-what' }, inline(s.listen)) : null));
      }
      box.appendChild(ul);
      return box;
    }
    default:
      return null;
  }
}
