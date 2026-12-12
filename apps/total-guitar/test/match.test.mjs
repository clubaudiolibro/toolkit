import assert from 'node:assert/strict';
import { compileFilter, membersOf, cycleTag, tagState } from '../js/match.js';

const tagCat = new Map([['e', 'caged'], ['a', 'caged'], ['lick', 'tipo'], ['riff', 'tipo']]);

// filtro vuoto: nulla
assert.equal(compileFilter({ include: [], exclude: [] }, tagCat)(['e']), false);
// OR nella stessa categoria
const f1 = compileFilter({ include: ['e', 'a'] }, tagCat);
assert.equal(f1(['e']), true);
assert.equal(f1(['a', 'riff']), true);
assert.equal(f1(['riff']), false);
// AND tra categorie
const f2 = compileFilter({ include: ['e', 'lick'] }, tagCat);
assert.equal(f2(['e']), false);
assert.equal(f2(['e', 'lick']), true);
// esclusione
const f3 = compileFilter({ include: ['lick'], exclude: ['riff'] }, tagCat);
assert.equal(f3(['lick']), true);
assert.equal(f3(['lick', 'riff']), false);
// tag inesistenti ignorati
assert.equal(compileFilter({ include: ['zzz'] }, tagCat)(['zzz']), false);

// membri: filtro + aggiunti a mano, eliminati esclusi
const m = membersOf(
  { filtro: { include: ['lick'] }, extra: [{ tipo: 'esercizio', id: 'x2' }, { tipo: 'tab', id: 'd3' }] },
  {
    tagCat,
    esercizi: [{ id: 'x1', tag_ids: ['lick'] }, { id: 'x2', tag_ids: [] }, { id: 'x3', tag_ids: ['lick'], deleted_at: 'ieri' }],
    tabs: [{ id: 'd1', tagIds: ['lick', 'e'] }, { id: 'd2', tagIds: ['riff'] }, { id: 'd3', tagIds: [] }],
  });
assert.deepEqual(m, { esercizi: ['x1', 'x2'], tabs: ['d1', 'd3'] });

// ciclo dei chip
let f = { include: [], exclude: [] };
f = cycleTag(f, 'e'); assert.equal(tagState(f, 'e'), 'include');
f = cycleTag(f, 'e'); assert.equal(tagState(f, 'e'), 'exclude');
f = cycleTag(f, 'e'); assert.equal(tagState(f, 'e'), 'none');

console.log('match: ok');
