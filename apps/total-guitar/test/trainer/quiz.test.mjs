// Esercizi: domande generate, risposte attese e controllo delle risposte.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as Q from '../../js/trainer/engine/quiz.js';
import * as L from '../../js/trainer/engine/leitner.js';
import * as W from '../../js/trainer/engine/weak.js';
import * as S from '../../js/trainer/engine/stats.js';
import { pitchClass, STRINGS, transpose, chordNotes, CHORDS, INTERVALS, trainInterval } from '../../js/trainer/engine/theory.js';

function rng(seed = 1) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647); }

test('controllo delle risposte: spelling e classi di nota', () => {
  assert.deepEqual(Q.check({ type: 'note', note: 'E#' }, 'E#'), { ok: true, nearly: false });
  assert.deepEqual(Q.check({ type: 'note', note: 'E#' }, 'F'), { ok: false, nearly: true });
  assert.equal(Q.check({ type: 'seq', notes: ['C', 'D'] }, ['D', 'C']).ok, false);
  assert.equal(Q.check({ type: 'set', notes: ['F#', 'C#'] }, ['C#', 'F#']).ok, true);
  assert.equal(Q.check({ type: 'set', notes: [] }, []).ok, true);
  assert.equal(Q.check({ type: 'pcs', notes: ['A', 'C#', 'E', 'G'] }, [7, 9, 1, 4]).ok, true);
  assert.equal(Q.check({ type: 'pcs', notes: ['A', 'C#', 'E', 'G'] }, [9, 1, 4]).ok, false);
  assert.equal(Q.check({ type: 'chord', root: 'E', quality: 'min' }, { root: 'E', quality: 'min' }).ok, true);
  assert.equal(Q.check({ type: 'chord', root: 'E', quality: 'min' }, { root: 'E', quality: 'maj' }).ok, false);
});

