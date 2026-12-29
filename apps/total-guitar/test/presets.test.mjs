import assert from 'node:assert/strict';
import { describePreset, DRILLS } from '../js/presets.js';

assert.equal(describePreset('scale', { scale: 'pentaMinor', pc: 9, pos: 1, sub: 1 }), 'A pentatonica minore · E shape');
assert.equal(describePreset('trova-gradi', {}), '');
assert.equal(describePreset('trova-gradi', { pc: 9, scale: 'pentaMinor', shapes: [1, 2, 3, 4, 5], degrees: [3, 5] }), 'A pentatonica minore · tutte le shape · gradi 3 e 5 · microfono');
assert.equal(describePreset('trova-nota', { strings: [1, 2, 3, 4, 5, 6], from: 0, to: 12, mode: 'mic' }), 'tasti 0–12 · microfono');
assert.equal(describePreset('suona-brano', { song: 'fra-martino', from: 5, to: 8, mode: 'mic' }), 'Fra Martino · tasti 5–8 · microfono');
assert.equal(describePreset('suona-brano', { song: 'caso', from: 0, to: 5 }), 'brano a caso · tasti 0–5 · tocco');
assert.equal(describePreset('sconosciuto', { a: 1 }), '');
assert.ok(DRILLS.length >= 9);
console.log('presets: ok');
