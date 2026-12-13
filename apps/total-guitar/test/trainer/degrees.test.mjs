import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEGREE_SCALES, validDegrees, rootFor, zonePositions, targetsFor, playableDegrees, classifyHeard, classifyTap, configKey, bestRuns, posKey } from '../../js/trainer/engine/degrees.js';
import { createNoteTracker } from '../../js/trainer/engine/pitch.js';
import { pitchClass, scaleNotes } from '../../js/trainer/engine/theory.js';

const ALL = [1, 2, 3, 4, 5, 6, 7];
const EXPECTED = {
  pentaMajor: [1, 2, 3, 5, 6],      // disabilitati 4 e 7
  pentaMinor: [1, 3, 4, 5, 7],      // disabilitati 2 e 6
  major: ALL, minor: ALL,
};

test('gradi validi: le pentatoniche disabilitano 4 e 7 (maggiore) e 2 e 6 (minore), in tutte le 12 tonalità', () => {
  assert.deepEqual(Object.keys(DEGREE_SCALES).sort(), Object.keys(EXPECTED).sort());
  for (const [scale, want] of Object.entries(EXPECTED)) {
    assert.deepEqual(validDegrees(scale), want, scale);
    for (let pc = 0; pc < 12; pc++) {
      const root = rootFor(pc, scale);
      // i gradi realmente presenti sul manico sono sempre gli stessi, qualunque sia la tonalità
      const onNeck = [...new Set(zonePositions(scale, root, 'all', 12).map(p => p.degree))].sort((a, b) => a - b);
      assert.deepEqual(onNeck, want, `${scale} ${root}`);
      for (let k = 1; k <= 5; k++) {
        const d = [...new Set(zonePositions(scale, root, [k], 12).map(p => p.degree))].sort((a, b) => a - b);
        assert.deepEqual(d, want, `${scale} ${root} shape ${k}`);
      }
    }
  }
});

test('i gradi si contano dalla tonica della scala: in La minore il grado 1 è A', () => {
  const p = zonePositions('minor', 'A', 'all', 12);
  for (const t of targetsFor(p, 1)) assert.equal(pitchClass(t.note), pitchClass('A'));
  const c = zonePositions('major', 'C', 'all', 12);
  for (const t of targetsFor(c, 3)) assert.equal(pitchClass(t.note), pitchClass('E'));
  // pentatonica minore di A: grado 3 = C (b3), grado 7 = G (b7)
  for (const t of targetsFor(zonePositions('pentaMinor', 'A', 'all', 12), 3)) assert.equal(pitchClass(t.note), pitchClass('C'));
  for (const t of targetsFor(zonePositions('pentaMinor', 'A', 'all', 12), 7)) assert.equal(pitchClass(t.note), pitchClass('G'));
});

test('playableDegrees toglie i gradi che non esistono nella scala', () => {
  const z = zonePositions('pentaMajor', 'C', 'all', 12);
  assert.deepEqual(playableDegrees('pentaMajor', z, [1, 4, 5, 7]), [1, 5]);
});

test('bersagli in ordine obbligato: corda 6 → 1, tasto crescente; shape condivise senza doppioni', () => {
  const t = targetsFor(zonePositions('major', 'C', 'all', 12), 1);   // C: 6a corda 8, 5a 3 e 15?, 4a 10, 3a 5, 2a 1 e 13?, 1a 8
  const keys = t.map(p => p.string + ':' + p.fret);
  assert.deepEqual(keys, ['6:8', '5:3', '4:10', '3:5', '2:1', '1:8']);
  const two = zonePositions('pentaMinor', 'A', [1, 2], 12);
  assert.equal(new Set(two.map(p => posKey(p.string, p.fret))).size, two.length);
});

