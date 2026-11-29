/**
 * G) Costruisci l'accordo — «Quali note ha A7?»: si scelgono le note dai 12 pulsanti, in qualsiasi ordine.
 * Vale il suono (classe di nota), ma la correzione mostra sempre lo spelling corretto.
 */
import { ctl, chips } from '../ui.js';
import { buildChordQuestion } from '../engine/quiz.js';
import { runQuiz, setupScreen } from './common.js';
import * as store from '../store.js';

const EX = 'costruisci-accordo';

export function render(ctx) {
  ctx.setTitle("Costruisci l'accordo");
  ctx.setBack('#/');
  const s = store.getLast(EX, { level: 'triads', count: 15 });
  const save = () => store.setLast(EX, s);
  setupScreen(ctx, {
    title: "Costruisci l'accordo",
    intro: 'Ti do la sigla di un accordo: scegli le sue note, in qualsiasi ordine. Conta il suono; nella correzione trovi sempre lo spelling giusto (A7 = {A} {C#} {E} {G}).',
    controls: [
      ctl('Accordi', chips('Accordi', [['triads', 'Solo triadi'], ['sevenths', 'Con le settime']], s.level, v => { s.level = v; save(); }),
        'Triadi: maggiore, minore, diminuito. Con le settime: anche 7, maj7, m7, m7b5.'),
      ctl('Domande', chips('Domande', [[10, '10'], [15, '15'], [20, '20']], s.count, v => { s.count = v; save(); })),
    ],
    start: () => start(ctx, s),
  });
}

function start(ctx, s) {
  runQuiz(ctx, {
    ex: EX, total: s.count, config: s.level, impostazioni: s, alwaysExplain: true,
    restart: () => start(ctx, s),
    next: () => buildChordQuestion(s.level),
    detail: q => ({ type: q.quality, symbol: q.symbol }),
  });
}
