import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scalePosition, scaleOnNeck, upDown, positionLabel, TRAIN_SCALES } from '../../js/trainer/engine/neck.js';
import { scaleNotes, pitchClass, STRINGS } from '../../js/trainer/engine/theory.js';

const shape = list => {
  const by = {};
  for (const p of list) (by[p.string] ||= []).push(p.fret);
  return [6, 5, 4, 3, 2, 1].map(s => (by[s] || []).join(' '));
};

test('pentatonica minore di A: i 5 box standard', () => {
  assert.deepEqual(shape(scalePosition('pentaMinor', 'A', 1)), ['5 8', '5 7', '5 7', '5 7', '5 8', '5 8']);
  assert.deepEqual(shape(scalePosition('pentaMinor', 'A', 2)), ['8 10', '7 10', '7 10', '7 9', '8 10', '8 10']);
  assert.deepEqual(shape(scalePosition('pentaMinor', 'A', 3)), ['10 12', '10 12', '10 12', '9 12', '10 13', '10 12']);
  assert.deepEqual(shape(scalePosition('pentaMinor', 'A', 4)), ['0 3', '0 3', '0 2', '0 2', '1 3', '0 3']);
  assert.deepEqual(shape(scalePosition('pentaMinor', 'A', 5)), ['3 5', '3 5', '2 5', '2 5', '3 5', '3 5']);
});

test('blues di A, box 1: con le blue note', () => {
  assert.deepEqual(shape(scalePosition('blues', 'A', 1)), ['5 8', '5 6 7', '5 7', '5 7 8', '5 8', '5 8']);
});

test('pentatonica maggiore di G: posizione 1 con la tonica grave sulla 6a corda', () => {
  const p = scalePosition('pentaMajor', 'G', 1);
  assert.equal(p[0].note, 'G'); assert.equal(p[0].string, 6); assert.equal(p[0].fret, 3);
});

test('scala maggiore di G: posizioni CAGED', () => {
  assert.deepEqual(shape(scalePosition('major', 'G', 1)), ['3 5', '2 3 5', '2 4 5', '2 4 5', '3 5', '2 3 5']);
  assert.deepEqual(shape(scalePosition('major', 'G', 3)), ['7 8 10', '7 9 10', '7 9 10', '7 9', '7 8 10', '7 8 10']);
  assert.match(positionLabel('major', 1), /forma E/);
});

test('nomi delle 5 posizioni delle pentatoniche: E, D, C, A, G shape', () => {
  for (const sc of ['pentaMinor', 'pentaMajor', 'blues']) {
    assert.deepEqual([1, 2, 3, 4, 5].map(k => positionLabel(sc, k)), ['E shape', 'D shape', 'C shape', 'A shape', 'G shape']);
  }
});

test('minore naturale di A, posizione 1 (forma Em)', () => {
  assert.deepEqual(shape(scalePosition('minor', 'A', 1)), ['5 7 8', '5 7 8', '5 7', '4 5 7', '5 6 8', '5 7 8']);
});

test('ogni posizione: note giuste, ognuna una volta, in ordine, senza buchi', () => {
  for (const scale of Object.keys(TRAIN_SCALES)) {
    for (const root of ['C', 'G', 'D', 'A', 'E', 'F', 'Bb', 'Eb', 'F#', 'Db', 'Ab', 'B']) {
      const pcs = scaleNotes(root, scale).map(x => pitchClass(x.note));
      for (let k = 1; k <= 5; k++) {
        const p = scalePosition(scale, root, k);
        const label = `${scale} ${root} ${k}`;
        assert.ok(p.every(x => x.fret >= 0 && x.fret <= 17), label + ' tasti');
        assert.ok(p.every(x => STRINGS[x.string] + x.fret === x.midi), label + ' midi');
        assert.ok(p.every(x => pcs.includes(pitchClass(x.note)) && pitchClass(x.note) === x.midi % 12), label + ' note');
        const midis = p.map(x => x.midi);
        assert.equal(new Set(midis).size, midis.length, label + ' doppioni');
        for (let i = 1; i < midis.length; i++) assert.ok(midis[i] > midis[i - 1], label + ' ordine');
        // nessuna nota della scala manca tra la più grave e la più acuta
        for (let m = midis[0]; m <= midis[midis.length - 1]; m++) if (pcs.includes(m % 12)) assert.ok(midis.includes(m), `${label} manca ${m}`);
        const [lo, hi] = [Math.min(...p.map(x => x.fret)), Math.max(...p.map(x => x.fret))];
        assert.ok(hi - lo <= 5, label + ' troppo larga');
      }
    }
  }
});

test('tutto il manico e sequenza salita/discesa', () => {
  const all = scaleOnNeck('pentaMinor', 'A', 0, 12);
  assert.ok(all.every(p => p.fret <= 12));
  const seq = upDown(scalePosition('pentaMinor', 'A', 1));
  assert.equal(seq.length, 12 + 10);
  assert.equal(seq[0].midi, seq.reduce((m, p) => Math.min(m, p.midi), 99));
  assert.equal(seq[11].midi, 72);
});