test('mic, shape singole: i doppioni (stessa altezza esatta) si segnano insieme', () => {
  // B4: 1a corda tasto 7 e 2a corda tasto 12. Pentatonica maggiore di G, zona = tutte le shape: B è il grado 3.
  const zone = zonePositions('pentaMajor', 'G', [1, 2, 3, 4, 5], 12);
  const r = classifyHeard({ zone, degree: 3, found: new Set(), ordered: false, midi: 71 });
  assert.equal(r.type, 'ok');
  assert.ok(r.keys.includes('1-7') && r.keys.includes('2-12'), r.keys.join());
  // già trovate: niente da fare, non è un errore
  assert.equal(classifyHeard({ zone, degree: 3, found: new Set(r.keys), ordered: false, midi: 71 }).type, 'dup');
});

test('mic, tutto il manico: ordine obbligato con l\'altezza esatta della posizione attesa', () => {
  const zone = zonePositions('pentaMajor', 'G', 'all', 12);
  const t = targetsFor(zone, 3);                       // B: 6a corda tasto 7, 5a 2, ... in ordine corda grave → acuta
  assert.deepEqual(t.map(p => p.string), [...t.map(p => p.string)].sort((a, b) => b - a));
  const found = new Set();
  const first = t[0];
  // suono un B diverso dal primo atteso: grado giusto ma fuori ordine → nessun errore
  const other = t.find(p => p.midi !== first.midi);
  assert.deepEqual(classifyHeard({ zone, degree: 3, found, ordered: true, midi: other.midi }), { type: 'order' });
  // suono quello atteso: solo quella posizione diventa trovata, anche se esiste un unisono più avanti
  const r = classifyHeard({ zone, degree: 3, found, ordered: true, midi: first.midi });
  assert.deepEqual(r, { type: 'ok', keys: [posKey(first.string, first.fret)] });
  // unisono: B4 (1a corda 7, 2a corda 12) è due volte nella lista ordinata, si chiede due volte
  const b4 = t.filter(p => p.midi === 71);
  assert.equal(b4.length, 2);
  const f2 = new Set(t.filter(p => !(p.midi === 71)).map(p => posKey(p.string, p.fret)));
  const r1 = classifyHeard({ zone, degree: 3, found: f2, ordered: true, midi: 71 });
  assert.deepEqual(r1, { type: 'ok', keys: [posKey(b4[0].string, b4[0].fret)] });
});

test('nota sbagliata: evidenzia le posizioni della zona con quell\'altezza; fuori zona solo segnale', () => {
  const zone = zonePositions('pentaMajor', 'G', 'all', 12);
  const wrong = classifyHeard({ zone, degree: 3, found: new Set(), ordered: true, midi: 67 });   // G4: grado 1
  assert.equal(wrong.type, 'wrong');
  assert.ok(wrong.keys.includes('1-3') && wrong.keys.includes('2-8') && wrong.keys.includes('3-12'));
  assert.equal(classifyHeard({ zone, degree: 3, found: new Set(), ordered: true, midi: 30 }).type, 'out');   // sotto il Mi grave
  assert.equal(classifyHeard({ zone, degree: 3, found: new Set(), ordered: true, midi: 69 }).type, 'wrong');   // A4 = grado 2: sbagliato
  assert.equal(classifyHeard({ zone, degree: 3, found: new Set(), ordered: true, midi: 68 }).type, 'out');     // G#4 non è nella scala: non evidenzia nulla
});

test('nota fuori dalla zona delle shape scelte: nessuna evidenziazione', () => {
  const zone = zonePositions('pentaMinor', 'A', [1], 12);       // frets 5-8
  assert.equal(classifyHeard({ zone, degree: 1, found: new Set(), ordered: false, midi: 76 }).type, 'out');   // E5 (1a corda, 12° tasto): fuori dalla shape 1
});

