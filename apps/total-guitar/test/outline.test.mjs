import assert from 'node:assert/strict';
import { parseOutline, toOutline, ESEMPIO, keyOf } from '../js/outline.js';

const r = parseOutline(ESEMPIO);
assert.deepEqual(r.errors, []);
assert.deepEqual(r.paths.map((p) => p.nome), ['Improvvisare con il CAGED', 'Canzoni']);
assert.equal(r.paths[0].descrizione, 'Muoversi su tutto il manico con le cinque forme.');
assert.deepEqual(r.paths[0].esercizi, ['studio delle forme', 'posizione delle note']);
const forme = r.esercizi.find((e) => e.key === 'studio delle forme');
assert.equal(forme.tasks.length, 3);
assert.deepEqual(forme.links, [{ url: 'https://www.youtube.com/watch?v=xxxxxxxxxxx', etichetta: 'Lezione sulle forme' }]);
assert.equal(r.esercizi.find((e) => e.key === 'posizione delle note').note, '10 minuti al giorno, una corda alla volta');
const wish = r.esercizi.find((e) => e.titolo === 'Wish You Were Here');
assert.deepEqual(wish.tasks.map((t) => t.titolo), ['Impara la canzone', 'Registrati', 'Carica su YouTube']);
assert.equal(wish.links[0].etichetta, 'Tab');

// stesso esercizio in due Path; task fatti; errori
const r2 = parseOutline('## Senza path\n- a\n# P1\n## Comune\n- [x] fatto\n# P2\n## comune  \n- altro\n- fatto\nhttps://x.it\norfano');
assert.equal(r2.esercizi.length, 2);
assert.deepEqual(r2.paths.map((p) => p.esercizi), [['comune'], ['comune']]);
const comune = r2.esercizi.find((e) => e.key === 'comune');
assert.deepEqual(comune.tasks, [{ titolo: 'fatto', fatto: true }, { titolo: 'altro', fatto: false }]);
assert.deepEqual(comune.links, [{ url: 'https://x.it', etichetta: '' }]);
assert.equal(comune.note, 'orfano');
assert.match(parseOutline('- task senza esercizio').errors[0], /non è sotto un esercizio/);
assert.equal(keyOf('  Due   Spazi '), 'due spazi');

// andata e ritorno
const es = [{ id: 'e1', titolo: 'Studio', note: 'riga 1\nriga 2', collegamenti: [{ tipo: 'url', url: 'https://y.it', etichetta: 'Video' }, { tipo: 'drill', drill: 'scale' }] }];
const txt = toOutline({ paths: [{ id: 'p1', nome: 'P', descrizione: 'desc' }], members: new Map([['p1', es]]), tasksOf: () => [{ titolo: 'T', fatto: true }] });
assert.equal(txt, '# P\ndesc\n\n## Studio\n> riga 1\n> riga 2\nVideo: https://y.it\n- [x] T\n');
const back = parseOutline(txt);
assert.equal(back.esercizi[0].note, 'riga 1\nriga 2');
assert.deepEqual(back.esercizi[0].tasks, [{ titolo: 'T', fatto: true }]);

console.log('outline: ok');
