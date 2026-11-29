/**
 * E) Intervalli — tre modalità: per nome, sul manico, a orecchio. Si può scegliere un sottoinsieme.
 */
import { el, icon, ctl, chips } from '../ui.js';
import { createFretboard } from '../fretboard.js';
import { intervalNameQuestion, intervalFretQuestion, intervalOptions } from '../engine/quiz.js';
import { TRAIN_INTERVALS, trainInterval, STRINGS, midiToName } from '../engine/theory.js';
import { playInterval, unlock } from '../audio.js';
import { runQuiz, setupScreen, choiceButtons, fmtNote } from './common.js';
import * as store from '../store.js';

const EX = 'intervalli';
export const MODES = { name: 'Per nome', fret: 'Sul manico', ear: 'A orecchio' };
const EAR = { up: 'Ascendente', down: 'Discendente', harmonic: 'Armonico (insieme)' };
const pitchName = midi => midiToName(midi).replace(/-?\d+$/, '');

export function render(ctx) {
  ctx.setTitle('Intervalli');
  ctx.setBack('#/');
  const s = store.getLast(EX, { mode: 'name', ids: ['3', '5', '8'], ear: 'up', count: 15 });
  const save = () => store.setLast(EX, s);
  const earRow = ctl('Come li suono', chips('Ascolto', Object.entries(EAR), s.ear, v => { s.ear = v; save(); }));
  setupScreen(ctx, {
    title: 'Intervalli',
    intro: 'Dalla 2ª minore all\'ottava. Conviene iniziare con pochi intervalli (per esempio 3M, 5G, 8) e aggiungerne man mano.',
    controls: [
      ctl('Modalità', chips('Modalità', Object.entries(MODES), s.mode, v => { s.mode = v; save(); earRow.hidden = v !== 'ear'; })),
      earRow,
      ctl('Intervalli', chips('Intervalli', TRAIN_INTERVALS.map(x => [x.id, x.short]), s.ids, v => { s.ids = v; save(); }, true),
        'm minore, M maggiore, G giusta; 4A/5d è il tritono. Tocca per aggiungere o togliere.'),
      ctl('Domande', chips('Domande', [[10, '10'], [15, '15'], [20, '20']], s.count, v => { s.count = v; save(); })),
    ],
    start: () => start(ctx, s),
  });
  earRow.hidden = s.mode !== 'ear';
}

function start(ctx, s) {
  const ids = TRAIN_INTERVALS.map(x => x.id).filter(id => s.ids.includes(id));
  const maxF = store.settings().frets || 12;
  const base = {
    ex: EX, total: s.count, config: s.mode, impostazioni: s,
    restart: () => start(ctx, s),
    detail: (q, given) => ({ iv: q.iv, mode: s.mode, answer: typeof given === 'string' ? given : undefined }),
  };
  if (s.mode === 'name') {
    runQuiz(ctx, { ...base, next: () => intervalNameQuestion(ids) });
  } else if (s.mode === 'fret') {
    runQuiz(ctx, {
      ...base,
      next: () => intervalFretQuestion(ids, maxF),
      render(q, api) {
        const iv = trainInterval(q.iv);
        const rootName = pitchName(STRINGS[q.root.s] + q.root.f);
        api.body.appendChild(el('p', { class: 'q-prompt' }, 'Tocca la ', el('strong', { text: `${iv.name} (${iv.short})` }), ' sopra ', el('strong', { text: fmtNote(rootName) }), '.'));
        const fb = createFretboard({ frets: [0, maxF], marks: [{ string: q.root.s, fret: q.root.f, note: rootName, role: 'root' }], onTap: (st, f) => answer({ s: st, f }) });
        api.body.appendChild(fb.el);
        api.body.appendChild(el('p', { class: 'ctl-hint', text: 'Cerca le forme sulla stessa corda e sulle corde vicine.' }));
        let done = false;
        function answer(g) {
          if (done) return;
          done = true;
          const ok = STRINGS[g.s] + g.f === q.midi;
          const marks = [{ string: q.root.s, fret: q.root.f, note: rootName, role: 'root' },
            ...q.targets.map(t => ({ string: t.s, fret: t.f, label: iv.short, role: 'answer' }))];
          fb.update({ marks });
          fb.flash(g.s, g.f, ok ? 'ok' : 'wrong');
          api.answer(g);
        }
      },
      judge(q, g) {
        const ok = !!g && STRINGS[g.s] + g.f === q.midi;
        return { ok, hideAnswer: true, text: ok ? '' : `Le posizioni giuste sono segnate sul manico (${trainInterval(q.iv).semis} semitoni sopra).` };
      },
      detail: q => ({ iv: q.iv, mode: 'fret' }),
    });
  } else {
    runQuiz(ctx, {
      ...base,
      next() {
        const iv = trainInterval(ids[Math.floor(Math.random() * ids.length)]);
        const root = 45 + Math.floor(Math.random() * 15);           // A2 … B3
        return { iv: iv.id, root, top: root + iv.semis, answer: { type: 'choice', options: intervalOptions(ids), correct: iv.id } };
      },
      render(q, api) {
        const play = () => { unlock(); playInterval(q.root, q.top, s.ear); };
        api.body.appendChild(el('p', { class: 'q-prompt' }, `Che intervallo senti? (${EAR[s.ear].toLowerCase()})`));
        api.body.appendChild(el('div', { class: 'q-play' }, el('button', { type: 'button', class: 'tk-btn tk-btn--tint play-btn--big', on: { click: play } }, icon('repeat'), el('span', { text: 'Riascolta' }))));
        let done = false;
        api.body.appendChild(choiceButtons(q.answer.options, (id, btn) => {
          if (done) return;
          done = true;
          btn.classList.add(id === q.iv ? 'is-ok' : 'is-wrong');
          api.body.querySelector(`.choice-btn[data-id="${q.iv}"]`).classList.add('is-ok');
          api.body.querySelectorAll('.choice-btn').forEach(b => { b.disabled = true; });
          api.answer(id);
        }));
        setTimeout(play, 250);
      },
      judge(q, id) {
        const iv = trainInterval(q.iv);
        return { ok: id === q.iv, hideAnswer: true, delay: 1300, text: id === q.iv ? '' : `Era ${iv.name} (${iv.short}): da ${fmtNote(pitchName(q.root))} a ${fmtNote(pitchName(q.top))}. Puoi riascoltarlo.` };
      },
    });
  }
}


