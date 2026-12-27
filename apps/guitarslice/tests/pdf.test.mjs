import test from 'node:test';
import assert from 'node:assert/strict';
import { tagli, impagina, creaPdf, nomeFile } from '../js/pdf.js';

test('i tagli cadono su linee bianche fra una riga e l’altra', () => {
  const righe = [{ y: 0, h: 100 }, { y: 140, h: 100 }, { y: 280, h: 100 }];
  assert.deepEqual(tagli(righe, 400), [0, 120, 260, 400]);
  assert.deepEqual(tagli(righe, 400, y => y === 105 || y === 270), [0, 105, 270, 400]);
});
test('impaginazione senza righe spezzate', () => {
  assert.deepEqual(impagina([0, 100, 200, 300, 400], 250, 200), [{ da: 0, a: 200 }, { da: 200, a: 400 }]);
  assert.deepEqual(impagina([0, 500, 600], 300, 300), [{ da: 0, a: 500 }, { da: 500, a: 600 }]);
});
test('PDF valido: tabella degli oggetti al posto giusto', () => {
  const jpeg = new Uint8Array([255, 216, 255, 217]);
  const testo = Buffer.from(creaPdf([{ jpeg, w: 10, h: 14 }, { jpeg, w: 10, h: 14 }])).toString('latin1');
  assert.ok(testo.startsWith('%PDF-1.4') && testo.trimEnd().endsWith('%%EOF'));
  assert.match(testo, /\/Count 2/);
  const tabella = +testo.match(/startxref\n(\d+)/)[1];
  assert.equal(testo.slice(tabella, tabella + 4), 'xref');
  const righe = testo.slice(tabella).split('\n').slice(3, 11);
  righe.forEach((r, i) => assert.equal(testo.slice(+r.slice(0, 10)).split(' ')[0], String(i + 1)));
});
test('nomi dei file senza caratteri vietati', () => {
  assert.equal(nomeFile('AC/DC: "Prova"?', 'Più', '', 'pdf'), 'AC DC Prova - Più.pdf');
  assert.equal(nomeFile('', '', '', 'gp5'), 'tablatura.gp5');
});
