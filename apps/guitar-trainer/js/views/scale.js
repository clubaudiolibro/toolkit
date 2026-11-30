/**
 * C) Scale con metronomo — scala sul manico (box / posizione CAGED / tutto il manico) e metronomo preciso.
 * «Pulita» salva il BPM come record per scala + posizione + note per beat (la tonica non conta).
 */
import { el, icon, chips, ctl, seg, toast, shortDate } from '../ui.js';
import { createFretboard } from '../fretboard.js';
import { TRAIN_SCALES, scalePosition, scaleOnNeck, positionLabel, upDown, fretSpan } from '../engine/neck.js';
import { tonicFor } from '../engine/theory.js';
import { bpmRecords, sessionsOf } from '../engine/stats.js';
import { createMetronome, createTapTempo, clampBpm, MIN_BPM, MAX_BPM } from '../metronome.js';
import { SUBDIV_LABEL } from './records.js';
import { fmtNote } from './common.js';
import * as store from '../store.js';

const EX = 'scale';
const DEFAULTS = { scale: 'pentaMinor', pc: 9, pos: 1, labels: 'note', bpm: 70, sub: 1, follow: true };

export function render(ctx) {
  ctx.setTitle('Scale con metronomo');
  ctx.setBack('#/');
  ctx.keepAwake();
  const s = store.getLast(EX, DEFAULTS);
  if (s.sub !== 1 && s.sub !== 2) s.sub = 1;                 // vecchie impostazioni (crome, terzine, semicrome): ora 1 o 2 note per beat
  const save = () => store.setLast(EX, s);
  const view = ctx.view;
  const root = () => tonicFor(s.pc, TRAIN_SCALES[s.scale].family === 'minor' ? 'min' : 'maj');
  const configKey = () => `${s.scale}|${s.pos}|${s.sub}`;

  const controls = el('section', { class: 'tk-card block scale-controls' });
  const board = el('section', { class: 'tk-card block scale-board' });
  const metro = el('section', { class: 'tk-card block metro' });
  view.append(board, metro, controls);

  const fb = createFretboard({ frets: [0, 12], marks: [], labels: s.labels, sound: true });
  const title = el('h2', { class: 'scale-title' });
  const legend = el('p', { class: 'legend-line' }, el('span', { class: 'sw sw-root' }), el('span', { text: 'tonica' }), el('span', { class: 'sw sw-tone' }), el('span', { text: 'altre note' }), el('span', { class: 'sw sw-active' }), el('span', { text: 'da suonare' }));
  board.append(title, fb.el, legend);
  let seq = [];
  let step = 0;

  function paintBoard() {
    const r = root();
    const all = s.pos === 'all';
    const maxF = store.settings().frets || 12;
    const list = all ? scaleOnNeck(s.scale, r, 0, maxF) : scalePosition(s.scale, r, s.pos);
    let frets = [0, maxF];
    if (!all) { const [lo, hi] = fretSpan(list); frets = [Math.max(0, lo - 1), Math.max(hi + 1, Math.max(0, lo - 1) + 4)]; if (lo <= 1) frets[0] = 0; }
    const marks = list.map(p => ({ string: p.string, fret: p.fret, note: p.note, code: p.code }));
    fb.update({ frets, marks, labels: s.labels });
    title.textContent = `${fmtNote(r)} ${TRAIN_SCALES[s.scale].label.toLowerCase()} · ${positionLabel(s.scale, s.pos)}`;
    // sequenza (indici in marks): salita e discesa
    const order = upDown(list.map((p, i) => ({ ...p, i })));
    seq = all ? [] : order.map(p => p.i);
    step = 0;
    paintRecord();
  }

  /* ---------- controlli della scala ---------- */
  function paintControls() {
    controls.textContent = '';
    controls.appendChild(ctl('Scala', chips('Scala', Object.entries(TRAIN_SCALES).map(([k, v]) => [k, v.label]), s.scale, v => { s.scale = v; save(); paintControls(); paintBoard(); })));
    const keys = el('div', { class: 'keys', role: 'group', 'aria-label': 'Tonica' });
    for (let pc = 0; pc < 12; pc++) {
      const name = tonicFor(pc, TRAIN_SCALES[s.scale].family === 'minor' ? 'min' : 'maj');
      keys.appendChild(el('button', { type: 'button', class: 'tk-chip key', 'aria-pressed': String(s.pc === pc), text: fmtNote(name), on: { click: () => { s.pc = pc; save(); paintControls(); paintBoard(); } } }));
    }
    controls.appendChild(ctl('Tonica', keys));
    const posOpts = [1, 2, 3, 4, 5].map(k => [k, TRAIN_SCALES[s.scale].kind === 'caged' ? `${k} · ${positionLabel(s.scale, k).replace(/^.*forma /, '').replace(')', '')}` : positionLabel(s.scale, k)]);
    posOpts.push(['all', 'Tutto il manico']);
    controls.appendChild(ctl(TRAIN_SCALES[s.scale].kind === 'caged' ? 'Posizione (forma CAGED)' : 'Posizione', chips('Posizione', posOpts, s.pos, v => { s.pos = v; save(); paintBoard(); paintFollow(); })));
    controls.appendChild(ctl('Sul manico', seg('Etichette', [['note', 'Nomi'], ['degree', 'Gradi'], ['none', 'Niente']], s.labels, v => { s.labels = v; save(); paintBoard(); })));
  }

  /* ---------- metronomo ---------- */
  const m = createMetronome({ bpm: s.bpm, subdivision: s.sub, onTick });
  ctx.onLeave(() => { m.stop(); fb.destroy(); });
  const tap = createTapTempo();
  const bpmOut = el('output', { class: 'bpm-value', 'aria-live': 'polite' });
  const beatDots = el('div', { class: 'beat-dots', 'aria-hidden': 'true' }, [0, 1, 2, 3].map(() => el('span')));
  const playBtn = el('button', { type: 'button', class: 'tk-btn tk-btn--primary metro-play' });
  const cleanBtn = el('button', { type: 'button', class: 'tk-btn tk-btn--tint metro-clean', on: { click: clean } }, icon('check'), el('span', { text: 'Pulita: salva il BPM' }));
  const followBox = el('div', { class: 'follow' });
  const recordBox = el('div', { class: 'metro-record' });
  let played = false;

  function setBpm(b) { s.bpm = clampBpm(b); m.setBpm(s.bpm); bpmOut.textContent = s.bpm; save(); }
  function paintPlay() {
    playBtn.textContent = '';
    playBtn.append(icon(m.running ? 'stop' : 'play'), el('span', { text: m.running ? 'Ferma' : 'Avvia' }));
  }
  playBtn.addEventListener('click', () => {
    if (m.running) { m.stop(); fb.setActive(-1); beatDots.querySelectorAll('span').forEach(x => x.className = ''); }
    else { step = 0; m.start(); played = true; }
    paintPlay();
  });

  function onTick(i, time, kind) {
    const beat = Math.floor(i / s.sub) % 4;
    if (kind !== 'sub') beatDots.querySelectorAll('span').forEach((x, k) => { x.className = k === beat ? 'is-on' : ''; });
    if (s.follow && seq.length) { fb.setActive(seq[step % seq.length]); step++; }
  }

  function paintFollow() {
    followBox.textContent = '';
    if (s.pos === 'all') { followBox.appendChild(el('p', { class: 'ctl-hint', text: 'La nota da suonare a tempo si evidenzia nei box e nelle posizioni, non su tutto il manico.' })); return; }
    followBox.appendChild(seg('Nota da suonare', [[true, 'Evidenzia la nota a tempo'], [false, 'Solo clic']], s.follow, v => { s.follow = v; save(); if (!v) fb.setActive(-1); }));
  }

  function paintRecord() {
    recordBox.textContent = '';
    const list = sessionsOf(store.sessions(), EX, x => x.config === configKey());
    const rec = bpmRecords(list)[configKey()];
    recordBox.append(el('span', { class: 'metro-record-label', text: `Record (${positionLabel(s.scale, s.pos).replace(/ \(.*\)/, '')}, ${SUBDIV_LABEL[s.sub]})` }),
      el('strong', { class: 'metro-record-value', text: rec ? rec.bpm + ' BPM' : '–' }));
    if (list.length) recordBox.appendChild(el('span', { class: 'metro-record-sub', text: 'Ultime: ' + list.slice(-5).reverse().map(x => `${x.metriche.bpm} (${shortDate(x.creata_il)})`).join(' · ') }));
  }

  function clean() {
    if (!played) { toast('Avvia il metronomo e suona la scala, poi premi «Pulita».'); return; }
    const before = bpmRecords(sessionsOf(store.sessions(), EX, x => x.config === configKey()))[configKey()];
    store.addSession({ esercizio: EX, config: configKey(), impostazioni: { ...s, root: root() }, metriche: { bpm: s.bpm }, dettagli: [] });
    toast(!before || s.bpm > before.bpm ? `Nuovo record: ${s.bpm} BPM` : `Salvato: ${s.bpm} BPM`);
    paintRecord();
  }

  bpmOut.textContent = s.bpm;
  paintPlay();
  const minus = el('button', { type: 'button', class: 'tk-btn bpm-step', 'aria-label': 'Meno 5 BPM', on: { click: () => setBpm(s.bpm - 5) } }, icon('minus'), el('span', { text: '5' }));
  const plus = el('button', { type: 'button', class: 'tk-btn bpm-step', 'aria-label': 'Più 5 BPM', on: { click: () => setBpm(s.bpm + 5) } }, icon('plus'), el('span', { text: '5' }));
  const slider = el('input', { type: 'range', class: 'bpm-slider', min: MIN_BPM, max: MAX_BPM, step: 1, value: s.bpm, 'aria-label': 'BPM' });
  slider.addEventListener('input', () => setBpm(Number(slider.value)));
  const tapBtn = el('button', { type: 'button', class: 'tk-btn tap-btn', text: 'Tap tempo', on: { click: () => { const b = tap(); if (b) { setBpm(b); slider.value = b; } } } });
  minus.addEventListener('click', () => { slider.value = s.bpm; });
  plus.addEventListener('click', () => { slider.value = s.bpm; });
  metro.append(
    el('div', { class: 'metro-top' },
      el('div', { class: 'bpm' }, bpmOut, el('span', { class: 'bpm-unit', text: 'BPM' })), beatDots),
    el('div', { class: 'metro-row' }, minus, slider, plus),
    el('div', { class: 'metro-row metro-row--wrap' }, playBtn, tapBtn),
    ctl('Note per beat', seg('Note per beat', [[1, '1'], [2, '2']], s.sub, v => { s.sub = v; m.setSubdivision(v); step = 0; save(); paintRecord(); })),
    followBox,
    el('div', { class: 'metro-save' }, recordBox, cleanBtn),
    el('p', { class: 'ctl-hint', text: 'Quando hai suonato la scala senza errori a questo tempo premi «Pulita»: il record vale per scala, posizione e note per beat, con qualunque tonica.' }));

  paintControls();
  paintFollow();
  paintBoard();
}

export const liveRefresh = false;
