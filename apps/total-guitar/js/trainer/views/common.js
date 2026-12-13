/**
 * common.js — pezzi comuni alle schermate degli esercizi:
 *   - selettori di risposta (nota con spelling, 12 pulsanti, scelte, accordo);
 *   - runQuiz(): una sessione di domande con correzione, riepilogo finale e salvataggio.
 */
import { el, icon, inline, notes, pct, secs } from '../ui.js';
import { NOTE_BUTTONS, LETTERS, formatNote, CHORDS, pitchClass } from '../engine/theory.js';
import { check, checkByPitchClass } from '../engine/quiz.js';
import { quizMetrics, quizRecord, sessionsOf } from '../engine/stats.js';
import * as store from '../store.js';
import { unlock } from '../audio.js';
import { createFeedback } from '../feedback.js';

export const fmtNote = n => formatNote(n, store.getNotation());

/* ============================================================== selettori */

/** Nome di un pulsante nota: «A#/Bb» (nella notazione scelta). */
export const pcLabel = pc => NOTE_BUTTONS[pc].names.map(fmtNote).join('/');

/** I 12 pulsanti nota partendo da La: A, A#/Bb, B, C … G#/Ab. */
const FROM_A = [...NOTE_BUTTONS.slice(9), ...NOTE_BUTTONS.slice(0, 9)];

/** 12 pulsanti nota (C, C#/Db, …; con fromA parte da A). multi = si scelgono più note (toggle). */
export function noteGrid({ onPick, multi = false, selected = [], fromA = false }) {
  const sel = new Set(selected);
  const box = el('div', { class: 'note-grid', role: 'group', 'aria-label': 'Note' });
  for (const b of fromA ? FROM_A : NOTE_BUTTONS) {
    const label = b.names.map(fmtNote).join('/');
    const btn = el('button', { type: 'button', class: 'note-btn' + (b.names.length > 1 ? ' is-alt' : ''), dataset: { pc: b.pc }, 'aria-pressed': multi ? String(sel.has(b.pc)) : null }, label);
    btn.addEventListener('click', () => {
      unlock();
      if (multi) {
        if (sel.has(b.pc)) sel.delete(b.pc); else sel.add(b.pc);
        btn.setAttribute('aria-pressed', String(sel.has(b.pc)));
        onPick([...sel]);
      } else onPick(b.pc, btn);
    });
    box.appendChild(btn);
  }
  return box;
}

/**
 * Selettore di nota con lo spelling: prima l'alterazione (♭ ♮ ♯, torna a ♮ dopo ogni nota), poi la lettera.
 * onPick("F#").
 */
export function spelledPicker(onPick) {
  let acc = '';
  const box = el('div', { class: 'spell' });
  const accRow = el('div', { class: 'tk-seg spell-acc', role: 'group', 'aria-label': 'Alterazione' });
  const ACC = [['b', '♭', 'bemolle'], ['', '♮', 'naturale'], ['#', '♯', 'diesis']];
  const paintAcc = () => accRow.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.acc === acc)));
  for (const [v, t, name] of ACC) {
    accRow.appendChild(el('button', { type: 'button', dataset: { acc: v }, 'aria-label': name, text: t, on: { click: () => { acc = v; paintAcc(); } } }));
  }
  paintAcc();
  const letters = el('div', { class: 'spell-letters', role: 'group', 'aria-label': 'Nota' });
  for (const L of LETTERS) {
    letters.appendChild(el('button', { type: 'button', class: 'note-btn', text: fmtNote(L), on: { click: () => { unlock(); const n = L + acc; acc = ''; paintAcc(); onPick(n); } } }));
  }
  box.append(el('p', { class: 'spell-help', text: 'Scegli l\'alterazione, poi la nota.' }), accRow, letters);
  return box;
}

/** Pulsanti di scelta: options = [{ id, label, title }]. */
export function choiceButtons(options, onPick) {
  const box = el('div', { class: 'choices' + (options.length > 6 ? ' is-many' : '') });
  for (const o of options) box.appendChild(el('button', { type: 'button', class: 'choice-btn', dataset: { id: o.id }, title: o.title || null, text: o.label, on: { click: e => { unlock(); onPick(o.id, e.currentTarget); } } }));
  return box;
}

/**
 * Area di risposta per un tipo di risposta del motore (engine/quiz.js) → chiama done(valore).
 * Restituisce { el, lock(result, given) }.
 */
