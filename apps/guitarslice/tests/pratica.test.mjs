import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../js/pratica.js';

// battute 0 1 2 (finale 1) · 0 1 3 (finale 2) · 4
const passaggi = [0, 1, 2, 0, 1, 3, 4].map((indice, n) => ({ indice, start: n * 100 }));

test('loop fra due note, in qualunque ordine', () => {
  const x = { b: 2, t: 10, f: 20 }, y = { b: 1, t: 40, f: 50 };
  assert.deepEqual(P.loopTra(x, y), { da: { b: 1, t: 40 }, a: { b: 2, f: 20 } });
  assert.deepEqual(P.loopTra({ b: 1, t: 50, f: 75 }, { b: 1, t: 0, f: 25 }), { da: { b: 1, t: 0 }, a: { b: 1, f: 75 } });
});
test('loop con ritornello: il passaggio più vicino', () => {
  const l = { da: { b: 1, t: 0 }, a: { b: 1, f: 100 } };
  assert.deepEqual(P.intervalloTick(l, passaggi, 0), { startTick: 100, endTick: 200 });
  assert.deepEqual(P.intervalloTick(l, passaggi, 390), { startTick: 400, endTick: 500 });
});
test('loop a cavallo del ritornello', () => {
  assert.deepEqual(P.intervalloTick({ da: { b: 1, t: 0 }, a: { b: 3, f: 100 } }, passaggi, 0), { startTick: 100, endTick: 600 });
  // il finale 1 viene prima del secondo passaggio della battuta 1: si riparte dal primo
  assert.deepEqual(P.intervalloTick({ da: { b: 1, t: 0 }, a: { b: 2, f: 100 } }, passaggi, 400), { startTick: 100, endTick: 300 });
});
test('velocità progressiva', () => {
  const p = { da: 60, a: 72, passo: 5, ripetizioni: 2 };
  assert.deepEqual([0, 1, 2, 3, 4, 6, 8].map(g => P.velocitaProgressiva(p, g)), [60, 60, 65, 65, 70, 72, 72]);
  assert.equal(P.velocitaProgressiva({ da: 100, a: 90, passo: 5, ripetizioni: 1 }, 5), 90);
});
test('memoria: valori mancanti o rotti tornano a quelli di partenza', () => {
  const base = { velocita: 100, traccia: 0, zoom: 1.2, vista: 'pagina', pentagramma: false, segui: true, volume: 100 };
  const vuoto = P.ripristina(null, base, { tracce: 2, battute: 10 });
  assert.equal(vuoto.velocita, 100);
  assert.equal(vuoto.loop, null);
  assert.equal(vuoto.mixer.length, 2);
  const r = P.ripristina({ velocita: 999, traccia: 7, loop: { da: { b: 3, t: 0 }, a: { b: 20, f: 1 } }, mixer: [{ v: 40, m: true }] }, base, { tracce: 2, battute: 10 });
  assert.equal(r.velocita, 200);
  assert.equal(r.traccia, 0);
  assert.equal(r.loop, null);
  assert.deepEqual(r.mixer[0], { v: 40, m: true, s: false });
});
test('una parte suona anche i ritornelli al suo interno', () => {
  assert.deepEqual(P.trattoParte(0, 3, passaggi, 100), { startTick: 0, endTick: 600 });
  assert.deepEqual(P.trattoParte(0, 1, passaggi, 100), { startTick: 0, endTick: 200 });
  const semplice = [0, 1, 2, 1, 2, 3].map((indice, n) => ({ indice, start: n * 100 }));
  assert.deepEqual(P.trattoParte(1, 2, semplice, 100), { startTick: 100, endTick: 500 });
  assert.equal(P.trattoParte(9, 9, semplice, 100), null);
});
