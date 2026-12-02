/**
 * Trova gradi — «Grado 3»: sul manico muto (nessuna nota scritta) si toccano o si suonano tutte le posizioni
 * della zona scelta (shape o tutto il manico) in cui compare quel grado della scala.
 * La logica (gradi validi, bersagli, ordine, doppioni) sta in engine/degrees.js; la nota stabile in engine/pitch.js.
 */
import { el, icon, ctl, chips, secs, toast, notes } from '../ui.js';
import { createFretboard } from '../fretboard.js';
import { createFeedback } from '../feedback.js';
import { createNoteTracker, freqToMidi } from '../engine/pitch.js';
import { shuffle } from '../engine/leitner.js';
import { midiToName } from '../engine/theory.js';
import { shapeOptionLabel, fretSpan } from '../engine/neck.js';
import {
  DEGREE_SCALES, validDegrees, rootFor, zonePositions, targetsFor, playableDegrees,
  classifyHeard, classifyTap, configKey, bestRuns, posKey,
} from '../engine/degrees.js';
import { startMic, micErrorText, micSupported } from '../mic.js';
import { setupScreen, kpi, fmtNote } from './common.js';
import { sessionsOf } from '../engine/stats.js';
import * as store from '../store.js';

const EX = 'trova-gradi';
const REMINDER = 'Suona le posizioni dalla corda grave a quella acuta';
const WRONG_MS = 800;          // tempo in cui le posizioni sbagliate restano rosse
const DONE_MS = 750;           // pausa sul grado completato prima del successivo
const DEFAULTS = { pc: 9, scale: 'pentaMinor', all: false, shapes: [], degrees: [], mode: 'mic' };

const zoneOf = s => (s.all ? 'all' : [...s.shapes].sort((a, b) => a - b));

/* ============================================================== impostazioni */

export function render(ctx) {
  ctx.setTitle('Trova gradi');
  ctx.setBack('#/');
  const s = store.getLast(EX, DEFAULTS);
  if (!DEGREE_SCALES[s.scale]) s.scale = DEFAULTS.scale;
  s.shapes = (s.shapes || []).filter(k => k >= 1 && k <= 5);
  s.degrees = (s.degrees || []).filter(d => validDegrees(s.scale).includes(d));
  const save = () => store.setLast(EX, s);

  const keys = el('div', { class: 'keys', role: 'group', 'aria-label': 'Tonalità' });
  const zoneBox = el('div', { class: 'chips', role: 'group', 'aria-label': 'Zona' });
  const degBox = el('div', { class: 'chips chips--degrees', role: 'group', 'aria-label': 'Gradi' });
  const micNote = el('p', { class: 'ctl-hint', text: 'Conta una nota stabile (circa 150 ms, entro ±40 cent) con la sua ottava; la corda non si può riconoscere dal suono. Se due posizioni hanno la stessa altezza: con le shape si segnano insieme, con «Tutto il manico» si suonano in ordine, dalla corda grave alla più acuta.' });
  let startBtn = null;

  const toggle = (box, label, pressed, onClick, extra = {}) => {
    const b = el('button', { type: 'button', class: 'tk-chip', 'aria-pressed': String(pressed), text: label, ...extra });
    b.addEventListener('click', onClick);
    box.appendChild(b);
    return b;
  };

  function paintKeys() {
    keys.textContent = '';
    for (let pc = 0; pc < 12; pc++) {
      toggle(keys, fmtNote(rootFor(pc, s.scale)), s.pc === pc, () => { s.pc = pc; save(); paintKeys(); });
    }
  }
  function paintZone() {
    zoneBox.textContent = '';
    for (let k = 1; k <= 5; k++) {
      toggle(zoneBox, shapeOptionLabel(s.scale, k), !s.all && s.shapes.includes(k), () => {
        s.all = false;                                                       // shape singole e «Tutto il manico» si escludono
        s.shapes = s.shapes.includes(k) ? s.shapes.filter(x => x !== k) : [...s.shapes, k].sort();
        save(); paintZone(); paintStart();
      });
    }
    toggle(zoneBox, 'Tutto il manico', s.all, () => { s.all = !s.all; if (s.all) s.shapes = []; save(); paintZone(); paintStart(); });
  }
  function paintDegrees() {
    degBox.textContent = '';
    const valid = validDegrees(s.scale);
    for (let d = 1; d <= 7; d++) {
      const ok = valid.includes(d);
      const b = toggle(degBox, String(d), ok && s.degrees.includes(d), () => {
        s.degrees = s.degrees.includes(d) ? s.degrees.filter(x => x !== d) : [...s.degrees, d].sort((a, b2) => a - b2);
        save(); paintDegrees(); paintStart();
      }, ok ? {} : { disabled: true, 'aria-label': `Grado ${d}: non esiste in questa scala`, title: 'Non esiste in questa scala' });
      b.classList.add('chip-degree');
    }
  }
  function paintStart() {
    if (startBtn) startBtn.disabled = !((s.all || s.shapes.length) && s.degrees.length);
  }
  function setScale(v) {
    s.scale = v;
    s.degrees = s.degrees.filter(d => validDegrees(v).includes(d));       // un grado che non esiste più si deseleziona da solo
    save(); paintKeys(); paintZone(); paintDegrees(); paintStart();
  }

  const scaleChips = chips('Scala', Object.entries(DEGREE_SCALES).map(([k, v]) => [k, v.label]), s.scale, setScale);
  const micLink = el('a', { class: 'tk-btn tk-btn--sm tk-btn--tint mic-test-link', href: '#/microfono/es/' + EX }, icon('mic'), el('span', { text: 'Prova il microfono' }));
  const card = setupScreen(ctx, {
    title: 'Trova gradi',
    intro: 'Ti chiedo un grado della scala (per esempio il 3°): trova sul manico muto tutte le sue posizioni nella zona scelta, suonandole o toccandole. I gradi si contano dalla tonica: in La minore il grado 1 è A.',
    controls: [
      ctl('Tonalità', keys),
      ctl('Scala', scaleChips),
      ctl('Zona', zoneBox, 'Una o più shape, oppure tutto il manico (si escludono a vicenda).'),
      ctl('Gradi', degBox, 'Quelli che nella scala non esistono sono spenti (pentatonica maggiore: 4 e 7; minore: 2 e 6).'),
      ctl('Come rispondi', chips('Come rispondi', [['mic', 'Microfono'], ['tap', 'Tocco']], s.mode, v => { s.mode = v; save(); micNote.hidden = micLink.hidden = v !== 'mic'; })),
      micNote, micLink,
    ],
    start: () => start(ctx, s),
  });
  startBtn = card.querySelector('.start-btn');
  micNote.hidden = micLink.hidden = s.mode !== 'mic';
  paintKeys(); paintZone(); paintDegrees(); paintStart();
}