test('scale maggiori a memoria: tutte le carte hanno una risposta coerente', () => {
  const deck = Q.majorDeck();
  assert.equal(deck.length, 12 * 9);
  for (const id of deck) {
    const c = Q.majorCard(id);
    assert.ok(c.prompt && c.explain, id);
    if (c.answer.notes) c.answer.notes.forEach(n => assert.ok(pitchClass(n) != null, id));
  }
  assert.equal(Q.majorCard('deg:E:3').answer.note, 'G#');
  assert.deepEqual(Q.majorCard('sig:A').answer.notes, ['F#', 'C#', 'G#']);
  assert.deepEqual(Q.majorCard('sig:C').answer.notes, []);
  assert.deepEqual(Q.majorCard('spell:Bb').answer.notes, ['Bb', 'C', 'D', 'Eb', 'F', 'G', 'A']);
  assert.match(Q.majorCard('seventh:G').prompt, /\{F#\}/);
  assert.equal(Q.majorCard('seventh:F#').answer.note, 'F#');
  assert.match(Q.majorCard('seventh:F#').prompt, /\{E#\}/);
});

test('scale maggiori: si parte da C G D A E F e si aggiunge una tonalità alla volta', () => {
  assert.deepEqual(Q.openKeys({}), ['C', 'G', 'D', 'A', 'E', 'F']);
  const states = {};
  for (const id of Q.majorDeck()) if (['C', 'G', 'D', 'A', 'E', 'F'].includes(Q.cardKey(id))) states[id] = { level: 3, next: 0 };
  assert.deepEqual(Q.openKeys(states), ['C', 'G', 'D', 'A', 'E', 'F', 'Bb']);
  assert.equal(Q.openKeys({}, true).length, 12);
});

test('Leitner a 5 livelli', () => {
  let c = L.answer(null, true, 1);
  assert.deepEqual(c, { level: 1, next: 2 });
  c = L.answer(c, true, 2); assert.deepEqual(c, { level: 2, next: 4 });
  c = L.answer(c, true, 4); c = L.answer(c, true, 8); c = L.answer(c, true, 16); c = L.answer(c, true, 32);
  assert.equal(c.level, 5);
  assert.equal(L.answer(c, false, 40).level, 1);
  const ids = ['a', 'b', 'c', 'd'];
  const st = { a: { level: 1, next: 1 }, b: { level: 5, next: 99 }, c: { level: 2, next: 1 } };
  const picked = L.pickCards(ids, st, 1, 3, rng(2));
  assert.deepEqual([...picked].sort(), ['a', 'c', 'd']);
  assert.equal(L.mastered(ids, st), 0.25);
});

test('intervalli per nome: la risposta è sempre teoricamente giusta', () => {
  const ids = ['b2', '2', 'b3', '3', '4', 'tt', '5', 'b6', '6', 'b7', '7', '8'];
  const r = rng(5);
  for (let i = 0; i < 400; i++) {
    const q = Q.intervalNameQuestion(ids, r);
    const [a, b] = [...q.prompt.matchAll(/\{([^}]+)\}/g)].map(m => m[1]);
    const iv = trainInterval(q.iv);
    if (q.kind === 'name') {
      assert.ok(iv.codes.includes(Q.intervalBetween(a, b)) || (q.iv === '8' && a === b), q.prompt);
      assert.equal(q.answer.correct, q.iv);
    } else {
      assert.ok(iv.codes.some(c => transpose(a, c) === q.answer.note), q.prompt + ' ' + q.answer.note);
      assert.ok(!/##|bb/.test(q.answer.note));
    }
  }
  const subset = Q.intervalNameQuestion(['3', '5', '8'], r);
  assert.ok(['3', '5', '8'].includes(subset.iv));
});

test('intervalli sul manico: le posizioni giuste hanno l\'altezza esatta, su corde vicine', () => {
  const r = rng(9);
  for (let i = 0; i < 300; i++) {
    const q = Q.intervalFretQuestion(['3', '5', '8', 'b7', 'tt'], 12, r);
    const want = STRINGS[q.root.s] + q.root.f + trainInterval(q.iv).semis;
    assert.ok(q.targets.length > 0);
    for (const t of q.targets) {
      assert.equal(STRINGS[t.s] + t.f, want);
      assert.ok(q.root.s - t.s >= 0 && q.root.s - t.s <= 2 && t.f <= 12 && t.f >= 0);
    }
  }
});

test('accordi a orecchio: livelli e note', () => {
  assert.deepEqual(Q.EAR_LEVELS[1], ['maj', 'min']);
  assert.deepEqual(Q.EAR_LEVELS[2], ['maj', 'min', 'dom7']);
  assert.equal(Q.EAR_LEVELS[3].length, 5);
  const r = rng(4);
  for (let i = 0; i < 100; i++) {
    const q = Q.earChordQuestion(3, r);
    const rel = q.notes.slice(1).map(n => n - q.notes[0] - 12);
    const want = CHORDS[q.type].formula.map(c => INTERVALS[c].semis);
    assert.deepEqual(rel, want);
  }
});

test('costruisci l\'accordo: spelling corretto nella correzione', () => {
  const r = rng(6);
  for (let i = 0; i < 300; i++) {
    const q = Q.buildChordQuestion('sevenths', r);
    assert.ok(!q.answer.notes.some(n => /##|bb/.test(n)), q.prompt);
    assert.equal(q.answer.notes.length, CHORDS[q.quality].formula.length);
  }
  for (let i = 0; i < 50; i++) assert.ok(Q.BUILD_LEVELS.triads.includes(Q.buildChordQuestion('triads', r).quality));
});

test('gradi della tonalità', () => {
  const r = rng(8);
  const seen = new Set();
  for (let i = 0; i < 300; i++) {
    const q = Q.degreeQuestion(Q.START_KEYS, r);
    seen.add(q.kind);
    assert.ok(q.prompt && q.explain);
  }
  assert.deepEqual([...seen].sort(), ['blues', 'chord', 'pair']);
  // risposte note: blues in A = A D E; ii di D = Em; vii di G = F#dim
  for (let i = 0; i < 400; i++) {
    const q = Q.degreeQuestion(['A'], r);
    if (q.kind === 'blues') assert.deepEqual(q.answer.notes, ['A', 'D', 'E']);
  }
  for (let i = 0; i < 400; i++) {
    const q = Q.degreeQuestion(['D'], r);
    if (q.kind === 'chord' && /sul 2°/.test(q.prompt)) assert.deepEqual(q.answer, { type: 'chord', root: 'E', quality: 'min' });
    if (q.kind === 'chord' && /sul 7°/.test(q.prompt)) assert.deepEqual(q.answer, { type: 'chord', root: 'C#', quality: 'dim' });
  }
});

test('trova la nota: tutte le risposte valide sulla corda', () => {
  const r = rng(12);
  const c = Q.candidates([4], 0, 12);
  for (let i = 0; i < 100; i++) {
    const q = Q.findNoteQuestion(c, new Map(), 0, 12, null, r);
    assert.equal(q.target.s, 4);
    assert.ok(q.valid.every(v => v.s === 4 && (STRINGS[4] + v.f) % 12 === q.pc));
    assert.ok(q.valid.some(v => v.f === q.target.f));
    assert.equal(pitchClass(q.note), q.pc);
  }
});

test('trova la nota: mai la stessa nota (o enarmonica) due volte di fila, anche su corde diverse', () => {
  const r = rng(7);
  const c = Q.candidates([1, 2, 3, 4, 5, 6], 0, 12);
  let last = null, prevPc = null;
  for (let i = 0; i < 500; i++) {
    const q = Q.findNoteQuestion(c, new Map(), 0, 12, last, r);
    if (prevPc != null) assert.notEqual(q.pc, prevPc);
    last = q.target; prevPc = q.pc;
  }
});

test('punti deboli: errori e lentezza pesano di più', () => {
  const att = [];
  for (let i = 0; i < 8; i++) {
    att.push({ s: 6, f: 1, ok: false, ms: 0 });       // sbagliata sempre
    att.push({ s: 6, f: 3, ok: true, ms: 1500 });     // giusta e veloce
    att.push({ s: 5, f: 7, ok: true, ms: 6000 });     // giusta ma lenta
    att.push({ s: 4, f: 2, ok: true, ms: 1500 });
  }
  const { byPos } = W.positionStats(att);
  const w = k => W.weight(byPos.get(k));
  assert.ok(w('6-1') > w('5-7') && w('5-7') > w('6-3'));
  assert.equal(W.heat(byPos.get('6-1')), 'weak');
  assert.equal(W.heat(byPos.get('6-3')), 'good');
  assert.equal(W.heat(undefined), 'none');
  // la posizione debole esce più spesso
  const r = rng(13);
  const cands = [{ s: 6, f: 1 }, { s: 6, f: 3 }, { s: 4, f: 2 }];
  const n = { '6-1': 0, '6-3': 0, '4-2': 0 };
  for (let i = 0; i < 3000; i++) { const p = W.pickWeighted(cands, byPos, null, r); n[W.key(p.s, p.f)]++; }
  assert.ok(n['6-1'] > 2 * n['6-3']);
});

test('record e storico', () => {
  const mk = (t, acc, ms, total = 20) => ({ esercizio: 'che-nota', creata_il: t, metriche: { total, correct: Math.round(acc * total), accuracy: acc, avgMs: ms } });
  const list = [mk('2026-01-01', 0.8, 3000), mk('2026-01-02', 0.95, 2500), mk('2026-01-03', 0.9, 1800), mk('2026-01-04', 1, 900, 5)];
  const r = S.quizRecord(list);
  assert.equal(r.bestAcc.accuracy, 0.95);                  // la sessione da 5 domande non conta
  assert.equal(r.bestFast.avgMs, 1800);
  const bpm = S.bpmRecords([
    { config: 'pentaMinor|1|8', metriche: { bpm: 90 } }, { config: 'pentaMinor|1|8', metriche: { bpm: 100 } },
    { config: 'major|2|4', metriche: { bpm: 70 } }]);
  assert.equal(bpm['pentaMinor|1|8'].bpm, 100);
  assert.deepEqual(S.quizMetrics([{ ok: true, ms: 1000 }, { ok: false, ms: 3000 }]), { total: 2, correct: 1, accuracy: 0.5, avgMs: 2000 });
  const conf = S.confusions([{ dettagli: [{ type: 'maj7', answer: 'dom7', ok: false }, { type: 'maj7', answer: 'maj7', ok: true }] }]);
  assert.deepEqual(conf, { maj7: { dom7: 1 } });
});

test('controllo per classe di nota (12 box A … G#/Ab): conta il suono, non lo spelling', () => {
  const sc = Q.majorCard('spell:F#');                                   // F# G# A# B C# D# E#
  assert.deepEqual(sc.answer.notes.map(pitchClass), [6, 8, 10, 11, 1, 3, 5]);
  assert.ok(Q.checkByPitchClass(sc.answer, [6, 8, 10, 11, 1, 3, 5]).ok);   // E# = F (5)
  assert.ok(!Q.checkByPitchClass(sc.answer, [6, 8, 10, 11, 1, 3, 4]).ok);
  assert.ok(!Q.checkByPitchClass(sc.answer, [6, 8, 10]).ok);
  const deg = Q.majorCard('deg:Gb:4');                                 // Cb = B (11)
  assert.ok(Q.checkByPitchClass(deg.answer, 11).ok);
  assert.ok(!Q.checkByPitchClass(deg.answer, 0).ok);
  const sig = Q.majorCard('sig:D');                                    // F# C#, in qualsiasi ordine
  assert.ok(Q.checkByPitchClass(sig.answer, [1, 6]).ok);
  assert.ok(!Q.checkByPitchClass(sig.answer, [6]).ok);
  assert.ok(Q.checkByPitchClass(Q.majorCard('sig:C').answer, []).ok);  // nessuna alterazione
});

test('tempo medio a decimi di secondo', () => {
  assert.equal(S.quizMetrics([{ ok: true, ms: 1234 }, { ok: true, ms: 1300 }]).avgMs, 1300);   // 1267 → 1,3 s
  assert.equal(S.quizMetrics([{ ok: true, ms: 20 }]).avgMs, 100);
  assert.equal(S.quizMetrics([{ ok: true, ms: 0 }]).avgMs, 0);
});