export function answerArea(answer, done, { pc = false } = {}) {
  const box = el('div', { class: 'answer' });
  let locked = false;
  let reveal = null;
  const finish = v => { if (locked) return; locked = true; done(v); };
  // pc: si risponde con i 12 pulsanti A … G#/Ab (conta il suono, non lo spelling): i valori sono classi di nota 0–11
  const picker = onPick => (pc ? noteGrid({ fromA: true, onPick }) : spelledPicker(onPick));
  const shown = n => (pc ? pcLabel(n) : fmtNote(n));
  if (answer.type === 'choice') {
    box.appendChild(choiceButtons(answer.options, id => finish(id)));
  } else if (answer.type === 'note') {
    box.appendChild(picker(n => finish(n)));
  } else if (answer.type === 'seq' || answer.type === 'set') {
    const picked = [];
    const slots = el('div', { class: 'slots', 'aria-live': 'polite' });
    const paint = () => {
      slots.textContent = '';
      if (!picked.length) slots.appendChild(el('span', { class: 'slots-empty', text: answer.type === 'seq' ? 'Le note scelte compaiono qui, in ordine.' : 'Le note scelte compaiono qui.' }));
      picked.forEach((n, i) => slots.appendChild(el('button', { type: 'button', class: 'slot', title: 'Togli', text: shown(n), on: { click: () => { if (!locked) { picked.splice(i, 1); paint(); } } } })));
      okBtn.disabled = answer.type === 'seq' && !picked.length;
    };
    const okBtn = el('button', { type: 'button', class: 'tk-btn tk-btn--primary', text: 'Conferma', on: { click: () => finish([...picked]) } });
    const undo = el('button', { type: 'button', class: 'tk-btn', on: { click: () => { if (!locked) { picked.pop(); paint(); } } } }, icon('undo'), el('span', { text: 'Togli l\'ultima' }));
    const row = el('div', { class: 'answer-actions' }, undo);
    if (answer.type === 'set') row.appendChild(el('button', { type: 'button', class: 'tk-btn', text: 'Nessuna', on: { click: () => finish([]) } }));
    row.appendChild(okBtn);
    box.append(slots, picker(n => { if (!locked) { picked.push(n); paint(); } }), row);
    paint();
  } else if (answer.type === 'pcs') {
    let sel = [];
    reveal = () => {                    // dopo la risposta: giuste in verde, sbagliate in rosso, mancanti tratteggiate
      const want = new Set(answer.notes.map(n => pitchClass(n)));
      box.querySelectorAll('.note-btn').forEach(b => {
        const pc = Number(b.dataset.pc), picked = sel.includes(pc);
        if (want.has(pc)) b.classList.add(picked ? 'is-ok' : 'is-missed');
        else if (picked) b.classList.add('is-wrong');
      });
    };
    const okBtn = el('button', { type: 'button', class: 'tk-btn tk-btn--primary', text: 'Conferma', disabled: true, on: { click: () => finish(sel) } });
    box.append(noteGrid({ multi: true, onPick: s => { sel = s; okBtn.disabled = !s.length; } }), el('div', { class: 'answer-actions' }, okBtn));
  } else if (answer.type === 'chord') {
    let root = null;
    const shown = el('div', { class: 'slots' }, el('span', { class: 'slots-empty', text: 'Scegli la fondamentale, poi il tipo.' }));
    const qual = el('div', { class: 'choices' });
    for (const q of ['maj', 'min', 'dim']) {
      qual.appendChild(el('button', { type: 'button', class: 'choice-btn', text: { maj: 'Maggiore', min: 'Minore', dim: 'Diminuito' }[q], disabled: true, on: { click: () => finish({ root, quality: q }) } }));
    }
    box.append(shown, spelledPicker(n => {
      if (locked) return;
      root = n; shown.textContent = ''; shown.appendChild(el('span', { class: 'slot', text: fmtNote(n) }));
      qual.querySelectorAll('button').forEach(b => { b.disabled = false; });
    }), qual);
  }
  return {
    el: box,
    disable() { locked = true; box.querySelectorAll('button').forEach(b => { b.disabled = true; }); if (reveal) reveal(); },
  };
}

/** Testo della risposta giusta, per la correzione. */
export function answerText(answer) {
  if (answer.type === 'note') return fmtNote(answer.note);
  if (answer.type === 'seq' || answer.type === 'pcs') return answer.notes.map(fmtNote).join(' ');
  if (answer.type === 'set') return answer.notes.length ? answer.notes.map(fmtNote).join(' ') : 'nessuna';
  if (answer.type === 'choice') return answer.options.find(o => o.id === answer.correct).label;
  if (answer.type === 'chord') return fmtNote(answer.root) + CHORDS[answer.quality].symbol;
  return '';
}

