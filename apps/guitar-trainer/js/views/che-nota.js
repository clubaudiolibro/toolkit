/**
 * B) Che nota è — si illumina un punto del manico, si sceglie il nome tra 12 pulsanti.
 */
import { el, ordString } from '../ui.js';
import { createFretboard } from '../fretboard.js';
import { nameNoteQuestion, candidates } from '../engine/quiz.js';
import { NOTE_BUTTONS } from '../engine/theory.js';
import { runQuiz, setupScreen, noteGrid, fmtNote } from './common.js';
import { neckDefaults, neckControls, weakStats } from './neck-common.js';
import * as store from '../store.js';

const EX = 'che-nota';
const pcLabel = pc => NOTE_BUTTONS[pc].names.map(fmtNote).join('/');

export function render(ctx) {
  ctx.setTitle('Che nota è');
  ctx.setBack('#/');
  const s = store.getLast(EX, neckDefaults());
  const save = () => store.setLast(EX, s);
  setupScreen(ctx, {
    title: 'Che nota è',
    intro: 'Si illumina un punto del manico: scegli il nome della nota. Le posizioni dove sbagli o rallenti tornano più spesso.',
    controls: neckControls(s, save),
    start: () => start(ctx, s),
  });
}

function start(ctx, s) {
  const byPos = weakStats();
  const cands = candidates(s.strings, s.from, s.to);
  let last = null;
  runQuiz(ctx, {
    ex: EX, total: s.count, impostazioni: s,
    restart: () => start(ctx, s),
    next() { const q = nameNoteQuestion(cands, byPos, last); last = q.target; return q; },
    render(q, api) {
      api.body.appendChild(el('p', { class: 'q-prompt' }, `Che nota è? (${ordString(q.target.s)}, ${q.target.f === 0 ? 'a vuoto' : q.target.f + '° tasto'})`));
      // sul telefono: una finestra di 6 tasti attorno al punto (con i numeri), così manico e pulsanti stanno insieme
      let frets = [s.from, s.to];
      if (window.innerWidth < 640 && s.to - s.from > 5) {
        const lo = Math.max(s.from, Math.min(q.target.f - 2, s.to - 5));
        frets = [lo, lo + 5];
      }
      const fb = createFretboard({ frets, sound: false, marks: [{ string: q.target.s, fret: q.target.f, role: 'target', label: '?' }] });
      api.body.appendChild(fb.el);
      let done = false;
      const grid = noteGrid({ onPick: (pc, btn) => {
        if (done) return;
        done = true;
        const ok = pc === q.pc;
        btn.classList.add(ok ? 'is-ok' : 'is-wrong');
        grid.querySelector(`[data-pc="${q.pc}"]`).classList.add('is-ok');
        grid.querySelectorAll('button').forEach(b => { b.disabled = true; });
        fb.update({ marks: [{ string: q.target.s, fret: q.target.f, role: ok ? 'root' : 'answer', label: pcLabel(q.pc) }] });
        api.answer(pc);
      } });
      grid.classList.add('note-grid--pad');            // sul telefono resta in basso, sempre a portata di pollice
      api.body.appendChild(grid);
    },
    judge: (q, pc) => ({ ok: pc === q.pc, hideAnswer: true, text: pc === q.pc ? '' : `È ${pcLabel(q.pc)}.` }),
    detail: (q, pc) => ({ s: q.target.s, f: q.target.f, answer: pc }),
  });
}
