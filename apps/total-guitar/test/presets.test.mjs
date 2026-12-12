import assert from 'node:assert/strict';
import { describePreset, CAGED_PROPOSTA, DRILLS } from '../js/presets.js';

assert.equal(describePreset('scale', { scale: 'pentaMinor', pc: 9, pos: 1, sub: 1 }), 'A pentatonica minore · E shape');
assert.equal(describePreset('scale', { scale: 'pentaMinor', pc: 9, pos: 'all', sub: 2 }), 'A pentatonica minore · Tutto il manico · 2 note per beat');
assert.equal(describePreset('trova-gradi', {}), '');                       // impostazioni mai salvate: niente testo strano
assert.equal(describePreset('trova-gradi', { pc: 9, scale: 'pentaMinor', shapes: [1, 2, 3, 4, 5], degrees: [3, 5] }), 'A pentatonica minore · tutte le shape · gradi 3 e 5 · microfono');
assert.equal(describePreset('trova-nota', { strings: [1, 2, 3, 4, 5, 6], from: 0, to: 12, mode: 'mic' }), 'tasti 0–12 · microfono');
assert.equal(describePreset('intervalli', { mode: 'ear', ids: ['3', '5'] }), 'a orecchio · 3M 5G');
assert.equal(describePreset('sconosciuto', { a: 1 }), '');

// la proposta usa solo drill esistenti e durate valide
const ids = new Set(DRILLS.map((d) => d.id));
let n = 0;
for (const s of CAGED_PROPOSTA.sottobiettivi) {
  assert.ok(s.peso >= 1 && s.peso <= 5);
  for (const e of s.esercizi) {
    n++;
    if (e.variante === 'interattivo') assert.ok(ids.has(e.drill), e.drill);
    assert.ok(e.durata_max >= e.durata_min);
  }
}
assert.equal(CAGED_PROPOSTA.sottobiettivi.length, 6);
assert.equal(n, 13);
console.log('presets: ok');