/* ============================================================== sessione di quiz */

/**
 * Una sessione di domande.
 * spec: {
 *   ex, total, config, impostazioni,
 *   next(i)           → domanda (oggetto del motore, o altro con answer)
 *   render(q, api)    facoltativo: disegna domanda e risposta da sé; api.answer(given, extra) chiude la domanda;
 *                     api.flash('ok'|'wrong') e api.hint(testo) per un tentativo sbagliato che non chiude la domanda.
 *                     Senza render: prompt + answerArea(q.answer).
 *   judge(q, given)   facoltativo → { ok, nearly, text, scored } (di default check() del motore).
 *                     ok = la domanda è chiusa (giusta); scored = conta come giusta nelle statistiche (di base uguale a ok:
 *                     si può mettere false se la risposta giusta è arrivata solo dopo qualche errore)
 *   pcAnswers         rispondere con i 12 pulsanti A … G#/Ab: conta il suono, non lo spelling
 *   detail(q, given, res) → voce dei dettagli salvati (oltre a ok e ms)
 *   onAnswered(q, res) facoltativo (es. aggiornare le flashcard)
 *   extraMetrics(answers) facoltativo → campi in più nelle metriche
 *   summaryExtra(box, answers) facoltativo
 *   restart()  ricomincia con le stesse impostazioni;  back  indirizzo «Esercizi»
 * }
 */
