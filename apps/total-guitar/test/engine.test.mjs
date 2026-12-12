import assert from 'node:assert/strict';
import { buildCandidates, plan, score, swap, remove, totalMinutes, RULES } from '../js/engine.js';
import { progressIndex, sessionMatches, interactiveProgress, freeProgress, tabProgress, groupProgress } from '../js/progress.js';

const DAY = 86400000, NOW = Date.parse('2026-12-12T12:00:00Z');
const ago = (d) => new Date(NOW - d * DAY).toISOString();
const half = () => 0.5;                       // caso = 1
const near = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-9, `${m || ''} ${a} ≠ ${b}`);

/* ---------- progress ---------- */
assert.equal(sessionMatches('scale', { scale: 'pentaMinor', pos: 1, sub: 1, pc: 9 }, { esercizio: 'scale', impostazioni: { scale: 'pentaMinor', pos: 1, sub: 1, pc: 4 } }), true, 'la tonica non conta');
assert.equal(sessionMatches('scale', { scale: 'pentaMinor', pos: 1 }, { esercizio: 'scale', impostazioni: { scale: 'pentaMinor', pos: 2 } }), false);
assert.equal(sessionMatches('trova-gradi', { shapes: [2, 1], degrees: [1] }, { esercizio: 'trova-gradi', impostazioni: { shapes: [1, 2], degrees: [1] } }), true, 'array in ordine diverso');
assert.equal(sessionMatches('che-nota', {}, { esercizio: 'che-nota', impostazioni: { from: 3 } }), true, 'preset vuoto = qualsiasi');
assert.equal(interactiveProgress({ drill: 'scale', obiettivo_bpm: 100 }, [{ metriche: { bpm: 70 } }, { metriche: { bpm: 85 } }]), 0.85);
near(interactiveProgress({ drill: 'che-nota' }, [{ metriche: { accuracy: 0.2 } }, { metriche: { accuracy: 0.6 } }, { metriche: { accuracy: 0.8 } }, { metriche: { accuracy: 1 } }]), 0.8);
assert.equal(interactiveProgress({ drill: 'che-nota' }, []), null);
assert.equal(freeProgress({ misura: 'voto' }, 5), 1);
assert.equal(freeProgress({ misura: 'bpm', obiettivo_bpm: 120 }, 60), 0.5);
assert.equal(freeProgress({ misura: 'livelli', livelli: 4 }, 1), 0.25);
assert.equal(tabProgress(3), 0.5);
assert.equal(tabProgress(null), null);

const esercizi = [
  { id: 'scale1', titolo: 'Pentatonica E shape', variante: 'interattivo', drill: 'scale', preset: { scale: 'pentaMinor', pos: 1, sub: 1 }, obiettivo_bpm: 100, durata_min: 3, durata_max: 8, tag_ids: [], prerequisiti: [] },
  { id: 'scale2', titolo: 'Pentatonica D shape', variante: 'interattivo', drill: 'scale', preset: { scale: 'pentaMinor', pos: 2, sub: 1 }, obiettivo_bpm: 100, durata_min: 3, durata_max: 8, tag_ids: [], prerequisiti: [{ id: 'scale1', pct: 80 }] },
  { id: 'nota', titolo: 'Trova la nota', variante: 'interattivo', drill: 'trova-nota', preset: {}, durata_min: 3, durata_max: 6, tag_ids: [], prerequisiti: [] },
  { id: 'impro', titolo: 'Improvvisa', variante: 'libero', misura: 'voto', durata_min: 5, durata_max: 15, tag_ids: ['lick'], prerequisiti: [] },
];
const trainerSessions = [
  { esercizio: 'scale', impostazioni: { scale: 'pentaMinor', pos: 1, sub: 1 }, metriche: { bpm: 60 }, creata_il: ago(3) },
  { esercizio: 'trova-nota', impostazioni: {}, metriche: { accuracy: 0.9 }, creata_il: ago(0.1) },
];
const esecuzioni = [{ esercizio_id: 'impro', valore: 4, creata_il: ago(1) }, { document_id: 'd1', creata_il: ago(10) }];
const docs = new Map([['d1', { id: 'd1', mastery: 2 }], ['d2', { id: 'd2', mastery: null }]]);
const index = progressIndex({ esercizi, docs, trainerSessions, esecuzioni });
assert.equal(index.of('e:scale1').progress, 0.6);
assert.equal(index.of('e:scale1').lastAt, NOW - 3 * DAY);
assert.equal(index.of('e:scale2').done, false);
assert.equal(index.of('e:impro').progress, 0.75);
assert.equal(index.of('t:d1').progress, 0.25);
assert.equal(index.of('t:d2').done, false);
assert.equal(index.lastValue('e:impro'), 4);
near(groupProgress(['e:scale1', 'e:impro'], index), 0.675);

