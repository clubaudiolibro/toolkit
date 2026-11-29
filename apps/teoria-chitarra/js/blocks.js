/**
 * blocks.js — traduce le configurazioni delle lezioni (manico e ascolto) in note concrete.
 * Senza DOM: lo usa anche lo script di verifica.
 */
import {
  parseNote, parsePitch, scaleNotes, chordNotes, positionsFor, nameAt, intervalBetween,
  transpose, INTERVALS, CHORDS, SCALES, pitchClass, STRING_NOTES,
} from './theory.js';

/**
 * Note evidenziate di un blocco "fretboard" (o della configurazione di una domanda).
 * Restituisce { marks: [{ string, fret, note, code }], context: [nomi delle note] }.
 */
export function resolveMarks(spec) {
  const frets = spec.frets || [0, 15];
  const strings = spec.strings || [1, 2, 3, 4, 5, 6];
  const root = spec.root || null;
  let items = null;
  if (spec.scale) items = scaleNotes(root, spec.scale);
  else if (spec.chord) items = chordNotes(root, spec.chord);
  else if (spec.notes) items = spec.notes.map(n => ({ note: n, code: root ? intervalBetween(root, n) : null }));
  const context = items ? items.map(i => i.note) : (root ? scaleNotes(root, 'major').map(i => i.note) : null);

  let marks = [];
  if (items) marks = positionsFor(items, { frets, strings });
  if (spec.positions) {
    for (const p of spec.positions) {
      const note = p.note || nameAt(p.s, p.f, context);
      marks.push({ string: p.s, fret: p.f, note, code: p.code || (root ? intervalBetween(root, note) : null), label: p.label, dim: !!p.dim });
    }
  }
  if (spec.colors === 'none') marks = marks.map(m => ({ ...m, role: 'other' }));
  else if (spec.colors === 'root') marks = marks.map(m => (m.code === '1' ? m : { ...m, role: 'other' }));
  if (spec.only) {                 // solo alcune posizioni tra quelle calcolate: [{ s, f }]
    const keep = new Set(spec.only.map(p => p.s + ':' + p.f));
    marks = marks.filter(m => keep.has(m.string + ':' + m.fret));
  }
  return { marks, context };
}

/**
 * Note da suonare per una configurazione "play". shift = semitoni di trasporto (per variare i ripassi).
 * Restituisce { notes: [midi], mode } con mode 'seq' | 'arp' | 'block' | 'up' | 'down' | 'harmonic'.
 */
export function resolvePlay(spec, shift = 0) {
  if (spec.note) return { notes: [parsePitch(spec.note) + shift], mode: 'seq' };
  if (spec.notes) return { notes: spec.notes.map(n => parsePitch(n) + shift), mode: spec.mode || 'seq' };
  if (spec.positions) {
    const open = { 1: 64, 2: 59, 3: 55, 4: 50, 5: 45, 6: 40 };
    return { notes: spec.positions.map(p => open[p.s] + p.f + shift), mode: spec.mode || 'seq' };
  }
  const r = parsePitch(spec.root);
  if (r == null) throw new Error('Nota di partenza non valida: ' + spec.root);
  const root = r + shift;
  if (spec.interval) {
    const iv = INTERVALS[spec.interval];
    if (!iv) throw new Error('Intervallo sconosciuto: ' + spec.interval);
    return { notes: [root, root + iv.semis], mode: spec.mode || 'up' };
  }
  if (spec.chord) {
    const c = CHORDS[spec.chord];
    if (!c) throw new Error('Accordo sconosciuto: ' + spec.chord);
    return { notes: c.formula.map(code => root + INTERVALS[code].semis), mode: spec.mode || 'arp' };
  }
  if (spec.scale) {
    const s = SCALES[spec.scale];
    if (!s) throw new Error('Scala sconosciuta: ' + spec.scale);
    const semis = s.formula ? s.formula.map(code => INTERVALS[code].semis) : [...Array(12).keys()];
    const up = [...semis.map(x => root + x), root + 12];
    return { notes: spec.mode === 'down' ? up.reverse() : up, mode: 'seq' };
  }
  throw new Error('Configurazione di ascolto non valida');
}

/** Bersaglio di una domanda "tocca sul manico": nome della nota da trovare. */
export function tapTarget(target) {
  if (target.note) return target.note;
  return transpose(target.root, target.interval);
}

/** Posizioni giuste per una domanda "tocca sul manico". */
export function tapSolutions(q) {
  const note = tapTarget(q.target);
  const pc = pitchClass(note);
  const [f0, f1] = q.frets || [0, 12];
  const strings = q.strings || [1, 2, 3, 4, 5, 6];
  const out = [];
  for (const s of strings) for (let f = f0; f <= f1; f++) {
    if ((({ 1: 64, 2: 59, 3: 55, 4: 50, 5: 45, 6: 40 })[s] + f) % 12 === pc) out.push({ string: s, fret: f, note });
  }
  return out;
}

export { parseNote, STRING_NOTES };
