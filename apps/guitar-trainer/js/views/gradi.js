/**
 * H) Gradi della tonalità — IV e V, accordo su un grado (con qualità), blues I-IV-V.
 */
import { ctl, chips } from '../ui.js';
import { degreeQuestion, START_KEYS } from '../engine/quiz.js';
import { MAJOR_KEYS } from '../engine/theory.js';
import { runQuiz, setupScreen, fmtNote } from './common.js';
import * as store from '../store.js';

const EX = 'gradi';

export function render(ctx) {
  ctx.setTitle('Gradi della tonalità');
  ctx.setBack('#/');
  const s = store.getLast(EX, { keys: 'start', count: 15 });
  const save = () => store.setLast(EX, s);
  setupScreen(ctx, {
    title: 'Gradi della tonalità',
    intro: 'Domande sui gradi delle tonalità maggiori: «quali sono il IV e il V?», «che accordo c\'è sul 2° grado?», «accordi del blues I-IV-V».',
    controls: [
      ctl('Tonalità', chips('Tonalità', [['start', START_KEYS.map(fmtNote).join(' ')], ['all', 'Tutte e 12']], s.keys, v => { s.keys = v; save(); })),
      ctl('Domande', chips('Domande', [[10, '10'], [15, '15'], [20, '20']], s.count, v => { s.count = v; save(); })),
    ],
    start: () => start(ctx, s),
  });
}

function start(ctx, s) {
  const keys = s.keys === 'all' ? MAJOR_KEYS : START_KEYS;
  runQuiz(ctx, {
    ex: EX, total: s.count, config: s.keys, impostazioni: s,
    restart: () => start(ctx, s),
    next: () => degreeQuestion(keys),
    detail: q => ({ kind: q.kind }),
  });
}