/* ============================================================== svolgimento */

async function start(ctx, s) {
  const maxF = Math.max(store.settings().frets || 12, 12);
  const root = rootFor(s.pc, s.scale);
  const zone = zoneOf(s);
  const ordered = zone === 'all';
  const positions = zonePositions(s.scale, root, zone, maxF);
  const degrees = shuffle([...playableDegrees(s.scale, positions, s.degrees)]);
  if (!degrees.length) { toast('Scegli almeno una zona e un grado'); return; }

  // microfono (ripiego sul tocco, come in «Trova la nota»)
  let mic = null, mode = s.mode, micError = null, onFrame = null;
  if (mode === 'mic') {
    if (!micSupported()) { mode = 'tap'; micError = 'unsupported'; }
    else {
      try { mic = await startMic((res, t, lv) => onFrame && onFrame(res, t, lv), { gate: store.settings().micGate || 'media' }); }
      catch (e) { mode = 'tap'; micError = e.reason || 'other'; }
    }
  }
  if (micError) toast(notes(micErrorText(micError)), 7000);

  /* ---- schermata ---- */
  const view = ctx.view;
  view.textContent = '';
  ctx.keepAwake();
  const card = el('section', { class: 'tk-card block quiz gradi-play' });
  view.appendChild(card);
  const fx = createFeedback(card);

  const progress = el('span', { class: 'quiz-count' });
  const errorsOut = el('span', { class: 'quiz-score' });
  const bar = el('div', { class: 'quiz-bar', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': degrees.length }, el('span'));
  const degreeOut = el('strong', { class: 'gp-degree-num' });
  const codeOut = el('span', { class: 'gp-degree-code' });
  const countOut = el('p', { class: 'gp-count', 'aria-live': 'polite' });
  const heard = el('div', { class: 'mic-live', 'aria-live': 'off' });
  card.append(
    el('div', { class: 'quiz-head' }, progress, errorsOut), bar,
    el('p', { class: 'q-prompt q-prompt--note gp-degree' }, degreeOut, codeOut),
    countOut);

  // frets visibili e zona (le caselle fuori dalle shape sono attenuate)
  let frets = [0, maxF];
  let cells = null;
  if (!ordered) {
    const [lo, hi] = fretSpan(positions);
    frets = [lo <= 1 ? 0 : lo - 1, Math.max(hi + 1, (lo <= 1 ? 0 : lo - 1) + 4)];
    const inZone = new Set(positions.map(p => posKey(p.string, p.fret)));
    cells = new Map();
    for (let st = 1; st <= 6; st++) for (let f = frets[0]; f <= frets[1]; f++) cells.set(st + '-' + f, inZone.has(posKey(st, f)) ? 'zone' : 'out');
  }
  const fb = createFretboard({
    frets, cells, marks: [], labels: 'none', sound: false,
    onTap: mode === 'tap' ? (st, f) => tapped(st, f) : null,
  });
  card.appendChild(fb.el);
  if (mode === 'mic') card.appendChild(heard);
  card.appendChild(fx.slot);
  ctx.onLeave(() => { fx.destroy(); fb.destroy(); clearTimeout(timer); clearTimeout(wrongTimer); onFrame = null; if (mic) mic.stop(); });

  /* ---- stato del giro ---- */
  let idx = -1, degree = 0, targets = [], found = new Set(), errors = 0, degErrors = 0, t0 = 0, busy = true;
  let timer = null, wrongTimer = null, wrongKeys = [];
  const tracker = createNoteTracker({ holdMs: 150, tolerance: 40 });
  const results = [];

  function paintBoard() {
    const marks = [];
    for (const p of targets) if (found.has(posKey(p.string, p.fret))) marks.push({ string: p.string, fret: p.fret, role: 'ok', label: '' });
    for (const k of wrongKeys) { const [st, f] = k.split('-').map(Number); marks.push({ string: st, fret: f, role: 'wrong', label: '' }); }
    fb.update({ marks });
  }
  function paintCount() {
    countOut.textContent = `Trovate ${found.size} di ${targets.length}`;
    errorsOut.textContent = errors ? `${errors} ${errors === 1 ? 'errore' : 'errori'}` : '';
  }

  function nextDegree() {
    idx++;
    if (idx >= degrees.length) { finish(); return; }
    degree = degrees[idx];
    targets = targetsFor(positions, degree);
    found = new Set(); wrongKeys = []; degErrors = 0;
    tracker.reset();
    progress.textContent = `Grado ${idx + 1} di ${degrees.length}`;
    bar.setAttribute('aria-valuenow', idx);
    bar.firstChild.style.width = (100 * idx / degrees.length) + '%';
    degreeOut.textContent = `Grado ${degree}`;
    const code = positions.find(p => p.degree === degree).code;
    codeOut.textContent = code === String(degree) ? ' ' : code.replace('b', '♭').replace('#', '♯');
    fx.clear();
    if (ordered) fx.say('info', REMINDER);                         // promemoria sempre nello spazio riservato
    paintBoard(); paintCount();
    t0 = performance.now();
    busy = false;
  }

  function good(keys) {
    for (const k of keys) found.add(k);
    fx.flash('ok');
    paintBoard(); paintCount();
    if (found.size >= targets.length) {
      busy = true;
      results.push({ degree, ms: Math.round(performance.now() - t0), errors: degErrors });
      timer = setTimeout(nextDegree, DONE_MS);
    }
  }
  function bad(keys) {
    errors++; degErrors++;
    fx.flash('wrong');
    wrongKeys = keys;
    paintBoard(); paintCount();
    clearTimeout(wrongTimer);
    wrongTimer = setTimeout(() => { wrongKeys = []; paintBoard(); }, WRONG_MS);
  }
  function apply(r) {
    if (r.type === 'ok') good(r.keys);
    else if (r.type === 'wrong') bad(r.keys);
    else if (r.type === 'order') { fx.say('info', REMINDER); fx.flash('neutral'); fx.pulse('info'); }   // fuori ordine: non è un errore
    else if (r.type === 'out') fx.flash('wrong');                  // fuori zona o non sul manico: solo il segnale
  }

  function tapped(st, f) {
    if (busy) return;
    apply(classifyTap({ zone: positions, degree, found, string: st, fret: f }));
  }
  onFrame = (res, t, lv) => {
    heard.textContent = res ? 'Sento: ' + fmtNote(midiToName(Math.round(freqToMidi(res.freq))).replace(/-?\d+$/, '')) + ' ' + Math.round(res.freq) + ' Hz' : 'Suona…';
    const r = tracker.push(res, t, lv);
    if (busy || !r.accepted) return;
    apply(classifyHeard({ zone: positions, degree, found, ordered, midi: r.midi }));
  };
  heard.textContent = 'Suona…';

  function finish() {
    clearTimeout(timer); onFrame = null;
    if (mic) { mic.stop(); mic = null; }
    const ms = results.reduce((t, r) => t + r.ms, 0);
    const config = configKey(s.pc, s.scale, zone);
    const before = bestRuns(sessionsOf(store.sessions(), EX, x => x.config === config))[config];
    store.addSession({ esercizio: EX, config, impostazioni: { ...s, root, zone }, metriche: { ms, errors, degrees: results.length }, dettagli: results });
    const record = !before || !before.best || ms < before.best.ms;
    card.textContent = '';
    card.classList.remove('fx-host');
    card.appendChild(el('div', { class: 'done' },
      el('span', { class: 'done-icon' }, icon(record && before ? 'trophy' : 'check')),
      el('h2', { text: record && before ? 'Nuovo miglior tempo' : 'Giro completato' }),
      el('div', { class: 'kpis' },
        kpi('Tempo totale', secs(ms), `${results.length} ${results.length === 1 ? 'grado' : 'gradi'}`),
        kpi('Errori', String(errors), errors ? 'note sbagliate' : 'nessuno')),
      before && before.best ? el('p', { class: 'done-note', text: `Miglior tempo prima di oggi: ${secs(before.best.ms)} con ${before.best.errors} ${before.best.errors === 1 ? 'errore' : 'errori'}.` }) : null,
      el('div', { class: 'done-actions' },
        el('button', { type: 'button', class: 'tk-btn tk-btn--primary', text: 'Ancora un giro', on: { click: () => start(ctx, s) } }),
        el('a', { class: 'tk-btn', href: '#/', text: 'Esercizi' }),
        el('a', { class: 'tk-btn', href: '#/progressi/' + EX, text: 'Progressi' }))));
  }

  nextDegree();
}

