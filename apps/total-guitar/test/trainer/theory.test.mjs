// Test del motore di teoria: node --test apps/total-guitar/test/trainer/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../js/trainer/engine/theory.js';

const notes = (root, scale) => T.scaleNotes(root, scale).map(x => x.note);
const chord = (root, q) => T.chordNotes(root, q).map(x => x.note);

test('scale maggiori: una lettera per nota, spelling corretto', () => {
  assert.deepEqual(notes('C', 'major'), ['C', 'D', 'E', 'F', 'G', 'A', 'B']);
  assert.deepEqual(notes('F#', 'major'), ['F#', 'G#', 'A#', 'B', 'C#', 'D#', 'E#']);   // E#, non F
  assert.deepEqual(notes('Db', 'major'), ['Db', 'Eb', 'F', 'Gb', 'Ab', 'Bb', 'C']);
  assert.deepEqual(notes('Bb', 'major'), ['Bb', 'C', 'D', 'Eb', 'F', 'G', 'A']);
  for (const k of T.MAJOR_KEYS) {
    const sc = notes(k, 'major');
    assert.equal(new Set(sc.map(n => n[0])).size, 7, `${k}: lettere ripetute`);
    assert.ok(!sc.some(n => /##|bb/.test(n)), `${k}: doppie alterazioni`);
  }
});

test('alterazioni in chiave delle 12 tonalità', () => {
  const want = { C: 0, G: 1, D: 2, A: 3, E: 4, B: 5, 'F#': 6, F: 1, Bb: 2, Eb: 3, Ab: 4, Db: 5 };
  for (const [k, n] of Object.entries(want)) assert.equal(T.keySignature(k).count, n, k);
  assert.deepEqual(T.keySignature('A').sharps, ['F#', 'C#', 'G#']);
  assert.deepEqual(T.keySignature('Eb').flats, ['Bb', 'Eb', 'Ab']);
  assert.deepEqual(T.keySignature('F#').sharps, ['F#', 'C#', 'G#', 'D#', 'A#', 'E#']);
});

test('altre scale', () => {
  assert.deepEqual(notes('A', 'minor'), ['A', 'B', 'C', 'D', 'E', 'F', 'G']);
  assert.deepEqual(notes('A', 'pentaMinor'), ['A', 'C', 'D', 'E', 'G']);
  assert.deepEqual(notes('G', 'pentaMajor'), ['G', 'A', 'B', 'D', 'E']);
  assert.deepEqual(notes('A', 'blues'), ['A', 'C', 'D', 'Eb', 'E', 'G']);
  assert.deepEqual(notes('E', 'blues'), ['E', 'G', 'A', 'Bb', 'B', 'D']);
  assert.deepEqual(notes('C#', 'minor'), ['C#', 'D#', 'E', 'F#', 'G#', 'A', 'B']);
});

test('accordi: spelling teorico', () => {
  assert.deepEqual(chord('A', 'dom7'), ['A', 'C#', 'E', 'G']);
  assert.deepEqual(chord('C', 'maj7'), ['C', 'E', 'G', 'B']);
  assert.deepEqual(chord('F#', 'maj7'), ['F#', 'A#', 'C#', 'E#']);
  assert.deepEqual(chord('B', 'm7b5'), ['B', 'D', 'F', 'A']);
  assert.deepEqual(chord('D', 'min7'), ['D', 'F', 'A', 'C']);
  assert.deepEqual(chord('Bb', 'dim'), ['Bb', 'Db', 'Fb']);
  assert.deepEqual(chord('Eb', 'maj'), ['Eb', 'G', 'Bb']);
  assert.deepEqual(chord('G#', 'dim'), ['G#', 'B', 'D']);
});

test('fondamentale degli accordi: niente doppie alterazioni', () => {
  for (const q of Object.keys(T.CHORDS)) {
    for (let pc = 0; pc < 12; pc++) {
      const r = T.chordRootFor(pc, q);
      assert.equal(T.pitchClass(r), pc);
      const ch = chord(r, q);
      assert.ok(!ch.some(n => /##|bb/.test(n)), `${r}${q}: ${ch}`);
    }
  }
  assert.equal(T.chordRootFor(3, 'dim'), 'D#');
  assert.equal(T.chordRootFor(10, 'dom7'), 'Bb');
});

test('intervalli', () => {
  assert.equal(T.transpose('A', '3'), 'C#');
  assert.equal(T.transpose('F', '4'), 'Bb');
  assert.equal(T.transpose('B', '#4'), 'E#');
  assert.equal(T.transpose('C', 'b5'), 'Gb');
  assert.equal(T.transpose('E', '8'), 'E');
  assert.equal(T.intervalBetween('C', 'E'), '3');
  assert.equal(T.intervalBetween('E', 'C'), 'b6');
  assert.equal(T.intervalBetween('C', 'F#'), '#4');
  assert.equal(T.TRAIN_INTERVALS.length, 12);
  assert.deepEqual(T.TRAIN_INTERVALS.map(x => x.semis), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  for (const iv of T.TRAIN_INTERVALS) for (const c of iv.codes) assert.equal(T.INTERVALS[c].semis, iv.semis);
});

test('gradi della tonalità: triadi diatoniche', () => {
  const g = T.diatonicTriads('G');
  assert.deepEqual(g.map(t => t.root), ['G', 'A', 'B', 'C', 'D', 'E', 'F#']);
  assert.deepEqual(g.map(t => t.quality), ['maj', 'min', 'min', 'maj', 'maj', 'min', 'dim']);
  for (const k of T.MAJOR_KEYS) assert.deepEqual(T.diatonicTriads(k).map(t => t.quality), ['maj', 'min', 'min', 'maj', 'maj', 'min', 'dim'], k);
  assert.deepEqual(T.diatonicTriads('D')[1].notes, ['E', 'G', 'B']);
  assert.deepEqual(T.diatonicTriads('F#')[6].notes, ['E#', 'G#', 'B']);
});

test('notazione italiana', () => {
  assert.equal(T.formatNote('F#', 'it'), 'Fa#');
  assert.equal(T.formatNote('Bb', 'it'), 'Sib');
  assert.equal(T.formatNote('E#', 'it'), 'Mi#');
  assert.equal(T.formatNote('G', 'anglo'), 'G');
});

test('pulsanti delle 12 note', () => {
  assert.equal(T.NOTE_BUTTONS.length, 12);
  for (const b of T.NOTE_BUTTONS) for (const n of b.names) assert.equal(T.pitchClass(n), b.pc);
});
