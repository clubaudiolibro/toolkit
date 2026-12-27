// node --test apps/guitarslice/tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as B from '../js/brani.js';

const c = (id, padre_id, nome, ordine = 0) => ({ id, padre_id, nome, ordine });
const cartelle = [c('a', null, 'Rock'), c('b', 'a', 'Assoli'), c('d', 'b', 'Lenti'), c('e', null, 'Blues')];

test('estensioni accettate', () => {
  for (const e of ['gp', 'gpx', 'gp3', 'gp4', 'gp5']) assert.equal(B.estensione('x.' + e.toUpperCase()), e);
  for (const n of ['x.pdf', 'x.mp3', 'x.png', 'gp', 'x.gp6']) assert.equal(B.estensione(n), null);
});
test('ricerca per titolo e artista senza accenti', () => {
  const t = [{ titolo: 'Città', artista: 'Più' }, { titolo: 'Altro', artista: '' }];
  assert.equal(B.cerca(t, 'citta piu').length, 1);
  assert.equal(B.cerca(t, '').length, 2);
});
test('albero, ramo, percorso', () => {
  assert.deepEqual(B.albero(cartelle).map(v => [v.cartella.id, v.livello]), [['e', 0], ['a', 0], ['b', 1], ['d', 2]]);
  assert.deepEqual(B.ramo(cartelle, 'a'), ['d', 'b', 'a']);
  assert.deepEqual(B.percorso(cartelle, 'd').map(x => x.id), ['a', 'b', 'd']);
});
test('una cartella non si sposta dentro se stessa', () => {
  assert.deepEqual(B.destinazioni(cartelle, 'a').map(v => v.cartella.id), ['e']);
});
test('recenti: solo aperti, dal più nuovo', () => {
  assert.deepEqual(B.recenti([{ id: 1, aperta_il: null }, { id: 2, aperta_il: '2026-01-01' }, { id: 3, aperta_il: '2026-02-01' }]).map(x => x.id), [3, 2]);
});
test('orologio', () => assert.equal(B.orologio(65400), '1:05'));