/* ---------- candidati ---------- */
const tagCat = new Map([['lick', 'tipo']]);
const obiettivi = [{ id: 'o1', attivo: true }, { id: 'o2', attivo: false }];
const sottobiettivi = [
  { id: 's1', obiettivo_id: 'o1', peso: 5, stato: 'attivo', filtro: {}, extra: [{ tipo: 'esercizio', id: 'scale1' }, { tipo: 'esercizio', id: 'scale2' }] },
  { id: 's2', obiettivo_id: 'o1', peso: 3, stato: 'attivo', filtro: { include: ['lick'] }, extra: [{ tipo: 'esercizio', id: 'nota' }, { tipo: 'esercizio', id: 'scale1' }] },
  { id: 's3', obiettivo_id: 'o1', peso: 4, stato: 'raggiunto', filtro: {}, extra: [{ tipo: 'tab', id: 'd2' }] },
  { id: 's4', obiettivo_id: 'o2', peso: 5, stato: 'attivo', filtro: {}, extra: [{ tipo: 'tab', id: 'd2' }] },
];
const tabs = [{ id: 'd1', title: 'Lick 1', tagIds: ['lick'] }, { id: 'd2', title: 'Lick 2', tagIds: [] }];
const cands = buildCandidates({ obiettivi, sottobiettivi, esercizi, tabs, tagCat, index, durataTab: () => ({ min: 5, max: 15 }) });
const byKey = new Map(cands.map((c) => [c.key, c]));
assert.deepEqual([...byKey.keys()].sort(), ['e:impro', 'e:nota', 'e:scale1', 'e:scale2', 't:d1'], 'niente da sottobiettivi raggiunti o obiettivi in pausa');
assert.equal(byKey.get('e:scale1').peso, 5, 'vale il peso più alto');
assert.equal(byKey.get('e:scale2').locked, true, 'prerequisito al 60% < 80%');
assert.equal(byKey.get('e:nota').locked, false);

/* ---------- punteggio ---------- */
const s = (c) => score(c, NOW, half);
assert.equal(s({ peso: 2, lastAt: null, progress: 0 }), 2 * RULES.newWait * 1);
assert.ok(s({ peso: 3, lastAt: NOW - 0.1 * DAY, progress: 0.9 }) < s({ peso: 3, lastAt: NOW - 5 * DAY, progress: 0.9 }), 'fatto da poco = più basso');
assert.equal(s({ peso: 1, lastAt: NOW - 100 * DAY, progress: 0 }), RULES.maxWait, 'attesa al massimo 3');

/* ---------- routine ---------- */
const r30 = plan(cands, 30, { now: NOW, rnd: half });
assert.ok(!r30.some((c) => c.key === 'e:scale2'), 'bloccato: non proposto');
assert.ok(totalMinutes(r30) <= 30);
for (const c of r30) assert.ok(c.minutes >= c.durMin && c.minutes <= c.durMax, c.key);
assert.deepEqual(r30.map((c) => c.variante), [...r30.map((c) => c.variante)].sort((a, b) => ({ interattivo: 0, tablatura: 1, libero: 2 })[a] - ({ interattivo: 0, tablatura: 1, libero: 2 })[b]));

const r2 = plan(cands, 2, { now: NOW, rnd: half });
assert.equal(r2.length, 1, 'meno della durata minima: un solo esercizio');
assert.equal(r2[0].minutes, 2);

// al massimo un nuovo se c'è altro con cui riempire
const fresh = [1, 2, 3, 4].map((i) => ({ key: 'e:n' + i, kind: 'esercizio', id: 'n' + i, variante: 'interattivo', sottoId: 's' + i, peso: 5, progress: 0, lastAt: null, isNew: true, durMin: 3, durMax: 5, locked: false }));
const old = [{ key: 'e:o', kind: 'esercizio', id: 'o', variante: 'interattivo', sottoId: 'x', peso: 1, progress: 0.5, lastAt: NOW - 2 * DAY, isNew: false, durMin: 3, durMax: 4, locked: false }];
const mix = plan([...fresh, ...old], 8, { now: NOW, rnd: half });
assert.equal(mix.filter((c) => c.isNew).length, 1);
assert.equal(plan(fresh, 20, { now: NOW, rnd: half }).length, 4, 'tutti nuovi: si usano comunque per riempire');

// esclusioni («Hai ancora tempo?»)
const more = plan(cands, 30, { now: NOW, rnd: half, exclude: new Set(r30.map((c) => c.key)) });
assert.ok(!more.some((c) => r30.some((x) => x.key === c.key)));

// cambia e togli
const sw = swap(r30, 0, cands, { now: NOW, rnd: half });
if (sw) { assert.notEqual(sw[0].key, r30[0].key); assert.equal(new Set(sw.map((c) => c.key)).size, sw.length); }
const rm = remove(r30, 0);
assert.equal(rm.length, r30.length - 1);
assert.ok(totalMinutes(rm) <= totalMinutes(r30));

console.log('engine e progress: ok');
