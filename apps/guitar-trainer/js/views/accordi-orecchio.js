/**
 * F) Accordi a orecchio — l'app suona un accordo (insieme o arpeggiato), si risponde col tipo.
 * Livelli: 1) maggiore/minore; 2) + settima di dominante; 3) + maj7 e m7.
 */
import { el, icon, ctl, chips } from '../ui.js';
import { earChordQuestion, CHORD_LABEL } from '../engine/quiz.js';
import { playNotes, unlock } from '../audio.js';
import { runQuiz, setupScreen, choiceButtons } from './common.js';
import * as store from '../store.js';

const EX = 'accordi-orecchio';
export const LEVEL_LABEL = { 1: '1 · Maggiore / minore', 2: '2 · + settima di dominante', 3: '3 · + maj7 e m7' };

export function render(ctx) {
  ctx.setTitle('Accordi a orecchio');
  ctx.setBack('#/');
  const s = store.getLast(EX, { level: 1, play: 'block', count: 15 });
  const save = () => store.setLast(EX, s);
  setupScreen(ctx, {
    title: 'Accordi a orecchio',
    intro: 'Ascolta l\'accordo e scegli il tipo. Puoi riascoltarlo quante volte vuoi.',
    controls: [
      ctl('Livello', chips('Livello', Object.entries(LEVEL_LABEL).map(([k, v]) => [Number(k), v]), s.level, v => { s.level = v; save(); })),
      ctl('Come lo suono', chips('Ascolto', [['block', 'Insieme'], ['arp', 'Arpeggiato']], s.play, v => { s.play = v; save(); })),
      ctl('Domande', chips('Domande', [[10, '10'], [15, '15'], [20, '20']], s.count, v => { s.count = v; save(); })),
    ],
    start: () => start(ctx, s),
  });
}

function start(ctx, s) {
  runQuiz(ctx, {
    ex: EX, total: s.count, config: String(s.level), impostazioni: s,
    restart: () => start(ctx, s),
    next: () => earChordQuestion(s.level),
    render(q, api) {
      const play = () => { unlock(); playNotes(q.notes, s.play); };
      api.body.appendChild(el('p', { class: 'q-prompt', text: 'Che accordo è?' }));
      api.body.appendChild(el('div', { class: 'q-play' }, el('button', { type: 'button', class: 'tk-btn tk-btn--tint play-btn--big', on: { click: play } }, icon('repeat'), el('span', { text: 'Riascolta' }))));
      let done = false;
      api.body.appendChild(choiceButtons(q.answer.options, (id, btn) => {
        if (done) return;
        done = true;
        btn.classList.add(id === q.type ? 'is-ok' : 'is-wrong');
        api.body.querySelector(`.choice-btn[data-id="${q.type}"]`).classList.add('is-ok');
        api.body.querySelectorAll('.choice-btn').forEach(b => { b.disabled = true; });
        api.answer(id);
      }));
      setTimeout(play, 250);
    },
    judge: (q, id) => ({ ok: id === q.type, hideAnswer: true, delay: 1300, text: id === q.type ? '' : `Era ${CHORD_LABEL[q.type].toLowerCase()}, hai scelto ${CHORD_LABEL[id].toLowerCase()}. Riascoltalo per sentire la differenza.` }),
    detail: (q, id) => ({ type: q.type, answer: id }),
  });
}
