import test from 'node:test';
import assert from 'node:assert/strict';
import * as alphaTab from '../vendor/alphatab/alphaTab.min.mjs';
import { ritaglia, ritornelli } from '../js/ritaglio.js';

const tex = t => { const i = new alphaTab.importer.AlphaTexImporter(); i.initFromString(t, new alphaTab.Settings()); return i.readScore(); };
const brano = () => tex(`\\title "Prova" \\tempo 100
\\track "Chitarra" \\staff {tabs} \\tuning (e4 b3 g3 d3 a2 d2) \\capo 2
\\ts (4 4) \\ks D :4 0.6 2.6 3.6 5.6 |
\\tempo 140 \\ts (3 4) :4 0.5 2.5 3.5 |
:2 2.4{d} |
:4 -.4 0.3 2.3 |
\\ro :4 1.2 3.2 5.2 |
\\rc 2 :4 0.1 3.1 5.1 |
:2 7.1{d}`);

test('una fetta in mezzo eredita velocità, metro, tonalità, accordatura e capotasto', () => {
  const s = brano();
  const r = ritaglia(alphaTab, s, 2, 3, 'Fetta');
  assert.deepEqual(r.avvisi, []);
  assert.equal(r.score.masterBars.length, 2);
  assert.equal(r.score.title, 'Fetta');
  assert.equal(Math.round(r.score.tempo), 140);
  assert.equal(r.score.masterBars[0].timeSignatureNumerator, 3);
  const rigo = r.score.tracks[0].staves[0];
  assert.equal(rigo.capo, 2);
  assert.deepEqual([...rigo.tuning], [...s.tracks[0].staves[0].tuning]);
  assert.equal(rigo.bars[0].keySignature, s.tracks[0].staves[0].bars[2].keySignature);
  assert.deepEqual(rigo.bars[1].voices[0].beats.map(b => b.notes[0].fret), [2, 0, 2]);
});

test('una nota legata al taglio diventa una nota normale, con il suo tasto', () => {
  const r = ritaglia(alphaTab, brano(), 3, 3, 'Legata');
  const nota = r.score.tracks[0].staves[0].bars[0].voices[0].beats[0].notes[0];
  assert.equal(nota.isTieDestination, false);
  assert.equal(nota.fret, 2);
  assert.deepEqual(r.avvisi, []);
});

test('il ritornello intero resta, quello tagliato a metà si toglie con un avviso', () => {
  const intero = ritaglia(alphaTab, brano(), 4, 6, 'Intero');
  assert.equal(intero.score.masterBars[0].isRepeatStart, true);
  assert.equal(intero.score.masterBars[1].repeatCount, 2);
  const meta = ritaglia(alphaTab, brano(), 5, 6, 'Metà');
  assert.equal(meta.score.masterBars[0].repeatCount, 0);
  assert.match(meta.avvisi.join(' '), /ritornelli/);
});

test('gruppi di ritornello, con finali alternativi', () => {
  const b = (x = {}) => ({ isrepeatstart: false, repeatcount: 0, alternateendings: 0, ...x });
  assert.deepEqual(ritornelli([b({ isrepeatstart: true }), b(), b({ alternateendings: 1, repeatcount: 2 }), b({ alternateendings: 2 }), b()]), [[0, 3]]);
  assert.deepEqual(ritornelli([b(), b({ repeatcount: 2 }), b({ isrepeatstart: true })]), [[0, 1], [2, 3]]);
});

test('hammer-on e slide verso una battuta esclusa: tolti, con un solo avviso', () => {
  const s = tex(`\\tempo 90 \\track "G" \\staff {tabs} :2 5.3 7.3{h} | 9.3 5.2{sl} | 7.2 5.1`);
  for (const [da, a] of [[0, 0], [1, 1]]) {
    const r = ritaglia(alphaTab, s, da, a, 'x');
    assert.equal(r.avvisi.length, 1, r.avvisi.join(' '));
    assert.match(r.avvisi[0], /hammer-on/);
  }
  assert.deepEqual(ritaglia(alphaTab, s, 0, 2, 'x').avvisi, []);
});
