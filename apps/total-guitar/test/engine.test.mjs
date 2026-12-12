import assert from 'node:assert/strict';
import { buildCandidates, plan, score, swap, remove, totalMinutes, RULES, kindOf } from '../js/engine.js';
import { progressIndex, sessionMatches, drillProgress, tabProgress, pathProgress, hasAutoProgress } from '../js/progress.js';

const DAY = 86400000, NOW = Date.parse('2026-12-12T12:00:00Z');
const ago = (d) => new Date(NOW - d * DAY).toISOString();
const half = () => 0.5;
const near = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-9, `${m || ''} ${a} ≠ ${b}`);

/* ---------- progress ---------- */
assert.equal(sessionMatches('scale', { scale: 'pentaMinor', pos: 1, sub: 1, pc: 9 }, { esercizio: 'scale', impostazioni: { scale: 'pentaMinor', pos: 1, sub: 1, pc: 4 } }), true);
assert.equal(sessionMatches('scale', { scale: 'pentaMinor', pos: 1 }, { esercizio: 'scale', impostazioni: { scale: 'pentaMinor', pos: 2 } }), false);
assert.equal(sessionMatches('trova-gradi', { shapes: [2, 1] }, { esercizio: 'trova-gradi', impostazioni: { shapes: [1, 2] } }), true);
assert.equal(drillProgress({ drill: 'scale', obiettivo_bpm: 100 }, [{ metriche: { bpm: 70 } }, { metriche: { bpm: 85 } }]), 0.85);
near(drillProgress({ drill: 'che-nota' }, [0.2, 0.6, 0.8, 1].map((a) => ({ metriche: { accuracy: a } }))), 0.8);
assert.equal(drillProgress({ drill: 'che-nota' }, []), null);
assert.equal(tabProgress(3), 0.5);
assert.equal(tabProgress(null), 0);

const esercizi = [
  { id: 'forme', titolo: 'Studio forme', priorita: 5, durata_min: 5, durata_max: 15, collegamenti: [{ tipo: 'drill', drill: 'scale', preset: { scale: 'pentaMinor', pos: 1, sub: 1 }, obiettivo_bpm: 100 }, { tipo: 'url', url: 'https://y' }] },
  { id: 'canzone', titolo: 'Wish', priorita: 3, durata_min: 10, durata_max: 20, collegamenti: [{ tipo: 'tab', id: 'd1' }] },
  { id: 'manuale', titolo: 'Ascolto', priorita: 2, durata_min: 5, durata_max: 10, collegamenti: [], progresso_manuale: 40 },
  { id: 'fatto', titolo: 'Vecchio', priorita: 5, durata_min: 5, durata_max: 10, collegamenti: [], stato: 'completato' },
  { id: 'fuori', titolo: 'Senza path', priorita: 5, durata_min: 5, durata_max: 10, collegamenti: [] },
];
const tasks = [{ esercizio_id: 'canzone', fatto: true }, { esercizio_id: 'canzone', fatto: false }, { esercizio_id: 'canzone', fatto: false }, { esercizio_id: 'canzone', fatto: false }];
const trainerSessions = [{ esercizio: 'scale', impostazioni: { scale: 'pentaMinor', pos: 1, sub: 1 }, metriche: { bpm: 60 }, creata_il: ago(3) }];
const esecuzioni = [{ esercizio_id: 'manuale', creata_il: ago(1) }, { esercizio_id: 'manuale', creata_il: ago(5), saltato: true }];
const docs = new Map([['d1', { id: 'd1', mastery: 3 }]]);
const index = progressIndex({ esercizi, tasks, docs, trainerSessions, esecuzioni });
near(index.of('forme').progress, 0.6, 'solo drill');
near(index.of('canzone').progress, (0.25 + 0.5) / 2, 'task e tab: media');
near(index.of('manuale').progress, 0.4, 'manuale');
assert.equal(index.of('forme').lastAt, NOW - 3 * DAY);
assert.equal(index.of('manuale').lastAt, NOW - 1 * DAY);
assert.equal(index.of('canzone').done, false);
near(pathProgress(['forme', 'manuale'], index), 0.5);
assert.equal(hasAutoProgress(esercizi[2], []), false);
assert.equal(hasAutoProgress(esercizi[2], [{}]), true);
assert.equal(kindOf(esercizi[0]), 'interattivo');
assert.equal(kindOf(esercizi[1]), 'tablatura');

/* ---------- candidati ---------- */
const paths = [{ id: 'p1', attivo: true }, { id: 'p2', attivo: true }, { id: 'p3', attivo: false }];
const links = [
  { path_id: 'p1', esercizio_id: 'forme', ordine: 0 }, { path_id: 'p2', esercizio_id: 'forme', ordine: 0 },
  { path_id: 'p2', esercizio_id: 'canzone', ordine: 1 }, { path_id: 'p1', esercizio_id: 'manuale', ordine: 1 },
  { path_id: 'p1', esercizio_id: 'fatto', ordine: 2 }, { path_id: 'p3', esercizio_id: 'fuori', ordine: 0 },
];
const cands = buildCandidates({ paths, links, esercizi, index });
assert.deepEqual(cands.map((c) => c.id).sort(), ['canzone', 'forme', 'manuale'], 'niente completati, niente fuori da Path attivi');
assert.equal(cands.find((c) => c.id === 'forme').peso, 5);

/* ---------- punteggio e routine ---------- */
const s = (c) => score(c, NOW, half);
assert.equal(s({ peso: 2, lastAt: null, progress: 0 }), 2 * RULES.newWait);
assert.ok(s({ peso: 3, lastAt: NOW - 0.1 * DAY, progress: 0.9 }) < s({ peso: 3, lastAt: NOW - 5 * DAY, progress: 0.9 }));
const r30 = plan(cands, 30, { now: NOW, rnd: half });
assert.ok(totalMinutes(r30) <= 30);
for (const c of r30) assert.ok(c.minutes >= c.durMin && c.minutes <= c.durMax, c.key);
assert.equal(r30[0].kind, 'interattivo', 'prima la tecnica');
const r3 = plan(cands, 3, { now: NOW, rnd: half });
assert.equal(r3.length, 1);
assert.equal(r3[0].minutes, 3);
const fresh = [1, 2, 3, 4].map((i) => ({ key: 'n' + i, id: 'n' + i, kind: 'libero', pathId: 'p' + i, peso: 5, progress: 0, lastAt: null, isNew: true, durMin: 3, durMax: 5 }));
const old = [{ key: 'o', id: 'o', kind: 'libero', pathId: 'x', peso: 1, progress: 0.5, lastAt: NOW - 2 * DAY, isNew: false, durMin: 3, durMax: 4 }];
assert.equal(plan([...fresh, ...old], 8, { now: NOW, rnd: half }).filter((c) => c.isNew).length, 1);
assert.equal(plan(fresh, 20, { now: NOW, rnd: half }).length, 4);
const more = plan(cands, 30, { now: NOW, rnd: half, exclude: new Set(r30.map((c) => c.key)) });
assert.ok(!more.some((c) => r30.some((x) => x.key === c.key)));
const sw = swap(r30, 0, cands, { now: NOW, rnd: half });
if (sw) assert.equal(new Set(sw.map((c) => c.key)).size, sw.length);
assert.equal(remove(r30, 0).length, r30.length - 1);

console.log('engine e progress: ok');