export function runQuiz(ctx, spec) {
  const view = ctx.view;
  view.textContent = '';
  const card = el('section', { class: 'tk-card block quiz' });
  view.appendChild(card);
  const answers = [];
  let i = 0;
  let timer = null;
  ctx.keepAwake();
  ctx.onLeave(() => { clearTimeout(timer); fx.destroy(); if (spec.onLeave) spec.onLeave(); });

  const head = el('div', { class: 'quiz-head' });
  const bar = el('div', { class: 'quiz-bar', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': spec.total }, el('span'));
  const body = el('div', { class: 'quiz-body' });
  // feedback senza spostamenti: segnali in sovrapposizione + uno spazio a altezza fissa per i messaggi
  const fx = createFeedback(card);
  const nextBtn = el('button', { type: 'button', class: 'tk-btn tk-btn--primary q-next', disabled: true, tabindex: '-1', on: { click: () => advance() } });
  const status = el('div', { class: 'q-status' }, fx.slot, el('div', { class: 'q-footer' }, nextBtn));
  card.append(head, bar, body, status);

  function paintHead() {
    head.textContent = '';
    head.append(el('span', { class: 'quiz-count', text: `Domanda ${i + 1} di ${spec.total}` }),
      el('span', { class: 'quiz-score', text: answers.length ? `${answers.filter(a => a.ok).length} giuste` : '' }));
    bar.setAttribute('aria-valuenow', i);
    bar.firstChild.style.width = (100 * i / spec.total) + '%';
  }

  function ask() {
    clearTimeout(timer);
    paintHead();
    body.textContent = ''; fx.clear(); setNext(false);
    const q = spec.next(i);
    const t0 = performance.now();
    let closed = false;
    let area = null;
    const close = (given, extra = {}) => {
      if (closed) return;
      closed = true;
      const ms = Math.round(performance.now() - t0);
      const res = spec.judge ? spec.judge(q, given) : spec.pcAnswers ? checkByPitchClass(q.answer, given) : check(q.answer, given);
      if (area) area.disable();
      const entry = { ok: res.scored != null ? !!res.scored : !!res.ok, ms, ...(spec.detail ? spec.detail(q, given, res) : {}), ...extra };
      answers.push(entry);
      if (spec.onAnswered) spec.onAnswered(q, res, entry);
      showFeedback(q, res);
      if (res.ok && !spec.manualNext) timer = setTimeout(advance, res.delay || 900);
      else setNext(true);
    };
    if (spec.render) spec.render(q, { body, answer: close, flash: fx.flash, hint: (text, kind = 'wrong') => { fx.flash(kind); fx.say(kind, text); } });
    else {
      body.appendChild(el('p', { class: 'q-prompt' }, inline(q.prompt)));
      area = answerArea(q.answer, close, { pc: !!spec.pcAnswers });
      body.appendChild(area.el);
    }
  }

  /** Il pulsante «Avanti» c'è sempre (spazio riservato): prima della risposta è solo invisibile e non cliccabile. */
  function setNext(on) {
    nextBtn.disabled = !on;
    nextBtn.tabIndex = on ? 0 : -1;
    nextBtn.classList.toggle('is-idle', !on);
    nextBtn.textContent = '';
    nextBtn.append(el('span', { text: i + 1 >= spec.total ? 'Vedi il risultato' : 'Avanti' }), icon('next'));
  }

  function showFeedback(q, res) {
    const kind = res.ok ? 'ok' : res.nearly ? 'neutral' : 'wrong';
    fx.flash(kind);
    const lines = [];
    if (!res.ok && res.nearly) lines.push(el('p', {}, el('strong', { text: 'Quasi: il suono è giusto, il nome no.' })));
    if (!res.ok && q.answer && !res.hideAnswer) lines.push(el('p', {}, 'Risposta: ', el('strong', { class: 'q-right', text: answerText(q.answer) })));
    if (res.text) lines.push(el('p', {}, inline(res.text)));
    if (q.explain && (!res.ok || spec.alwaysExplain)) lines.push(el('p', { class: 'q-explain' }, inline(q.explain)));
    if (lines.length) fx.say(kind, ...lines);
  }

  function advance() {
    clearTimeout(timer);
    i++;
    if (i >= spec.total) finish(); else ask();
  }

  function finish() {
    const metriche = { ...quizMetrics(answers), ...(spec.extraMetrics ? spec.extraMetrics(answers) : {}) };
    const before = quizRecord(sessionsOf(store.sessions(), spec.ex, spec.recordFilter));
    store.addSession({ esercizio: spec.ex, config: spec.config || '', impostazioni: spec.impostazioni || {}, metriche, dettagli: answers });
    if (spec.onFinish) spec.onFinish(metriche);
    card.textContent = '';
    // «nuovo record» solo se batte un record che c'era già (la prima sessione è solo il punto di partenza)
    const recAcc = metriche.total >= 10 && !!before.bestAcc && metriche.accuracy > before.bestAcc.accuracy;
    const recFast = metriche.total >= 10 && metriche.accuracy >= 0.9 && !!metriche.avgMs && !!before.bestFast && metriche.avgMs < before.bestFast.avgMs;
    card.appendChild(el('div', { class: 'done' },
      el('span', { class: 'done-icon' }, icon(recAcc || recFast ? 'trophy' : 'check')),
      el('h2', { text: recAcc || recFast ? 'Nuovo record personale' : 'Sessione finita' }),
      el('div', { class: 'kpis' },
        kpi('Precisione', pct(metriche.accuracy), `${metriche.correct} su ${metriche.total}`),
        kpi('Tempo medio', secs(metriche.avgMs), 'per risposta')),
    ));
    if (spec.summaryExtra) spec.summaryExtra(card, answers, metriche);
    card.appendChild(el('div', { class: 'done-actions' },
      el('button', { type: 'button', class: 'tk-btn tk-btn--primary', text: 'Ancora una sessione', on: { click: () => spec.restart() } }),
      el('a', { class: 'tk-btn', href: spec.back || '#/', text: 'Esercizi' }),
      el('a', { class: 'tk-btn', href: '#/progressi/' + spec.ex, text: 'Progressi' })));
  }

  ask();
  return { stop() { clearTimeout(timer); } };
}

export function kpi(label, value, sub) {
  return el('div', { class: 'kpi' }, el('span', { class: 'kpi-label', text: label }), el('strong', { class: 'kpi-value', text: value }), sub ? el('span', { class: 'kpi-sub', text: sub }) : null);
}

/** Schermata delle impostazioni prima di iniziare: titolo, descrizione, controlli, pulsante Inizia. */
export function setupScreen(ctx, { title, intro, controls, start, extra }) {
  ctx.view.textContent = '';
  const card = el('section', { class: 'tk-card block setup' },
    el('h2', { text: title }),
    intro ? el('p', { class: 'muted setup-intro' }, inline(intro)) : null,
    el('div', { class: 'setup-controls' }, controls),
    el('button', { type: 'button', class: 'tk-btn tk-btn--primary btn-block start-btn', on: { click: () => { unlock(); start(); } } }, icon('play'), el('span', { text: 'Inizia' })));
  ctx.view.appendChild(card);
  if (extra) ctx.view.appendChild(extra);
  return card;
}

export { notes };
