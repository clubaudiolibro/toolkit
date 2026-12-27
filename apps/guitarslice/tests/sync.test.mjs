import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../js/sync.js';

test('indirizzi di YouTube', () => {
  for (const t of ['dQw4w9WgXcQ', 'https://youtu.be/dQw4w9WgXcQ?si=x', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=30s',
    'youtube.com/shorts/dQw4w9WgXcQ', 'https://m.youtube.com/watch?v=dQw4w9WgXcQ', 'https://music.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://www.youtube.com/live/dQw4w9WgXcQ']) assert.equal(S.idVideo(t), 'dQw4w9WgXcQ', t);
  for (const t of ['', 'ciao', 'https://vimeo.com/12345678901', 'https://youtube.com/watch?v=corto', 'https://youtube.com.evil.it/watch?v=dQw4w9WgXcQ'])
    assert.equal(S.idVideo(t), null, t);
});

// quattro battute da 2 s, la seconda coppia ripetuta
const passi = [[0, 0], [1, 0], [0, 1], [1, 1], [2, 0]].map(([b, o], i) => ({ b, o, t: i * 2000, volte: b < 2 ? 2 : 1 }));
const ms = r => r.map(x => x.ms);

test('senza punti vale il tempo scritto; con uno è uno spostamento', () => {
  assert.deepEqual(ms(S.completa([], passi)), [0, 2000, 4000, 6000, 8000]);
  assert.deepEqual(ms(S.completa([{ b: 0, o: 0, ms: 5000 }], passi)), [5000, 7000, 9000, 11000, 13000]);
  assert.deepEqual(ms(S.completa([{ b: 1, o: 1, ms: 10000 }], passi)), [4000, 6000, 8000, 10000, 12000]);
});
test('con due punti si interpola, e oltre si continua allo stesso passo', () => {
  const p = [{ b: 0, o: 0, ms: 1000 }, { b: 0, o: 1, ms: 7000 }];
  assert.deepEqual(ms(S.completa(p, passi)), [1000, 4000, 7000, 10000, 13000]);
});
test('punti fuori ordine ignorati, istanti sempre crescenti e mai negativi', () => {
  assert.deepEqual(ms(S.completa([{ b: 0, o: 0, ms: 5000 }, { b: 1, o: 0, ms: 3000 }], passi)), [5000, 7000, 9000, 11000, 13000]);
  const r = ms(S.completa([{ b: 2, o: 0, ms: 1000 }], passi));
  assert.ok(r.every((x, i) => x >= 0 && (!i || x > r[i - 1])), String(r));
});
test('aggiungere, togliere e spostare punti', () => {
  let p = S.conPunto([], passi[2], 900.4);
  p = S.conPunto(p, passi[0], 100);
  p = S.conPunto(p, passi[2], 950);
  assert.deepEqual(p, [{ b: 0, o: 0, ms: 100 }, { b: 0, o: 1, ms: 950 }]);
  assert.deepEqual(S.spostaTutti(p, -500).map(x => x.ms), [0, 450]);
  assert.equal(S.senzaPunto(p, passi[0]).length, 1);
  assert.equal(S.istante(83456), '1:23.46');
  assert.equal(S.nomePassaggio(passi[2]), 'Battuta 1 · 2ª volta');
});
test('velocità disponibili del video', () => {
  const v = [25, 50, 75, 100, 125, 150, 175, 200];
  assert.equal(S.piuVicina(v, 95), 100);
  assert.equal(S.vicinaNelVerso(v, 100, -1), 75);
  assert.equal(S.vicinaNelVerso(v, 200, 1), 200);
  assert.deepEqual(S.scalaProgressiva(v, 60, 100), [75, 100]);
  assert.deepEqual(S.scalaProgressiva(v, 100, 50), [100, 75, 50]);
  assert.deepEqual(S.scalaProgressiva(v, 80, 95), [75]);
});
