import assert from 'node:assert/strict';
import { SONGS } from '../../js/trainer/engine/songs.js';
import { parseBars, parseSong, tonicsFor, buildTune, barStart, zoneMap, zoneOk, judgeTap, judgeHeard, heardAdvance, playCounts, pickLeast, byPlays } from '../../js/trainer/engine/melody.js';
import { mod, pitchClass, STRINGS } from '../../js/trainer/engine/theory.js';

assert.equal(SONGS.length, 50);
assert.equal(new Set(SONGS.map(s => s.id)).size, 50);
assert.equal(new Set(SONGS.map(s => s.title)).size, 50);
for (const s of SONGS) {
  const sums = parseBars(s).map(b => b.reduce((t, x) => t + x.dur, 0));
  sums.forEach((d, i) => { const edge = i === 0 || i === sums.length - 1; assert.ok(edge ? d <= s.bar : d === s.bar, `${s.id}: battuta ${i + 1} di ${d} tempi su ${s.bar}`); });
  // ogni zona da 4 tasti in su: il brano ci sta e TUTTE le note sono nella zona, col nome giusto
  for (let a = 0; a <= 12; a++) for (let b = a + 3; b <= 15; b++) for (const keys of ['easy', 'all']) {
    const ts = tonicsFor(s, a, b, keys), z = zoneMap(a, b);
    assert.ok(ts.length, `${s.id} non sta nei tasti ${a}–${b}`);
    for (const t of ts) for (const n of buildTune(s, t).notes) { assert.ok(z.has(n.midi)); assert.equal(pitchClass(n.name), mod(n.midi, 12), s.id); }
  }
}
assert.equal(zoneOk(8, 10), false); assert.equal(zoneOk(7, 10), true);
const fra = SONGS[0];
assert.deepEqual(buildTune(fra, 60).notes.slice(0, 7).map(n => n.name), ['C', 'D', 'E', 'C', 'C', 'D', 'E']);
assert.equal(parseSong(SONGS[1]).pickup, 1);
assert.equal(judgeTap({ from: 5, to: 8, want: STRINGS[6] + 5, string: 6, fret: 5 }), 'ok');
assert.equal(judgeTap({ from: 5, to: 8, want: STRINGS[5], string: 5, fret: 0 }), 'out');
assert.equal(judgeHeard({ midi: 60, want: 62, prev: 60 }), 'ring');
assert.equal(judgeHeard({ midi: 60, want: 60, prev: 60 }), 'ok');
assert.equal(judgeHeard({ midi: 72, want: 60 }), 'octave');
assert.equal(judgeHeard({ midi: 61, want: 60 }), 'wrong');
const seq = [60, 60, 67, 67, 67, 69].map(midi => ({ midi }));
assert.equal(heardAdvance(seq, 0, 60), 1);
assert.equal(heardAdvance(seq, 1, 60, 60), 1);
assert.equal(heardAdvance(seq, 1, 67, 60), 2, 'ripetizione non distinta');
assert.equal(heardAdvance(seq, 3, 69, 67), 3);
assert.equal(heardAdvance(seq, 2, 69, 60), 0, 'una nota diversa saltata resta un errore');
assert.equal(heardAdvance(seq, 0, 67), 0);
const fn = parseSong(fra).notes;                  // 1 2 3 1 | 1 2 3 1 | 3 4 5- …
assert.deepEqual([0, 1, 3, 4, 5, 8, 9].map(i => barStart(fn, i, 4)), [0, 0, 0, 0, 4, 4, 8]);
const au = parseSong(SONGS[1]).notes;             // levare: 5 5 | 6 5 1 | 7 …
assert.deepEqual([1, 2, 3, 5, 6].map(i => barStart(au, i, 3, 2)), [0, 0, 2, 2, 5]);
const c = playCounts([{ config: 'saints', metriche: { accuracy: .5 }, creata_il: '2026-01-01' }, { config: 'saints', metriche: { accuracy: .8 }, creata_il: '2026-01-02' }, { config: 'boh' }]);
assert.deepEqual(c.saints, { n: 2, best: .8, last: '2026-01-02' });
assert.equal(byPlays(c)[49].id, 'saints');
for (let i = 0; i < 20; i++) assert.notEqual(pickLeast(SONGS, c).id, 'saints');
assert.equal(pickLeast([SONGS[0]], c, SONGS[0].id).id, SONGS[0].id);
console.log('melody: ok');
