import assert from 'node:assert/strict';
import { dayKey, weekStart, minutesByDay, weeklyMinutes, monthGrid, minutesSince, timePerPath, progressSeries, pathSeries } from '../js/stats.js';

process.env.TZ = 'Europe/Rome';
const at = (s) => new Date(s).toISOString();
const ses = [
  { iniziata_il: at('2026-12-07T20:00:00'), minuti_effettivi: 30 },
  { iniziata_il: at('2026-12-07T22:00:00'), minuti_effettivi: 10.5 },
  { iniziata_il: at('2026-12-12T10:00:00'), minuti_effettivi: 20 },
  { iniziata_il: at('2026-11-20T10:00:00'), minuti_effettivi: 15 },
  { iniziata_il: at('2026-12-12T11:00:00'), minuti_effettivi: 99, deleted_at: 'x' },
];
assert.equal(dayKey(new Date(2026, 0, 5)), '2026-01-05');
assert.equal(dayKey(weekStart(new Date(2026, 11, 13))), '2026-12-07', 'domenica → lunedì prima');
assert.equal(minutesByDay(ses).get('2026-12-07'), 40.5);
assert.equal(minutesByDay(ses).get('2026-12-12'), 20);
const w = weeklyMinutes(ses, 4, new Date(2026, 11, 13));
assert.deepEqual(w.map((x) => x.minutes), [15, 0, 0, 60.5]);
assert.equal(dayKey(w[3].start), '2026-12-07');
const g = monthGrid(2026, 11);            // dicembre 2026: inizia di martedì
assert.equal(g[0][0], null);
assert.equal(g[0][1].getDate(), 1);
assert.equal(g.flat().filter(Boolean).length, 31);
assert.equal(minutesSince(ses, new Date(2026, 11, 1)), 60.5);

const ex = [
  { esercizio_id: 'a', minuti: 10, creata_il: at('2026-12-10T10:00:00'), progresso: 20 },
  { esercizio_id: 'b', minuti: 6, creata_il: at('2026-12-10T10:30:00'), progresso: 50 },
  { esercizio_id: 'a', minuti: 4, creata_il: at('2026-12-12T10:00:00'), progresso: 60 },
  { esercizio_id: 'a', minuti: 3, creata_il: at('2026-12-12T11:00:00'), saltato: true },
  { esercizio_id: 'c', minuti: 5, creata_il: at('2026-12-12T12:00:00'), progresso: 10 },
];
const paths = { a: ['p1'], b: ['p1', 'p2'], c: [] };
const tp = timePerPath(ex, (id) => paths[id] || [], new Date(2026, 11, 1));
assert.deepEqual(Object.fromEntries(tp), { p1: 17, p2: 3, nessuno: 5 });
assert.deepEqual(progressSeries(ex, 'a').map((p) => p.v), [20, 60]);
assert.deepEqual(pathSeries(['a', 'b'], ex), [{ t: '2026-12-10', v: 35 }, { t: '2026-12-12', v: 55 }]);
assert.deepEqual(pathSeries([], ex), []);
console.log('stats: ok');
