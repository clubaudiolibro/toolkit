#!/usr/bin/env node
/**
 * verifica.mjs — controllo automatico di Teoria Chitarra.
 *
 *   node apps/teoria-chitarra/test/verifica.mjs
 *
 * 1. Teoria: note del manico, scale, intervalli e alterazioni, confrontati con regole indipendenti.
 * 2. Regole: quota settimanale, sblocco dei percorsi e delle lezioni, ripasso a scatole.
 * 3. Contenuti: ogni lezione di lezioni/ (formato, segnaposto delle note, manico, ascolto, domande).
 *    Le risposte delle domande con "check" vengono RICALCOLATE e confrontate con quella indicata.
 *
 * Esce con codice 1 se trova errori (lo usa anche GitHub, vedi .github/workflows/teoria-chitarra.yml).
 */
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as T from '../js/theory.js';
import * as B from '../js/blocks.js';
import * as P from '../js/progress.js';
import { UNLOCK, WEEKLY_QUOTA, REVIEW_INTERVALS } from '../js/config.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];
const warnings = [];
let checks = 0;
const ok = (cond, msg) => { checks++; if (!cond) errors.push(msg); return cond; };
const eq = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), `${msg}: atteso ${JSON.stringify(b)}, trovato ${JSON.stringify(a)}`);

