/**
 * questions.js — le domande (in lezione e nei ripassi).
 * Tipi: "choice" (scelta multipla), "tap" (tocca sul manico), "listen" (ascolto + scelta).
 */
import { el, icon, inline, rich } from './ui.js';
import { createFretboard } from './fretboard.js';
import { resolveMarks, resolvePlay, tapSolutions } from './blocks.js';
import { playNotes, playInterval, unlock, stopAll } from './audio.js';
import { formatNote } from './theory.js';
import { getNotation } from './store.js';

/** Suona una configurazione di ascolto già risolta. */
export function playResolved(r) {
  unlock();
  stopAll();
  if (['up', 'down', 'harmonic'].includes(r.mode) && r.notes.length === 2) return playInterval(r.notes[0], r.notes[1], r.mode);
  return playNotes(r.notes, r.mode === 'block' ? 'block' : r.mode === 'arp' ? 'arp' : 'seq');
}

/** Pulsante "Ascolta" per una configurazione play. */
export function playButton(spec, text = 'Ascolta', shift = 0, big = false) {
  const r = resolvePlay(spec, shift);
  return el('button', {
    type: 'button', class: 'tk-btn tk-btn--tint play-btn' + (big ? ' play-btn--big' : ''),
    on: { click: () => playResolved(r) },
  }, icon('sound'), el('span', { text }));
}

function shuffle(a) {
  const x = a.slice();
  for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; }
  return x;
}

/**
 * Crea la domanda. opts.onDone(correct) quando si preme «Avanti»; opts.review = true nei ripassi
 * (opzioni mescolate, ascolto trasposto se la domanda lo consente).
 * Restituisce { el, destroy }.
 */
export function renderQuestion(q, opts = {}) {
  const box = el('div', { class: 'q' });
  const feedback = el('div', { class: 'q-feedback', 'aria-live': 'polite' });
  const footer = el('div', { class: 'q-footer' });
  let fb = null;
  let answered = false;

  box.appendChild(el('p', { class: 'q-prompt' }, inline(q.prompt)));

  function finish(correct, extra) {
    answered = true;
    feedback.textContent = '';
    feedback.className = 'q-feedback ' + (correct ? 'is-ok' : 'is-wrong');
    feedback.appendChild(el('strong', { text: correct ? 'Giusto.' : 'Non è questa.' }));
    if (extra) feedback.appendChild(el('span', {}, ' ', inline(extra)));
    if (q.explain) feedback.appendChild(el('div', { class: 'q-explain' }, rich(q.explain)));
    footer.textContent = '';
    footer.appendChild(el('button', {
      type: 'button', class: 'tk-btn tk-btn--primary q-next',
      on: { click: () => opts.onDone && opts.onDone(correct) },
    }, el('span', { text: opts.nextLabel || 'Avanti' }), icon('next')));
    footer.querySelector('button').focus({ preventScroll: true });
    feedback.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  // manico mostrato insieme alla domanda (facoltativo)
  if (q.fretboard && q.type !== 'tap') {
    const { marks, context } = resolveMarks(q.fretboard);
    fb = createFretboard({ frets: q.fretboard.frets || [0, 12], marks, context, labels: q.fretboard.labels || 'note' });
    box.appendChild(fb.el);
  }

  if (q.type === 'listen') {
    const shift = opts.review && q.transpose ? Math.floor(Math.random() * 10) - 4 : 0;
    const r = resolvePlay(q.play, shift);
    box.appendChild(el('div', { class: 'q-play' },
      el('button', { type: 'button', class: 'tk-btn tk-btn--tint play-btn play-btn--big', on: { click: () => playResolved(r) } },
        icon('sound'), el('span', { text: 'Ascolta' }))));
  }

  if (q.type === 'choice' || q.type === 'listen') {
    const order = opts.review && !q.keepOrder ? shuffle(q.options.map((_, i) => i)) : q.options.map((_, i) => i);
    const list = el('div', { class: 'q-options' + (q.options.every(o => o.length <= 14) ? ' is-short' : '') });
    for (const i of order) {
      const b = el('button', { type: 'button', class: 'q-option' }, inline(q.options[i]));
      b.addEventListener('click', () => {
        if (answered) return;
        const ok = i === q.answer;
        list.querySelectorAll('.q-option').forEach(x => { x.disabled = true; });
        b.classList.add(ok ? 'is-ok' : 'is-wrong');
        const right = list.children[order.indexOf(q.answer)];
        right.classList.add('is-ok');
        finish(ok, ok ? '' : 'La risposta giusta è: ' + q.options[q.answer] + '.');
      });
      list.appendChild(b);
    }
    box.appendChild(list);
  }

  if (q.type === 'tap') {
    const solutions = tapSolutions(q);
    const show = q.fretboard ? resolveMarks({ ...q.fretboard, frets: q.frets || [0, 12] }) : { marks: [], context: null };
    const strings = q.strings || [1, 2, 3, 4, 5, 6];
    const hint = q.strings && q.strings.length < 6;
    fb = createFretboard({
      frets: q.frets || [0, 12], marks: show.marks, focusStrings: hint ? strings : null, context: show.context, labels: (q.fretboard && q.fretboard.labels) || 'note',
      onTap(s, f) {
        if (answered) return;
        if (!strings.includes(s)) { feedback.className = 'q-feedback'; feedback.textContent = 'Tocca una nota sulla corda indicata.'; return; }
        const ok = solutions.some(p => p.string === s && p.fret === f);
        const target = formatNote(solutions[0].note, getNotation());
        fb.update({ marks: [...show.marks, ...solutions.map(p => ({ ...p, code: q.target.interval || null, role: 'answer', label: target }))] });
        fb.flash(s, f, ok ? 'ok' : 'wrong');
        finish(ok, ok ? '' : `La nota giusta è ${target}: è segnata sul manico.`);
      },
    });
    box.appendChild(fb.el);
  }

  box.appendChild(feedback);
  box.appendChild(footer);
  return { el: box, destroy() { if (fb) fb.destroy(); } };
}
