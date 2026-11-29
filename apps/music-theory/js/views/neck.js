/**
 * Fretboard — strumento libero: tonalità (12 note) + scala o accordo, con etichette a scelta.
 */
import { el, icon, seg } from '../ui.js';
import { createFretboard } from '../fretboard.js';
import { SCALES, CHORDS, scaleNotes, chordNotes, positionsFor, tonicFor, formatNote, INTERVALS, pitchClass } from '../theory.js';
import { FRET_COUNT } from '../config.js';
import { getNotation } from '../store.js';
import { playResolved } from '../questions.js';

const KEY = 'musictheory.manico';
const SCALE_LIST = ['major', 'minor', 'pentaMinor', 'pentaMajor', 'blues'];
const CHORD_LIST = ['maj', 'min', 'maj7', 'dom7', 'min7'];
const CHORD_LABEL = { maj: 'Maggiore', min: 'Minore', maj7: 'maj7', dom7: '7', min7: 'm7' };
const SCALE_LABEL = { major: 'Maggiore', minor: 'Minore naturale', pentaMinor: 'Pentatonica minore', pentaMajor: 'Pentatonica maggiore', blues: 'Blues' };
const ROLES = [['root', 'Tonica'], ['third', 'Terza'], ['fifth', 'Quinta'], ['seventh', 'Settima'], ['other', 'Altre note']];

function load() {
  try { return { kind: 'scale', type: 'major', pc: 0, labels: 'note', ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { return { kind: 'scale', type: 'major', pc: 0, labels: 'note' }; }
}
function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* niente */ } }

export function render(ctx) {
  ctx.setTitle('Fretboard');
  ctx.keepAwake();
  const s = load();
  const view = ctx.view;

  const controls = el('section', { class: 'tk-card block neck-controls' });
  const fbBox = el('section', { class: 'tk-card block neck-board' });
  view.appendChild(controls);
  view.appendChild(fbBox);

  const fb = createFretboard({ frets: [0, FRET_COUNT], marks: [], labels: s.labels });
  ctx.onLeave(() => fb.destroy());
  const summary = el('div', { class: 'neck-summary' });
  const playRow = el('div', { class: 'fig-tools' });
  const legend = el('ul', { class: 'legend', 'aria-label': 'Legenda dei colori' });
  fbBox.append(summary, fb.el, playRow, legend);

  function items() {
    const root = tonicFor(s.pc, s.type);
    return { root, list: s.kind === 'scale' ? scaleNotes(root, s.type) : chordNotes(root, s.type) };
  }

  function paintControls() {
    controls.textContent = '';
    controls.appendChild(el('div', { class: 'ctl' },
      seg('Tipo', [['scale', 'Scala'], ['chord', 'Accordo']], s.kind, v => {
        s.kind = v; s.type = v === 'scale' ? 'major' : 'maj'; save(s); paintControls(); paint();
      })));
    const typeRow = el('div', { class: 'chips', role: 'group', 'aria-label': s.kind === 'scale' ? 'Scala' : 'Accordo' });
    for (const t of s.kind === 'scale' ? SCALE_LIST : CHORD_LIST) {
      typeRow.appendChild(el('button', {
        type: 'button', class: 'tk-chip', 'aria-pressed': String(s.type === t),
        text: s.kind === 'scale' ? SCALE_LABEL[t] : CHORD_LABEL[t],
        on: { click: () => { s.type = t; save(s); paintControls(); paint(); } },
      }));
    }
    controls.appendChild(el('div', { class: 'ctl' }, el('span', { class: 'ctl-label', text: s.kind === 'scale' ? 'Scala' : 'Accordo' }), typeRow));
    const keys = el('div', { class: 'keys', role: 'group', 'aria-label': 'Tonica' });
    for (let pc = 0; pc < 12; pc++) {
      keys.appendChild(el('button', {
        type: 'button', class: 'tk-chip key', 'aria-pressed': String(s.pc === pc),
        text: formatNote(tonicFor(pc, s.type), getNotation()),
        on: { click: () => { s.pc = pc; save(s); paintControls(); paint(); } },
      }));
    }
    controls.appendChild(el('div', { class: 'ctl' }, el('span', { class: 'ctl-label', text: 'Tonica' }), keys));
    const labRow = el('div', { class: 'chips', role: 'group', 'aria-label': 'Etichette' });
    for (const [v, text] of [['note', 'Note'], ['interval', 'Intervalli'], ['degree', 'Gradi'], ['none', 'Nessuna']]) {
      labRow.appendChild(el('button', {
        type: 'button', class: 'tk-chip', 'aria-pressed': String(s.labels === v), text,
        on: { click: () => { s.labels = v; save(s); paintControls(); fb.update({ labels: v }); } },
      }));
    }
    controls.appendChild(el('div', { class: 'ctl' }, el('span', { class: 'ctl-label', text: 'Etichette' }), labRow));
  }

  function paint() {
    const { root, list } = items();
    const marks = positionsFor(list, { frets: [0, FRET_COUNT] });
    fb.update({ marks, labels: s.labels, context: list.map(x => x.note) });
    const name = s.kind === 'scale'
      ? `${formatNote(root, getNotation())} ${SCALES[s.type].name}`
      : `${formatNote(root, getNotation())}${CHORDS[s.type].symbol} · ${CHORDS[s.type].name}`;
    summary.textContent = '';
    summary.appendChild(el('h2', { text: name }));
    summary.appendChild(el('p', { class: 'neck-notes' }, list.map(x =>
      el('span', { class: 'nn role-' + roleOf(x.code) },
        el('strong', { text: formatNote(x.note, getNotation()) }), el('small', { text: x.code })))));
    // ascolto: tonica nell'ottava bassa della chitarra
    const low = s.kind === 'scale' ? 40 : 45;
    const rootMidi = low + ((pitchClass(root) - (low % 12) + 12) % 12);
    const semis = list.map(x => INTERVALS[x.code].semis);
    playRow.textContent = '';
    if (s.kind === 'scale') {
      const up = [...semis.map(x => rootMidi + x), rootMidi + 12];
      playRow.appendChild(btn('Sali', () => playResolved({ notes: up, mode: 'seq' })));
      playRow.appendChild(btn('Scendi', () => playResolved({ notes: up.slice().reverse(), mode: 'seq' })));
    } else {
      const ch = semis.map(x => rootMidi + x);
      playRow.appendChild(btn('Arpeggio', () => playResolved({ notes: ch, mode: 'arp' })));
      playRow.appendChild(btn('Insieme', () => playResolved({ notes: ch, mode: 'block' })));
    }
    legend.textContent = '';
    const used = new Set(list.map(x => roleOf(x.code)));
    for (const [r, label] of ROLES) if (used.has(r)) legend.appendChild(el('li', {}, el('span', { class: 'sw role-' + r }), el('span', { text: label })));
  }

  paintControls();
  paint();
}

function btn(text, fn) {
  return el('button', { type: 'button', class: 'tk-btn tk-btn--tint play-btn', on: { click: fn } }, icon('sound'), el('span', { text }));
}

function roleOf(code) {
  const d = INTERVALS[code] ? INTERVALS[code].deg : 0;
  return code === '1' ? 'root' : d === 3 ? 'third' : d === 5 ? 'fifth' : d === 7 ? 'seventh' : 'other';
}