test('tocco: bersaglio verde, altrimenti rosso; nessun ordine', () => {
  const zone = zonePositions('pentaMinor', 'A', [1], 12);
  const t = targetsFor(zone, 1);
  const last = t[t.length - 1];
  assert.deepEqual(classifyTap({ zone, degree: 1, found: new Set(), string: last.string, fret: last.fret }), { type: 'ok', keys: [posKey(last.string, last.fret)] });
  assert.equal(classifyTap({ zone, degree: 1, found: new Set([posKey(last.string, last.fret)]), string: last.string, fret: last.fret }).type, 'dup');
  const notT = zone.find(p => p.degree !== 1);
  assert.equal(classifyTap({ zone, degree: 1, found: new Set(), string: notT.string, fret: notT.fret }).type, 'wrong');
  assert.equal(classifyTap({ zone, degree: 1, found: new Set(), string: 1, fret: 12 }).type, 'out');
});

test('chiave del record: tonalità + scala + zona; record = miglior tempo', () => {
  assert.equal(configKey(9, 'pentaMinor', [3, 1]), '9|pentaMinor|1+3');
  assert.equal(configKey(0, 'major', 'all'), '0|major|all');
  const r = bestRuns([
    { config: 'a', metriche: { ms: 30000, errors: 2 }, creata_il: '2026-01-01' },
    { config: 'a', metriche: { ms: 25000, errors: 4 }, creata_il: '2026-01-02' },
    { config: 'b', metriche: { ms: 0 }, creata_il: '2026-01-02' },
  ]);
  assert.equal(r.a.best.ms, 25000); assert.equal(r.a.best.errors, 4); assert.equal(r.a.n, 2); assert.equal(r.b, undefined);
});

/* ---- tracker: note stabili, niente doppi conteggi ---- */
const f = midi => ({ freq: 440 * Math.pow(2, (midi - 69) / 12), clarity: 1 });
const run = (tr, frames) => frames.map(([res, t, lv]) => tr.push(res, t, lv).accepted);

test('tracker: serve una nota stabile di circa 150 ms', () => {
  const tr = createNoteTracker({ holdMs: 150, tolerance: 40 });
  const out = run(tr, [[f(60), 0, .1], [f(60), 30, .1], [f(60), 60, .1], [f(60), 120, .1], [f(60), 150, .1]]);
  assert.deepEqual(out, [false, false, false, false, true]);
});

test('tracker: oltre ±40 cent non vale; entro la tolleranza sì', () => {
  const tr = createNoteTracker({ holdMs: 150, tolerance: 40 });
  const sharp = m => ({ freq: f(m).freq * Math.pow(2, 45 / 1200) });
  assert.ok(!run(tr, [[sharp(60), 0, .1], [sharp(60), 200, .1], [sharp(60), 400, .1]]).includes(true));
  const ok = m => ({ freq: f(m).freq * Math.pow(2, 35 / 1200) });
  assert.ok(run(createNoteTracker({ holdMs: 150, tolerance: 40 }), [[ok(60), 0, .1], [ok(60), 200, .1]]).includes(true));
});

test('tracker: lo stesso suono tenuto non si conta più volte; serve un nuovo attacco o una nota diversa', () => {
  const tr = createNoteTracker({ holdMs: 150, tolerance: 40 });
  let t = 0, n = 0;
  const step = (res, lv) => { if (tr.push(res, t, lv).accepted) n++; t += 30; };
  for (let i = 0; i < 40; i++) step(f(60), 0.1 - i * 0.002);        // nota tenuta e che sfuma: 1 solo conteggio
  assert.equal(n, 1);
  for (let i = 0; i < 6; i++) step(null, 0);                          // silenzio
  for (let i = 0; i < 8; i++) step(f(60), 0.1);                       // stessa nota ripizzicata dopo il silenzio
  assert.equal(n, 2);
  for (let i = 0; i < 8; i++) step(f(60), 0.1 * (i < 1 ? 1 : 0.9));  // tenuta: niente
  assert.equal(n, 2);
  for (let i = 0; i < 8; i++) step(f(62), 0.08);                      // nota diversa senza silenzio
  assert.equal(n, 3);
  for (let i = 0; i < 20; i++) step(f(62), 0.08 - i * 0.003);         // sfuma
  for (let i = 0; i < 8; i++) step(f(62), 0.12);                      // ripizzicata senza silenzio: nuovo attacco (livello risale)
  assert.equal(n, 4);
});
