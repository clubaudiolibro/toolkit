/**
 * theory.js — motore di teoria musicale (calcolata, mai scritta a memoria).
 * Note, intervalli, scale, accordi, tonalità, gradi e note del manico, con lo spelling enarmonico corretto
 * (F# maggiore contiene E#, A7 = A C# E G).
 * Nessun riferimento al DOM: lo usano l'app e i test automatici (test/*.test.mjs).
 *
 * Nomi delle note: lettera + alterazioni, in notazione anglosassone: "C", "F#", "Bb", "F##", "Bbb".
 * Con l'ottava (per l'audio): "C3", "F#4". C4 = Do centrale = MIDI 60.
 */

export const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const NATURAL = [0, 2, 4, 5, 7, 9, 11];
const ITALIAN = { C: 'Do', D: 'Re', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' };

/* ---------- Note ---------- */

/** "F#" → { letter: 3, acc: 1, pc: 6, name: "F#" }; null se non valida. */
export function parseNote(name) {
  const m = /^([A-G])(##|#|bb|b)?$/.exec(String(name || '').trim());
  if (!m) return null;
  const letter = LETTERS.indexOf(m[1]);
  const acc = accValue(m[2] || '');
  return { letter, acc, pc: mod(NATURAL[letter] + acc, 12), name: m[1] + (m[2] || '') };
}

/** "C3" → 48. Funziona anche con alterazioni ("Bb2"). */
export function parsePitch(str) {
  const m = /^([A-G](?:##|#|bb|b)?)(-?\d)$/.exec(String(str || '').trim());
  if (!m) return null;
  const n = parseNote(m[1]);
  return 12 * (Number(m[2]) + 1) + NATURAL[n.letter] + n.acc;
}

export function pitchClass(name) { const n = parseNote(name); return n ? n.pc : null; }

export function noteName(letter, acc) {
  const l = LETTERS[mod(letter, 7)];
  return l + accString(acc);
}

function accValue(s) { return s === '#' ? 1 : s === '##' ? 2 : s === 'b' ? -1 : s === 'bb' ? -2 : 0; }
function accString(a) { return a === 1 ? '#' : a === 2 ? '##' : a === -1 ? 'b' : a === -2 ? 'bb' : ''; }
export function mod(a, n) { return ((a % n) + n) % n; }

/** Nome della nota nella notazione scelta: "anglo" (C, F#, Bb) o "it" (Do, Fa#, Sib). */
export function formatNote(name, notation) {
  const n = parseNote(name);
  if (!n) return String(name);
  if (notation !== 'it') return n.name;
  return ITALIAN[LETTERS[n.letter]] + accString(n.acc);
}

/** Ottava → nome con l'indice scientifico solo dove serve (audio, debug). */
export function midiToName(midi, preferFlat = false) {
  const pc = mod(midi, 12);
  const name = (preferFlat ? FLAT_NAMES : SHARP_NAMES)[pc];
  return name + (Math.floor(midi / 12) - 1);
}
const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

export function midiToFreq(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }

/* ---------- Intervalli ---------- */

/**
 * Codici degli intervalli (come gradi rispetto alla scala maggiore):
 * deg = numero (1..8), semis = semitoni, name = nome italiano, short = sigla.
 * Sigle: M maggiore, m minore, G giusta, A aumentata, d diminuita.
 */
export const INTERVALS = {
  '1':  { deg: 1, semis: 0,  name: 'unisono',          short: '1' },
  'b2': { deg: 2, semis: 1,  name: 'seconda minore',   short: '2m' },
  '2':  { deg: 2, semis: 2,  name: 'seconda maggiore', short: '2M' },
  '#2': { deg: 2, semis: 3,  name: 'seconda aumentata', short: '2A' },
  'b3': { deg: 3, semis: 3,  name: 'terza minore',     short: '3m' },
  '3':  { deg: 3, semis: 4,  name: 'terza maggiore',   short: '3M' },
  '4':  { deg: 4, semis: 5,  name: 'quarta giusta',    short: '4G' },
  '#4': { deg: 4, semis: 6,  name: 'quarta aumentata', short: '4A' },
  'b5': { deg: 5, semis: 6,  name: 'quinta diminuita', short: '5d' },
  '5':  { deg: 5, semis: 7,  name: 'quinta giusta',    short: '5G' },
  '#5': { deg: 5, semis: 8,  name: 'quinta aumentata', short: '5A' },
  'b6': { deg: 6, semis: 8,  name: 'sesta minore',     short: '6m' },
  '6':  { deg: 6, semis: 9,  name: 'sesta maggiore',   short: '6M' },
  'bb7': { deg: 7, semis: 9, name: 'settima diminuita', short: '7d' },
  'b7': { deg: 7, semis: 10, name: 'settima minore',   short: '7m' },
  '7':  { deg: 7, semis: 11, name: 'settima maggiore', short: '7M' },
  '8':  { deg: 8, semis: 12, name: 'ottava',           short: '8' },
};

/** Nota che sta all'intervallo `code` sopra `root` (con l'ortografia giusta: G + 3 = B, F + 4 = Bb). */
export function transpose(root, code) {
  const r = parseNote(root);
  const iv = INTERVALS[code];
  if (!r || !iv) throw new Error(`Nota o intervallo non validi: ${root} ${code}`);
  const letter = r.letter + iv.deg - 1;
  const wanted = NATURAL[r.letter] + r.acc + iv.semis;           // semitoni assoluti da C
  const natural = NATURAL[mod(letter, 7)] + 12 * Math.floor(letter / 7);
  const acc = wanted - natural;
  if (acc < -2 || acc > 2) throw new Error(`Alterazione impossibile: ${root} + ${code}`);
  return noteName(letter, acc);
}

/** Intervallo ascendente tra due note (nomi senza ottava), entro l'ottava: es. ("C","E") → "3". */
export function intervalBetween(a, b) {
  const x = parseNote(a), y = parseNote(b);
  if (!x || !y) return null;
  const deg = mod(y.letter - x.letter, 7) + 1;
  const semis = mod(y.pc - x.pc, 12);
  for (const [code, iv] of Object.entries(INTERVALS)) {
    if (iv.deg === deg && iv.semis === semis) return code;
  }
  return null;
}

/** Codice di intervallo "semplice" a partire dai semitoni (0..12), con l'ortografia più comune. */
export const SEMITONE_CODES = ['1', 'b2', '2', 'b3', '3', '4', 'b5', '5', 'b6', '6', 'b7', '7', '8'];
export function codeFromSemitones(s) { return SEMITONE_CODES[s] || null; }

/** Sigla da mostrare sul manico in modalità "grado" (1, b3, 5…) o "intervallo" (1, 3m, 5G…). */
export function degreeLabel(code) { return code === '8' ? '1' : code; }
export function intervalLabel(code) { return code === '1' || code === '8' ? 'T' : (INTERVALS[code] ? INTERVALS[code].short : code); }

/* ---------- Scale e accordi ---------- */

export const SCALES = {
  major:      { name: 'maggiore',            formula: ['1', '2', '3', '4', '5', '6', '7'] },
  minor:      { name: 'minore naturale',     formula: ['1', '2', 'b3', '4', '5', 'b6', 'b7'] },
  pentaMinor: { name: 'pentatonica minore',  formula: ['1', 'b3', '4', '5', 'b7'] },
  pentaMajor: { name: 'pentatonica maggiore', formula: ['1', '2', '3', '5', '6'] },
  blues:      { name: 'blues',               formula: ['1', 'b3', '4', 'b5', '5', 'b7'] },
  chromatic:  { name: 'cromatica',           formula: null },
};

export const CHORDS = {
  maj:  { name: 'maggiore',             symbol: '',     formula: ['1', '3', '5'] },
  min:  { name: 'minore',               symbol: 'm',    formula: ['1', 'b3', '5'] },
  dim:  { name: 'diminuito',            symbol: 'dim',  formula: ['1', 'b3', 'b5'] },
  dom7: { name: 'settima di dominante', symbol: '7',    formula: ['1', '3', '5', 'b7'] },
  maj7: { name: 'settima maggiore',     symbol: 'maj7', formula: ['1', '3', '5', '7'] },
  min7: { name: 'minore settima',       symbol: 'm7',   formula: ['1', 'b3', '5', 'b7'] },
  m7b5: { name: 'semidiminuito',        symbol: 'm7b5', formula: ['1', 'b3', 'b5', 'b7'] },
};

/**
 * Note di una formula a partire da una tonica: [{ code, note }].
 * Nelle scale una doppia alterazione si evita con l'enarmonico (blues di Eb: A invece di Bbb);
 * con strict = true (accordi) lo spelling resta quello teorico: ogni nota sulla sua lettera.
 */
export function spell(root, formula, strict = false) {
  return formula.map(code => {
    let note = transpose(root, code);
    if (!strict && /##|bb/.test(note) && ALT[code]) { code = ALT[code]; note = transpose(root, code); }
    return { code, note };
  });
}
const ALT = { b5: '#4', '#4': 'b5', '#5': 'b6', b6: '#5' };

export function scaleNotes(root, scale) {
  const s = SCALES[scale];
  if (!s) throw new Error('Scala sconosciuta: ' + scale);
  if (!s.formula) return chromaticFrom(root);
  return spell(root, s.formula);
}

export function chordNotes(root, quality) {
  const c = CHORDS[quality];
  if (!c) throw new Error('Accordo sconosciuto: ' + quality);
  return spell(root, c.formula, true);
}

const hasDouble = notes => notes.some(n => /##|bb/.test(n));
const accCount = notes => notes.reduce((t, n) => t + (n.length - 1), 0);

/**
 * Ortografia della fondamentale di un accordo per una classe di nota (0..11):
 * si evitano le doppie alterazioni e, a parità, si sceglie la scrittura con meno alterazioni
 * (es. pc 3 diminuito → D#dim = D# F# A, non Ebdim = Eb Gb Bbb).
 */
export function chordRootFor(pc, quality) {
  const pref = tonicFor(pc, ['min', 'min7', 'dim', 'm7b5'].includes(quality) ? 'min' : 'maj');
  const cands = [pref, SHARP_NAMES[mod(pc, 12)], FLAT_NAMES[mod(pc, 12)]].filter((x, i, a) => a.indexOf(x) === i);
  let best = null;
  for (const r of cands) {
    const notes = chordNotes(r, quality).map(x => x.note);
    const score = (hasDouble(notes) ? 100 : 0) + accCount(notes);
    if (!best || score < best.score) best = { root: r, score };
  }
  return best.root;
}

/** Sigla dell'accordo: "A7", "F#m7b5", "Bbmaj7". */
export function chordSymbol(root, quality) { return root + CHORDS[quality].symbol; }

/** Scala cromatica: diesis salendo (come si scrive di solito salendo). */
function chromaticFrom(root) {
  const r = parseNote(root);
  const out = [];
  for (let i = 0; i < 12; i++) {
    const pc = mod(r.pc + i, 12);
    const note = i === 0 ? r.name : SHARP_NAMES[pc];
    out.push({ code: i === 0 ? '1' : intervalBetween(r.name, note), note });
  }
  return out;
}

/**
 * Ortografia della tonica per ciascuna delle 12 note, secondo il tipo di scala/accordo.
 * Maggiore: si sceglie la tonalità con meno alterazioni (Db e non C#, Bb e non A#); per il 6 si usa F#.
 * Minore: stessa regola sulla relativa maggiore (C# minore, G# minore, Eb minore, Bb minore).
 */
export const TONICS = {
  majorish: ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'],
  minorish: ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'],
};
export function tonicFor(pc, kind) {
  const minor = ['minor', 'pentaMinor', 'blues', 'min', 'min7'].includes(kind);
  return (minor ? TONICS.minorish : TONICS.majorish)[mod(pc, 12)];
}

/* ---------- Tonalità ---------- */

/** Alterazioni in chiave di una tonalità maggiore (o minore naturale con mode "minor"). */
export function keySignature(root, mode = 'major') {
  const notes = scaleNotes(root, mode === 'minor' ? 'minor' : 'major').map(x => x.note);
  const sharps = notes.filter(n => n.includes('#'));
  const flats = notes.filter(n => /^[A-G]b/.test(n));
  // ordine canonico: diesis F C G D A E B, bemolli B E A D G C F
  const ORDER_S = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
  const ORDER_F = ['B', 'E', 'A', 'D', 'G', 'C', 'F'];
  sharps.sort((a, b) => ORDER_S.indexOf(a[0]) - ORDER_S.indexOf(b[0]));
  flats.sort((a, b) => ORDER_F.indexOf(a[0]) - ORDER_F.indexOf(b[0]));
  return { sharps, flats, count: sharps.length + flats.length };
}

/** Relativa minore di una tonalità maggiore (6° grado) e relativa maggiore di una minore (3° grado minore). */
export function relativeMinor(majorRoot) { return transpose(majorRoot, '6'); }
export function relativeMajor(minorRoot) { return transpose(minorRoot, 'b3'); }

/** Giro delle quinte a partire da C: n passi (positivi = quinte sopra, negativi = quinte sotto / quarte sopra). */
export function circleStep(root, steps) {
  let r = root;
  for (let i = 0; i < Math.abs(steps); i++) r = transpose(r, steps > 0 ? '5' : '4');
  return r;
}

/** Tonalità maggiore (tra le 15 con al massimo 7 alterazioni) che contiene tutte le note date. */
export function keysContaining(notes) {
  const out = [];
  for (const root of ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#', 'F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Cb']) {
    const pcs = new Set(scaleNotes(root, 'major').map(x => pitchClass(x.note)));
    if (notes.every(n => pcs.has(pitchClass(n)))) out.push(root);
  }
  return out;
}

/** Le 12 tonalità maggiori usate negli esercizi, dalle più semplici (C G D A E F) alle altre. */
export const MAJOR_KEYS = ['C', 'G', 'D', 'A', 'E', 'F', 'Bb', 'B', 'Eb', 'Ab', 'F#', 'Db'];

/** Numeri romani dei gradi della scala maggiore (con la qualità dell'accordo: maiuscolo = maggiore). */
export const ROMAN = ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'];

/** Qualità di una triade data dalle sue note (o null se non è maggiore, minore o diminuita). */
export function triadQuality(notes) {
  const [r, t, f] = notes;
  const a = intervalBetween(r, t), b = intervalBetween(r, f);
  if (a === '3' && b === '5') return 'maj';
  if (a === 'b3' && b === '5') return 'min';
  if (a === 'b3' && b === 'b5') return 'dim';
  return null;
}

/** Accordi (triadi) costruiti su ogni grado di una tonalità maggiore, calcolati sovrapponendo terze. */
export function diatonicTriads(key) {
  const sc = scaleNotes(key, 'major').map(x => x.note);
  return sc.map((root, i) => {
    const notes = [root, sc[(i + 2) % 7], sc[(i + 4) % 7]];
    return { degree: i + 1, roman: ROMAN[i], root, notes, quality: triadQuality(notes) };
  });
}

/* ---------- Intervalli per gli esercizi ---------- */

/**
 * Intervalli da 2a minore a ottava (12, il tritono una volta sola).
 * id = codice usato negli esercizi e nei record; codes = codici di teoria accettati (il tritono è 4A o 5d).
 */
export const TRAIN_INTERVALS = [
  { id: 'b2', codes: ['b2'], semis: 1, short: '2m', name: 'seconda minore' },
  { id: '2', codes: ['2'], semis: 2, short: '2M', name: 'seconda maggiore' },
  { id: 'b3', codes: ['b3'], semis: 3, short: '3m', name: 'terza minore' },
  { id: '3', codes: ['3'], semis: 4, short: '3M', name: 'terza maggiore' },
  { id: '4', codes: ['4'], semis: 5, short: '4G', name: 'quarta giusta' },
  { id: 'tt', codes: ['#4', 'b5'], semis: 6, short: '4A/5d', name: 'tritono (4a aumentata / 5a diminuita)' },
  { id: '5', codes: ['5'], semis: 7, short: '5G', name: 'quinta giusta' },
  { id: 'b6', codes: ['b6'], semis: 8, short: '6m', name: 'sesta minore' },
  { id: '6', codes: ['6'], semis: 9, short: '6M', name: 'sesta maggiore' },
  { id: 'b7', codes: ['b7'], semis: 10, short: '7m', name: 'settima minore' },
  { id: '7', codes: ['7'], semis: 11, short: '7M', name: 'settima maggiore' },
  { id: '8', codes: ['8'], semis: 12, short: '8', name: 'ottava' },
];
export const trainInterval = id => TRAIN_INTERVALS.find(x => x.id === id) || null;
export const trainIntervalByCode = code => TRAIN_INTERVALS.find(x => x.codes.includes(code)) || null;

/** I 12 pulsanti delle note: per le alterazioni entrambe le grafie (C#/Db). */
export const NOTE_BUTTONS = [
  { pc: 0, names: ['C'] }, { pc: 1, names: ['C#', 'Db'] }, { pc: 2, names: ['D'] }, { pc: 3, names: ['D#', 'Eb'] },
  { pc: 4, names: ['E'] }, { pc: 5, names: ['F'] }, { pc: 6, names: ['F#', 'Gb'] }, { pc: 7, names: ['G'] },
  { pc: 8, names: ['G#', 'Ab'] }, { pc: 9, names: ['A'] }, { pc: 10, names: ['A#', 'Bb'] }, { pc: 11, names: ['B'] },
];

/** Stessa nota scritta allo stesso modo? (lettera e alterazione) */
export function sameSpelling(a, b) { const x = parseNote(a), y = parseNote(b); return !!x && !!y && x.name === y.name; }

/* ---------- Manico ---------- */

/** Corde: 1 = Mi cantino (E4) … 6 = Mi grave (E2). Accordatura standard. */
export const STRINGS = { 1: 64, 2: 59, 3: 55, 4: 50, 5: 45, 6: 40 };
export const STRING_NOTES = { 1: 'E', 2: 'B', 3: 'G', 4: 'D', 5: 'A', 6: 'E' };
export const FRETS = 15;

export function fretMidi(string, fret) { return STRINGS[string] + fret; }
export function fretPc(string, fret) { return mod(STRINGS[string] + fret, 12); }

/**
 * Posizioni sul manico delle note (nomi) date, con il loro codice di intervallo.
 * opts: { frets: [da, a], strings: [1..6] }
 */
export function positionsFor(items, opts = {}) {
  const [f0, f1] = opts.frets || [0, FRETS];
  const strings = opts.strings || [1, 2, 3, 4, 5, 6];
  const byPc = new Map(items.map(it => [pitchClass(it.note), it]));
  const out = [];
  for (const s of strings) {
    for (let f = f0; f <= f1; f++) {
      const it = byPc.get(fretPc(s, f));
      if (it) out.push({ string: s, fret: f, note: it.note, code: it.code });
    }
  }
  return out;
}

/** Nome di una nota del manico nella tonalità data (es. in F maggiore il 6° tasto della corda B è Bb... ), altrimenti con diesis. */
export function nameAt(string, fret, contextNotes) {
  const pc = fretPc(string, fret);
  if (contextNotes) {
    const hit = contextNotes.find(n => pitchClass(n) === pc);
    if (hit) return hit;
  }
  return SHARP_NAMES[pc];
}

/** Ruolo per il colore: tonica, terza, quinta, settima, altro. */
export function roleOf(code) {
  if (!code) return 'other';
  if (code === '1' || code === '8') return 'root';
  const deg = INTERVALS[code] ? INTERVALS[code].deg : null;
  if (deg === 3) return 'third';
  if (deg === 5) return 'fifth';
  if (deg === 7) return 'seventh';
  return 'other';
}
