/**
 * A) Trova la nota — «Trova G sulla 4ª corda»: si risponde toccando il manico o suonando (microfono).
 */
import { el, icon, ctl, chips, ordString, stringName, toast, inline } from '../ui.js';
import { createFretboard } from '../fretboard.js';
import { findNoteQuestion, candidates } from '../engine/quiz.js';
import { createStability, freqToMidi } from '../engine/pitch.js';
import { midiToName } from '../engine/theory.js';
import { startMic, micErrorText, micSupported } from '../mic.js';
import { runQuiz, setupScreen, fmtNote } from './common.js';
import { neckDefaults, neckControls, weakStats } from './neck-common.js';
import * as store from '../store.js';

const EX = 'trova-nota';

export function render(ctx) {
  ctx.setTitle('Trova la nota');
  ctx.setBack('#/');
  const s = store.getLast(EX, { ...neckDefaults(), mode: 'tap' });
  const save = () => store.setLast(EX, s);
  const micNote = el('p', { class: 'ctl-hint', text: 'Con il microfono contano la nota e l\'ottava (entro ±50 cent): la corda non si può verificare, quindi suonala sulla corda indicata. Puoi sempre rispondere anche toccando.' });
  setupScreen(ctx, {
    title: 'Trova la nota',
    intro: 'Ti chiedo una nota su una corda: toccala sul manico, oppure suonala con la chitarra. Le posizioni dove sbagli o rallenti tornano più spesso.',
    controls: [
      ctl('Come rispondi', chips('Come rispondi', [['tap', 'Tocco'], ['mic', 'Microfono']], s.mode, v => { s.mode = v; save(); micNote.hidden = v !== 'mic'; })),
      micNote,
      el('a', { class: 'tk-btn tk-btn--sm tk-btn--tint mic-test-link', href: '#/microfono/es/trova-nota' }, icon('mic'), el('span', { text: 'Prova il microfono' })),
      ...neckControls(s, save),
    ],
    start: () => start(ctx, s),
  });
  micNote.hidden = s.mode !== 'mic';
}

async function start(ctx, s) {
  let mic = null;
  let mode = s.mode;
  let onFrame = null;
  let micError = null;
  if (mode === 'mic') {
    if (!micSupported()) { mode = 'tap'; micError = 'unsupported'; }
    else {
      try { mic = await startMic((res, t) => onFrame && onFrame(res, t), { gate: store.settings().micGate || 'media' }); }
      catch (e) { mode = 'tap'; micError = e.reason || 'other'; }
    }
  }
  const byPos = weakStats();
  const cands = candidates(s.strings, s.from, s.to);
  let last = null;
  runQuiz(ctx, {
    ex: EX, total: s.count, impostazioni: { ...s, mode }, config: mode,
    onLeave: () => { if (mic) mic.stop(); onFrame = null; },
    restart: () => start(ctx, s),
    next() { const q = findNoteQuestion(cands, byPos, s.from, s.to, last); last = q.target; return q; },
    render(q, api) {
      // solo la nota, grande al centro: la corda si riconosce dalla linea evidenziata sul manico
      api.body.appendChild(el('p', { class: 'q-prompt q-prompt--note', 'aria-label': `Trova ${fmtNote(q.note)} sulla ${ordString(q.target.s)} (${stringName(q.target.s)})` },
        el('strong', { class: 'q-note', text: fmtNote(q.note) })));
      const fb = createFretboard({ frets: [s.from, s.to], focusStrings: [q.target.s], onTap: (st, f) => answer({ s: st, f }) });
      const heard = el('div', { class: 'mic-live', 'aria-live': 'off' });
      api.body.appendChild(fb.el);
      if (mode === 'mic') {
        api.body.appendChild(heard);
        heard.textContent = 'Suona la nota…';
        const trackers = q.valid.map(v => ({ v, st: createStability({ holdMs: 150, tolerance: 50, expected: v.midi }) }));
        onFrame = (res, t) => {
          heard.textContent = res ? 'Sento: ' + fmtNote(midiToName(Math.round(freqToMidi(res.freq))).replace(/-?\d+$/, '')) + ' ' + Math.round(res.freq) + ' Hz' : 'Suona la nota…';
          for (const { v, st } of trackers) if (st.push(res, t).accepted) { answer({ s: v.s, f: v.f, viaMic: true }); break; }
        };
      }
      // finché la nota non è giusta si resta sulla stessa domanda (col tocco si può riprovare quante volte si vuole);
      // appena è giusta si passa da soli alla successiva. Nelle statistiche conta giusta solo se al primo tentativo.
      let done = false;
      let tries = 0;
      function answer(given) {
        if (done) return;
        tries++;
        const ok = given.s === q.target.s && q.valid.some(v => v.f === given.f);
        fb.flash(given.s, given.f, ok ? 'ok' : 'wrong');
        if (!ok) { feedbackWrong(); return; }
        done = true; onFrame = null;
        api.answer({ ...given, tries });
      }
      function feedbackWrong() {
        api.feedback.className = 'q-feedback is-wrong';
        api.feedback.textContent = 'Non è questa: riprova';
      }
    },
    judge(q, given) {
      const first = given.tries === 1;
      return { ok: true, scored: first, delay: 600, text: given.viaMic ? 'Sentita al microfono.' : first ? '' : `Giusta al ${given.tries}° tentativo.` };
    },
    detail: (q, given) => ({ s: q.target.s, f: q.target.f, note: q.note, tries: given.tries }),
  });
  if (micError) showMicError(ctx, micError);           // dopo l'avvio della sessione, che ridisegna la schermata
}

function showMicError(ctx, reason) {
  toast('Microfono non disponibile: uso il tocco');
  ctx.view.prepend(el('div', { class: 'notice notice--warn', role: 'alert' }, inline(micErrorText(reason))));
}