/* =====================================================================
   1. TEORIA
   ===================================================================== */
{
  // Note del manico: accordatura E A D G B E, costruita da zero con la sequenza cromatica
  const CHROM = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const open = { 1: 'E', 2: 'B', 3: 'G', 4: 'D', 5: 'A', 6: 'E' };
  for (let s = 1; s <= 6; s++) for (let f = 0; f <= 15; f++) {
    const expected = CHROM[(CHROM.indexOf(open[s]) + f) % 12];
    eq(CHROM[T.fretPc(s, f)], expected, `Manico corda ${s} tasto ${f}`);
  }
  // corde accordate per quarte, tranne G–B (terza maggiore)
  eq(T.STRINGS[5] - T.STRINGS[6], 5, 'E–A quarta'); eq(T.STRINGS[3] - T.STRINGS[4], 5, 'D–G quarta');
  eq(T.STRINGS[2] - T.STRINGS[3], 4, 'G–B terza maggiore'); eq(T.STRINGS[1] - T.STRINGS[2], 5, 'B–E quarta');
  eq(T.parsePitch('A4'), 69, 'La 440 = MIDI 69'); eq(T.parsePitch('E2'), 40, 'Mi grave = MIDI 40');

  // Scale maggiori: ogni lettera una volta, formula T T S T T T S
  const ALL = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#', 'F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Cb'];
  for (const r of ALL) {
    const n = T.scaleNotes(r, 'major').map(x => x.note);
    eq(new Set(n.map(x => x[0])).size, 7, `Scala di ${r}: sette lettere diverse`);
    const steps = n.map((x, i) => T.mod(T.pitchClass(n[(i + 1) % 7]) - T.pitchClass(x), 12));
    eq(steps, [2, 2, 1, 2, 2, 2, 1], `Scala di ${r}: formula`);
  }
  // Circolo: ogni quinta aggiunge un diesis (il 7° grado), ogni quarta un bemolle (il 4° grado)
  const sharpKeys = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#'];
  sharpKeys.forEach((k, i) => {
    eq(T.keySignature(k).sharps.length, i, `Diesis di ${k}`);
    eq(T.keySignature(k).flats.length, 0, `Nessun bemolle in ${k}`);
    if (i) { eq(T.circleStep(sharpKeys[i - 1], 1), k, `Quinta sopra ${sharpKeys[i - 1]}`); eq(T.keySignature(k).sharps[i - 1], T.transpose(k, '7'), `Nuovo diesis di ${k} = 7° grado`); }
  });
  eq(T.keySignature('C#').sharps, ['F#', 'C#', 'G#', 'D#', 'A#', 'E#', 'B#'], 'Ordine dei diesis');
  const flatKeys = ['C', 'F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Cb'];
  flatKeys.forEach((k, i) => {
    eq(T.keySignature(k).flats.length, i, `Bemolli di ${k}`);
    if (i) { eq(T.circleStep(flatKeys[i - 1], -1), k, `Quarta sopra ${flatKeys[i - 1]}`); eq(T.keySignature(k).flats[i - 1], T.transpose(k, '4'), `Nuovo bemolle di ${k} = 4° grado`); }
    if (i >= 2) eq(T.keySignature(k).flats[i - 2], k, `Penultimo bemolle = ${k}`);
  });
  eq(T.keySignature('Cb').flats, ['Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Cb', 'Fb'], 'Ordine dei bemolli');
  eq(T.scaleNotes('F', 'major').map(x => x.note)[3], 'Bb', 'F maggiore ha Bb (non A#)');
  // Intervalli: semitoni e nomi
  const semis = { '1': 0, b2: 1, '2': 2, b3: 3, '3': 4, '4': 5, '#4': 6, b5: 6, '5': 7, b6: 8, '6': 9, b7: 10, '7': 11, '8': 12 };
  for (const [c, s] of Object.entries(semis)) {
    eq(T.INTERVALS[c].semis, s, `Semitoni di ${c}`);
    if (c !== '8') eq(T.mod(T.pitchClass(T.transpose('C', c)) - 0, 12), s % 12, `C + ${c}`);
  }
  eq(T.intervalBetween('C', 'E'), '3', 'C–E'); eq(T.intervalBetween('A', 'C'), 'b3', 'A–C'); eq(T.intervalBetween('B', 'F'), 'b5', 'B–F');
  eq(T.intervalBetween('F', 'B'), '#4', 'F–B'); eq(T.intervalBetween('E', 'D#'), '7', 'E–D#');
  // Minore naturale = relativa della maggiore; pentatonica minore = minore senza 2 e 6
  for (const r of ALL) {
    const rel = T.relativeMinor(r);
    eq(new Set(T.scaleNotes(rel, 'minor').map(x => x.note)), new Set(T.scaleNotes(r, 'major').map(x => x.note)), `Relativa di ${r}`);
  }
  eq(T.SCALES.pentaMinor.formula, T.SCALES.minor.formula.filter(c => !['2', 'b6'].includes(c)), 'Pentatonica minore');
  eq(T.SCALES.pentaMajor.formula, T.SCALES.major.formula.filter(c => !['4', '7'].includes(c)), 'Pentatonica maggiore');
  eq(T.scaleNotes('A', 'blues').map(x => x.note), ['A', 'C', 'D', 'Eb', 'E', 'G'], 'Blues di A');
  eq(T.chordNotes('G', 'dom7').map(x => x.note), ['G', 'B', 'D', 'F'], 'G7');
  eq(T.chordNotes('D', 'min7').map(x => x.note), ['D', 'F', 'A', 'C'], 'Dm7');
  eq(T.chordNotes('C', 'maj7').map(x => x.note), ['C', 'E', 'G', 'B'], 'Cmaj7');
  // Toniche scelte per il Manico: tutte con al massimo 6 alterazioni e scale scrivibili
  for (let pc = 0; pc < 12; pc++) {
    for (const t of ['major', 'minor', 'pentaMinor', 'pentaMajor', 'blues']) {
      const r = T.tonicFor(pc, t);
      eq(T.pitchClass(r), pc, `Tonica ${pc} per ${t}`);
      ok(T.scaleNotes(r, t).every(x => !/##|bb/.test(x.note)), `Scala ${r} ${t} senza doppie alterazioni`);
    }
    for (const c of Object.keys(T.CHORDS)) ok(T.chordNotes(T.tonicFor(pc, c), c).every(x => !/##|bb/.test(x.note)), `Accordo ${c} su ${pc}`);
  }
  eq(T.formatNote('Bb', 'it'), 'Sib', 'Notazione italiana Sib'); eq(T.formatNote('F#', 'it'), 'Fa#', 'Fa#'); eq(T.formatNote('G', 'it'), 'Sol', 'Sol');
}

/* =====================================================================
   2. REGOLE (quota, sblocco, ripasso)
   ===================================================================== */
{
  // settimana: lunedì 00:00 → domenica 23:59 (ora locale)
  const wed = new Date(2026, 11, 2, 15, 0);           // mercoledì 2 dicembre 2026
  eq(P.localDay(P.weekStart(wed)), '2026-11-30', 'Inizio settimana = lunedì');
  eq(P.localDay(P.weekStart(new Date(2026, 11, 6, 23, 59))), '2026-11-30', 'Domenica nella stessa settimana');
  eq(P.localDay(P.weekStart(new Date(2026, 11, 7, 0, 1))), '2026-12-07', 'Lunedì nuova settimana');
  const st = (lessons, unlocked = []) => ({ lessons, cards: {}, settings: { unlocked } });
  const iso = (y, m, d, h = 12) => new Date(y, m, d, h).toISOString();
  const s1 = st({ a: { completed_at: iso(2026, 10, 29) }, b: { completed_at: iso(2026, 10, 30, 9) }, c: { completed_at: iso(2026, 11, 2) } });
  eq(P.completedThisWeek(s1, wed), 2, 'Lezioni di questa settimana (domenica prima non conta)');
  eq(P.quota(s1, wed, 3), { used: 2, total: 3, left: 1 }, 'Quota 2 di 3');
  // la settimana dopo la quota riparte da zero e non si accumula
  eq(P.quota(s1, new Date(2026, 11, 9), 3).left, 3, 'Quota nuova settimana: 3, non di più');

  const man = { paths: [
    { id: 'fondamenti', lessons: Array.from({ length: 20 }, (_, i) => 'f' + i) },
    { id: 'orecchio', lessons: ['o0', 'o1'] },
    { id: 'accordi', lessons: ['a0', 'a1', 'a2', 'a3'] },
    { id: 'improvvisazione', lessons: [] },
  ] };
  const done = n => Object.fromEntries(Array.from({ length: n }, (_, i) => ['f' + i, { completed_at: iso(2026, 0, 1) }]));
  const lessons = { o1: { requires: ['f3'] } };
  const cfg = { unlock: UNLOCK, weekly: WEEKLY_QUOTA, lessons };
  let u = P.unlockedPaths(man, st(done(6)), UNLOCK);
  ok(u.unlocked.has('fondamenti') && u.unlocked.has('orecchio') && !u.unlocked.has('accordi'), 'Partono subito Fondamenti e Orecchio');
  u = P.unlockedPaths(man, st(done(7)), UNLOCK);
  ok(u.unlocked.has('accordi') && u.newly.includes('accordi'), 'Accordi al 35% di Fondamenti (7/20)');
  ok(!u.unlocked.has('improvvisazione'), 'Improvvisazione chiuso');
  const s50 = st({ ...done(10), a0: { completed_at: iso(2026, 0, 1) } });
  ok(P.unlockedPaths(man, s50, UNLOCK).unlocked.has('improvvisazione') === false, 'Improvvisazione: senza lezioni resta chiuso');
  const man2 = { paths: man.paths.map(p => p.id === 'improvvisazione' ? { ...p, lessons: ['i0'] } : p) };
  ok(P.unlockedPaths(man2, s50, UNLOCK).unlocked.has('improvvisazione'), 'Improvvisazione al 50% di Fondamenti e 25% di Accordi');
  ok(!P.unlockedPaths(man2, st(done(10)), UNLOCK).unlocked.has('improvvisazione'), 'Improvvisazione: serve anche il 25% di Accordi');
  ok(P.unlockedPaths(man, st(done(2), ['accordi']), UNLOCK).unlocked.has('accordi'), 'Lo sblocco resta anche se la percentuale scende');

  const sReq = st(done(2));
  let ls = P.lessonStatuses(man, sReq, cfg, new Date(2026, 5, 1));
  eq(ls.f2.status, 'available', 'Prossima lezione disponibile');
  eq(ls.f3.status, 'locked', 'Ordine nel percorso'); eq(ls.f3.reason.type, 'order', 'Motivo: ordine');
  eq(ls.o0.status, 'available', 'Orecchio disponibile');
  ls = P.lessonStatuses(man, st({ ...done(2), o0: { completed_at: iso(2026, 0, 1) } }), cfg, new Date(2026, 5, 1));
  eq(ls.o1.status, 'locked', 'requires blocca'); eq(ls.o1.reason, { type: 'requires', lessons: ['f3'] }, 'Motivo: requires');
  eq(ls.a0.reason.type, 'path', 'Percorso bloccato');
  const thisWeek = st({ f0: { completed_at: new Date().toISOString() }, f1: { completed_at: new Date().toISOString() }, o0: { completed_at: new Date().toISOString() } });
  ls = P.lessonStatuses(man, thisWeek, cfg, new Date());
  eq(ls.f2.status, 'quota', 'Quota finita: la lezione aspetta lunedì');

  // ripasso a scatole 1, 3, 7, 21, 60, 120 giorni
  const card = P.newCards({ id: 'x', questions: [{ id: 'q1' }] }, '2026-01-10')[0];
  eq([card.id, card.box, card.due], ['x:q1', 0, '2026-01-11'], 'Nuova scheda: domani');
  let c = card; const days = [];
  for (let i = 0; i < 7; i++) { c = P.answerCard(c, true, '2026-02-01', REVIEW_INTERVALS); days.push(c.due); }
  eq(days, ['2026-02-04', '2026-02-08', '2026-02-22', '2026-04-02', '2026-06-01', '2026-06-01', '2026-06-01'], 'Scatole 3, 7, 21, 60, 120 e poi restano a 120');
  c = P.answerCard(c, false, '2026-02-01', REVIEW_INTERVALS);
  eq([c.box, c.due, c.lapses], [0, '2026-02-02', 1], 'Sbagliata: torna alla prima scatola');
  const sd = { lessons: {}, cards: { 'a:q1': { lesson_id: 'a', due: '2026-01-01', box: 0 }, 'a:q2': { lesson_id: 'a', due: '2026-03-01', box: 0 }, 'b:q1': { lesson_id: 'b', due: '2025-12-01', box: 2 } } };
  eq(P.dueCards(sd, '2026-02-01').map(x => x.id), ['b:q1', 'a:q1'], 'Ripassi saltati si accumulano, i più vecchi prima');
}

/* =====================================================================
   3. CONTENUTI
   ===================================================================== */
const LESSON_DIR = join(ROOT, 'lezioni');
const manifest = JSON.parse(readFileSync(join(LESSON_DIR, 'manifest.json'), 'utf8'));
const lessons = {};
const where = {};
const songs = [];
const BLOCKS = ['text', 'tip', 'fretboard', 'listen', 'songs'];
const NOTE_RE = /\{([^}]*)\}/g;
const NAME_ALIASES = { b2: ['semitono', 'seconda minore'], '2': ['tono', 'seconda maggiore'], b5: ['tritono'], '#4': ['tritono'] };

eq(manifest.paths.map(p => p.id), Object.keys(UNLOCK), 'Percorsi del manifest = percorsi di config.js');

function checkText(str, ctx) {
  if (typeof str !== 'string') return;
  for (const m of str.matchAll(NOTE_RE)) ok(T.parseNote(m[1]), `${ctx}: segnaposto non valido {${m[1]}}`);
  const bare = str.replace(NOTE_RE, '');
  const m1 = bare.match(/\b[A-G](#|b)(?![a-z])/);
  ok(!m1, `${ctx}: nome di nota senza segnaposto «${m1 && m1[0]}» (scrivere {…} per il cambio di notazione)`);
  const m2 = bare.match(/(?<![\w{])[A-G](?=\s+(maggiore|minore)\b|m\b|7\b|maj7)/);
  ok(!m2, `${ctx}: nome di nota senza segnaposto «${m2 && m2[0]}…»`);
}

function checkPlay(spec, ctx) {
  try {
    const r = B.resolvePlay(spec);
    ok(r.notes.every(n => Number.isInteger(n) && n >= 36 && n <= 88), `${ctx}: note fuori dall'estensione (${r.notes})`);
    return r;
  } catch (e) { ok(false, `${ctx}: ${e.message}`); return null; }
}

function checkFretboard(spec, ctx) {
  const frets = spec.frets || [0, 12];
  ok(frets[0] >= 0 && frets[1] <= 15 && frets[0] < frets[1], `${ctx}: tasti fuori dal manico`);
  if (spec.root) ok(T.parseNote(spec.root), `${ctx}: tonica non valida`);
  if (spec.scale) ok(T.SCALES[spec.scale], `${ctx}: scala sconosciuta ${spec.scale}`);
  if (spec.chord) ok(T.CHORDS[spec.chord], `${ctx}: accordo sconosciuto ${spec.chord}`);
  for (const p of spec.positions || []) {
    ok(p.s >= 1 && p.s <= 6 && p.f >= frets[0] && p.f <= frets[1], `${ctx}: posizione fuori dal manico ${JSON.stringify(p)}`);
    if (p.note) eq(T.fretPc(p.s, p.f), T.pitchClass(p.note), `${ctx}: corda ${p.s} tasto ${p.f} non è ${p.note}`);
    if (p.label) checkText(p.label, ctx + ' (etichetta)');
  }
  let res = null;
  try { res = B.resolveMarks(spec); } catch (e) { ok(false, `${ctx}: ${e.message}`); return; }
  ok(res.marks.length > 0, `${ctx}: nessuna nota da mostrare`);
  for (const m of res.marks) {
    eq(T.fretPc(m.string, m.fret), T.pitchClass(m.note), `${ctx}: nota sul manico corda ${m.string} tasto ${m.fret}`);
    if (spec.root && m.code) eq(T.transpose(spec.root, m.code === '8' ? '1' : m.code), m.note, `${ctx}: grado ${m.code} di ${spec.root}`);
  }
  if (spec.scale && spec.scale !== 'chromatic') {
    const names = new Set(res.marks.map(m => m.note));
    for (const n of names) ok(T.scaleNotes(spec.root, spec.scale).some(x => x.note === n), `${ctx}: ${n} non è nella scala`);
  }
  if (spec.play) checkPlay(spec.play, ctx + ' (ascolto)');
  if (spec.labels) ok(['note', 'interval', 'degree', 'none'].includes(spec.labels), `${ctx}: etichette sconosciute`);
}

/** Ricalcola il valore di un "check" e lo confronta. Restituisce il testo atteso nella risposta (o null). */
function runCheck(c, ctx) {
  const k = c.kind;
  const notesOf = (root, quality) => T.chordNotes(root, quality).map(x => x.note);
  switch (k) {
    case 'interval': eq(T.intervalBetween(c.from, c.to), c.is, `${ctx}: intervallo ${c.from}–${c.to}`); return T.INTERVALS[c.is].name;
    case 'intervalNumber': eq(T.INTERVALS[T.intervalBetween(c.from, c.to)].deg, c.is, `${ctx}: numero dell'intervallo ${c.from}–${c.to}`); return null;
    case 'semitones': eq(T.mod(T.pitchClass(c.to) - T.pitchClass(c.from), 12), c.is, `${ctx}: semitoni ${c.from}–${c.to}`); return c.is === 1 ? 'semitono' : c.is === 2 ? 'tono' : String(c.is);
    case 'semitonesOf': eq(T.INTERVALS[c.interval].semis, c.is, `${ctx}: semitoni di ${c.interval}`); return String(c.is);
    case 'transpose': eq(T.transpose(c.root, c.interval), c.is, `${ctx}: ${c.root} + ${c.interval}`); return `{${c.is}}`;
    case 'enharmonic': eq(T.pitchClass(c.a), T.pitchClass(c.b), `${ctx}: ${c.a} = ${c.b}`); ok(c.a[0] !== c.b[0], `${ctx}: enarmonici con lettere diverse`); return `{${c.b}}`;
    case 'degree': eq(T.scaleNotes(c.root, c.scale)[c.degree - 1].note, c.is, `${ctx}: grado ${c.degree} di ${c.root} ${c.scale}`); return `{${c.is}}`;
    case 'scaleSize': eq(T.SCALES[c.scale].formula.length, c.is, `${ctx}: note della scala`); return String(c.is);
    case 'signature': {
      const sig = T.keySignature(c.root, c.mode || 'major');
      const all = [...sig.sharps, ...sig.flats];
      if (c.count != null) eq(sig.count, c.count, `${ctx}: alterazioni di ${c.root}`);
      if (c.notes) eq(all, c.notes, `${ctx}: alterazioni di ${c.root}`);
      if (c.count != null) return c.count === 0 ? 'nessun' : String(c.count);
      return c.notes.map(n => `{${n}}`).join('|');
    }
    case 'formula': {
      const f = T.SCALES[c.scale].formula.map(x => T.INTERVALS[x].semis);
      const steps = [...f.slice(1), 12].map((x, i) => (x - f[i] === 2 ? 'T' : 'S')).join(' ');
      eq(steps, c.is, `${ctx}: formula di ${c.scale}`); return c.is;
    }
    case 'degreeStep': {
      const f = [...T.SCALES[c.scale].formula.map(x => T.INTERVALS[x].semis), 12];
      eq(f[c.from] - f[c.from - 1], c.is, `${ctx}: passo dal grado ${c.from}`); return c.is === 1 ? 'semitono|1 tasto' : 'tono|2 tasti';
    }
    case 'fret': eq(T.fretPc(c.string, c.fret), T.pitchClass(c.is), `${ctx}: corda ${c.string} tasto ${c.fret}`); return `{${c.is}}`;
    case 'circle': eq(T.circleStep(c.root, c.steps), c.is, `${ctx}: circolo da ${c.root}`); return `{${c.is}}`;
    case 'newSharp': {
      const a = T.keySignature(c.from).sharps, b = T.keySignature(c.to).sharps;
      eq(b.filter(x => !a.includes(x)), [c.is], `${ctx}: diesis nuovo di ${c.to}`); return `{${c.is}}`;
    }
    case 'keyFromFlats': {
      const keys = ['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Cb'].filter(r => JSON.stringify(T.keySignature(r).flats) === JSON.stringify(c.flats));
      eq(keys, [c.is], `${ctx}: tonalità con questi bemolli`); return `{${c.is}}`;
    }
    case 'relativeMinor': eq(T.relativeMinor(c.root), c.is, `${ctx}: relativa di ${c.root}`); return `{${c.is}}`;
    case 'chordInKey': {
      const sc = new Set(T.scaleNotes(c.key, 'major').map(x => x.note));
      eq(notesOf(c.root, c.chord).every(n => sc.has(n)), c.is, `${ctx}: ${c.root}${c.chord} in ${c.key}`); return c.is ? null : `{${c.root}}`;
    }
    case 'keyOfChords': {
      const all = c.chords.flatMap(([r, q]) => notesOf(r, q));
      eq(T.keysContaining(all), c.is, `${ctx}: tonalità degli accordi`); return c.is.map(x => `{${x}}`).join('|');
    }
    case 'formulaDiff': {
      const a = T.SCALES[c.a].formula, b = T.SCALES[c.b].formula;
      eq(a.map((x, i) => (x !== b[i] ? T.INTERVALS[x].deg : null)).filter(Boolean), c.is, `${ctx}: gradi diversi`); return null;
    }
    case 'chordDiff': {
      const a = notesOf(c.root, c.a), b = notesOf(c.root, c.b);
      const d = a.map((x, i) => (x !== b[i] ? [x, b[i]] : null)).filter(Boolean);
      eq(d, [c.is], `${ctx}: differenza tra gli accordi`); return `{${c.is[0]}}`;
    }
    case 'shape': {
      const d = T.fretMidi(c.to[0], c.to[1]) - T.fretMidi(c.from[0], c.from[1]);
      eq(d, T.INTERVALS[c.is].semis, `${ctx}: forma sul manico`); return T.INTERVALS[c.is].name;
    }
    case 'noMixedSignatures':
      for (const r of ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#', 'F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Cb']) {
        const s = T.keySignature(r); ok(!(s.sharps.length && s.flats.length), `${ctx}: ${r} ha diesis e bemolli`);
      }
      return null;
    default: ok(false, `${ctx}: tipo di check sconosciuto «${k}»`); return null;
  }
}

function answerHas(option, expected) {
  const o = option.toLowerCase();
  return expected.split('|').some(e => o.includes(e.toLowerCase()));
}

function checkQuestion(q, lessonId) {
  const ctx = `${lessonId} › ${q.id}`;
  ok(/^q\d+$/.test(q.id || ''), `${ctx}: id della domanda (q1, q2…)`);
  checkText(q.prompt, ctx); checkText(q.explain, ctx + ' (spiegazione)');
  ok(['choice', 'tap', 'listen'].includes(q.type), `${ctx}: tipo sconosciuto ${q.type}`);
  if (q.type === 'choice' || q.type === 'listen') {
    ok(Array.isArray(q.options) && q.options.length >= 2 && q.options.length <= 5, `${ctx}: da 2 a 5 opzioni`);
    ok(new Set(q.options).size === q.options.length, `${ctx}: opzioni ripetute`);
    ok(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length, `${ctx}: risposta fuori elenco`);
    q.options.forEach(o => checkText(o, ctx + ' (opzione)'));
  }
  if (q.type === 'choice') {
    for (const c of q.check || []) {
      const want = runCheck(c, ctx);
      if (want && c.answerCheck !== false) ok(answerHas(q.options[q.answer], want), `${ctx}: la risposta «${q.options[q.answer]}» non corrisponde al calcolo (${want})`);
    }
  }
  if (q.type === 'listen') {
    const r = checkPlay(q.play, ctx);
    if (!r) return;
    const right = q.options[q.answer];
    if (q.ask === 'interval') {
      const iv = q.play.interval;
      ok(iv, `${ctx}: per ask "interval" serve play.interval`);
      const names = [T.INTERVALS[iv].name, ...(NAME_ALIASES[iv] || [])];
      ok(names.some(n => right === n), `${ctx}: risposta «${right}» ma si sente ${T.INTERVALS[iv].name}`);
      // le altre opzioni devono essere intervalli diversi
      for (const [i, o] of q.options.entries()) if (i !== q.answer) ok(!names.includes(o), `${ctx}: due opzioni giuste`);
    } else if (q.ask === 'quality') {
      ok(q.play.chord, `${ctx}: per ask "quality" serve play.chord`);
      eq(right, T.CHORDS[q.play.chord].name, `${ctx}: qualità dell'accordo`);
    } else if (q.ask === 'direction') {
      const up = r.mode !== 'down';
      eq(right, up ? 'salgono' : 'scendono', `${ctx}: direzione`);
    } else ok(false, `${ctx}: "ask" mancante o sconosciuto (interval | quality | direction)`);
  }
  if (q.type === 'tap') {
    ok(q.target && (q.target.note || (q.target.root && q.target.interval)), `${ctx}: target mancante`);
    try {
      const sol = B.tapSolutions(q);
      ok(sol.length > 0, `${ctx}: nessuna posizione giusta nei tasti e nelle corde indicati`);
      for (const p of sol) eq(T.fretPc(p.string, p.fret), T.pitchClass(B.tapTarget(q.target)), `${ctx}: soluzione`);
    } catch (e) { ok(false, `${ctx}: ${e.message}`); }
    if (q.fretboard) checkFretboard(q.fretboard, ctx);
  }
  if (q.fretboard && q.type !== 'tap') checkFretboard(q.fretboard, ctx);
}

for (const p of manifest.paths) {
  ok(p.title, `Percorso ${p.id}: titolo mancante`);
  for (const file of p.lessons) {
    const fpath = join(LESSON_DIR, file);
    if (!ok(existsSync(fpath), `File mancante: ${file}`)) continue;
    let l;
    try { l = JSON.parse(readFileSync(fpath, 'utf8')); } catch (e) { ok(false, `${file}: JSON non valido (${e.message})`); continue; }
    const ctx = l.id || file;
    ok(/^[a-z0-9-]+$/.test(l.id || ''), `${file}: id non valido (solo minuscole, numeri e trattini)`);
    ok(!lessons[l.id], `${file}: id ripetuto ${l.id}`);
    ok(file.endsWith('/' + l.id + '.json'), `${file}: il nome del file deve essere <id>.json`);
    lessons[l.id] = l; where[l.id] = p.id;
    checkText(l.title, ctx + ' (titolo)');
    ok(Array.isArray(l.blocks) && l.blocks.length, `${ctx}: nessun blocco`);
    const qs = l.questions || [];
    ok(qs.length >= 2 && qs.length <= 3, `${ctx}: servono 2-3 domande (trovate ${qs.length})`);
    ok(new Set(qs.map(q => q.id)).size === qs.length, `${ctx}: id delle domande ripetuti`);
    let words = 0;
    for (const [i, b] of (l.blocks || []).entries()) {
      const bctx = `${ctx} › blocco ${i + 1} (${b.type})`;
      ok(BLOCKS.includes(b.type), `${bctx}: tipo di blocco sconosciuto`);
      if (b.type === 'text' || b.type === 'tip') { checkText(b.text, bctx); words += b.text.split(/\s+/).length; }
      if (b.type === 'fretboard') { checkFretboard(b, bctx); checkText(b.caption, bctx); }
      if (b.type === 'listen') for (const it of b.items || [b]) { checkPlay(it.play, bctx); checkText(it.label, bctx); }
      if (b.type === 'songs') for (const s of b.items || []) {
        ok(s.title && s.artist, `${bctx}: brano senza titolo o artista`);
        checkText(s.listen, bctx);
        songs.push({ lesson: l.id, ...s });
      }
    }
    if (words > 330) warnings.push(`${ctx}: testo lungo (${words} parole): la lettura dovrebbe stare in 1-2 minuti`);
    qs.forEach(q => checkQuestion(q, l.id));
  }
}
// requires: esistono, non creano cicli
for (const [id, l] of Object.entries(lessons)) {
  for (const r of l.requires || []) ok(lessons[r], `${id}: requires «${r}» non esiste`);
}
const visiting = new Set(), visited = new Set();
function dfs(id, chain) {
  if (visiting.has(id)) { ok(false, `Ciclo di requires: ${[...chain, id].join(' → ')}`); return; }
  if (visited.has(id)) return;
  visiting.add(id);
  const p = manifest.paths.find(x => x.id === where[id]);
  const prev = p.lessons.map(f => f.split('/').pop().replace(/\.json$/, '')).indexOf(id);
  const deps = [...(lessons[id].requires || [])];
  if (prev > 0) deps.push(p.lessons[prev - 1].split('/').pop().replace(/\.json$/, ''));
  for (const d of deps) if (lessons[d]) dfs(d, [...chain, id]);
  visiting.delete(id); visited.add(id);
}
Object.keys(lessons).forEach(id => dfs(id, []));

/* ---------- Esito ---------- */
const byPath = manifest.paths.map(p => `${p.id}: ${p.lessons.length}`).join(', ');
console.log(`Lezioni: ${Object.keys(lessons).length} (${byPath})`);
console.log(`Controlli eseguiti: ${checks}`);
if (process.argv.includes('--brani')) {
  console.log('\nBrani citati:');
  for (const s of songs) console.log(`- ${s.title} — ${s.artist} (${s.lesson}): ${s.listen}`);
}
for (const w of warnings) console.log('Avviso: ' + w);
if (errors.length) {
  console.error(`\n${errors.length} errori:`);
  for (const e of errors) console.error(' ✗ ' + e);
  process.exit(1);
}
console.log('Tutto corretto.');
