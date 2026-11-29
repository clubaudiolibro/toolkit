#!/usr/bin/env node
/**
 * verifica.mjs — controllo automatico di Music Theory.
 *
 *   node apps/music-theory/test/verifica.mjs
 *
 * 1. Teoria: note del manico, scale, intervalli e alterazioni, confrontati con regole indipendenti.
 * 2. Regole: sblocco dei percorsi e delle lezioni, ripasso a scatole.
 * 3. Contenuti: ogni lezione di lezioni/ (formato, segnaposto delle note, manico, ascolto, domande).
 *    Le risposte delle domande con "check" vengono RICALCOLATE e confrontate con quella indicata.
 *
 * Esce con codice 1 se trova errori (lo usa anche GitHub, vedi .github/workflows/music-theory.yml).
 */
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as T from '../js/theory.js';
import * as B from '../js/blocks.js';
import * as P from '../js/progress.js';
import { UNLOCK, REVIEW_INTERVALS, FREE_ORDER } from '../js/config.js';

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
    eq(T.scaleNotes(rel, 'minor').map(x => x.note).sort(), T.scaleNotes(r, 'major').map(x => x.note).sort(), `Relativa di ${r}`);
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
   1b. ARMONIA (accordi, gradi, progressioni) — calcolata qui, indipendente da CHORDS
   ===================================================================== */
// Formule delle triadi e degli accordi usati nelle lezioni di Accordi e armonia
const H_CHORDS = {
  maj: ['1', '3', '5'], min: ['1', 'b3', '5'], dim: ['1', 'b3', 'b5'], aug: ['1', '3', '#5'], '5': ['1', '5'],
  maj7: ['1', '3', '5', '7'], dom7: ['1', '3', '5', 'b7'], min7: ['1', 'b3', '5', 'b7'],
  // blocco 2: semidiminuito (m7b5, ø), sospesi, add9 (il 9 è il 2 un'ottava sopra) e sesta
  m7b5: ['1', 'b3', 'b5', 'b7'], sus2: ['1', '2', '5'], sus4: ['1', '4', '5'], add9: ['1', '3', '5', '2'], '6': ['1', '3', '5', '6'],
};
const H_SYM = { maj: '', min: 'm', dim: 'dim', aug: 'aug', '5': '5', maj7: 'maj7', dom7: '7', min7: 'm7', m7b5: 'm7b5', sus2: 'sus2', sus4: 'sus4', add9: 'add9', '6': '6' };
/** Triade su cui poggia un accordo di settima (per maiuscolo/minuscolo dei gradi). */
const H_TRIAD = { maj7: 'maj', dom7: 'maj', min7: 'min', m7b5: 'dim' };
const H_SEVENTHS = ['maj7', 'dom7', 'min7', 'm7b5'];
const H_QNAME = { maj: 'maggiore', min: 'minore', dim: 'diminuito', aug: 'aumentato', '5': 'power chord' };
const H_MODES = { major: T.SCALES.major.formula, minor: T.SCALES.minor.formula, mixolydian: ['1', '2', '3', '4', '5', '6', 'b7'] };
const H_KEYS = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#', 'F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Cb'];
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const semisOf = code => T.INTERVALS[code].semis;
const hSpell = (root, q) => H_CHORDS[q].map(c => T.transpose(root, c));
const hName = (root, q, bass) => `{${root}}${H_SYM[q]}` + (bass && T.pitchClass(bass) !== T.pitchClass(root) ? `/{${bass}}` : '');
/** Riconosce un accordo dalle sue note (qualsiasi ordine, note ripetute ammesse): { root, quality } o null. */
function hIdentify(notes) {
  const pcs = [...new Set(notes.map(n => (typeof n === 'number' ? T.mod(n, 12) : T.pitchClass(n))))];
  for (const r of pcs) {
    const set = pcs.map(p => T.mod(p - r, 12)).sort((a, b) => a - b).join(',');
    for (const [q, f] of Object.entries(H_CHORDS)) {
      if (f.map(semisOf).sort((a, b) => a - b).join(',') === set) return { rootPc: r, quality: q };
    }
  }
  return null;
}
/**
 * Le note (nomi o MIDI) formano esattamente l'accordo root+quality? (tutte e solo le sue note,
 * ripetizioni ammesse; `omit` = gradi tolti, es. ["5"] nelle forme a tre note).
 * Serve per gli accordi con due nomi possibili ({C}6 = {A}m7, {C}sus2 = {G}sus4): si controlla quello dichiarato.
 */
function hMatch(notes, root, q, omit = []) {
  const pcs = new Set(notes.map(n => (typeof n === 'number' ? T.mod(n, 12) : T.pitchClass(n))));
  const want = new Set(H_CHORDS[q].filter(c => !omit.includes(c)).map(c => T.mod(T.pitchClass(root) + semisOf(c), 12)));
  return pcs.size === want.size && [...want].every(p => pcs.has(p));
}
/** Accordo costruito per terze sul grado `degree` (1..7) di una scala a sette note: triade (size 3) o settima (size 4). */
function hDiatonic(key, mode, degree, size = 3) {
  const sc = H_MODES[mode].map(c => T.transpose(key, c));
  const notes = [0, 2, 4, 6].slice(0, size).map(k => sc[(degree - 1 + k) % 7]);
  const id = hIdentify(notes);
  return { root: notes[0], quality: id && T.pitchClass(notes[0]) === id.rootPc ? id.quality : null, notes };
}
/** Numero romano di un accordo in una tonalità maggiore: maiuscolo = maggiore, minuscolo = minore, ° = diminuito. */
function hRoman(key, root, q) {
  const code = T.intervalBetween(key, root);
  const deg = T.INTERVALS[code].deg;
  const diff = semisOf(code) - semisOf(T.SCALES.major.formula[deg - 1]);
  const acc = diff === -1 ? 'b' : diff === 1 ? '#' : '';
  let r = ROMAN[deg - 1];
  const tq = H_TRIAD[q] || q;
  if (tq === 'min' || tq === 'dim') r = r.toLowerCase();
  if (H_TRIAD[q]) return acc + r + (q === 'maj7' ? 'maj7' : q === 'm7b5' ? 'ø7' : '7');
  return acc + r + (q === 'dim' ? '°' : q === 'aug' ? '+' : '');
}
/**
 * "bVII", "ii7", "V7", "Imaj7", "viiø7" in una tonalità → { root, quality }.
 * Verifica che i gradi senza alterazione abbiano il maiuscolo/minuscolo della scala `mode` (default maggiore).
 * Settime: maj7 (maiuscolo), 7 (maiuscolo = di dominante, minuscolo = minore settima), ø7 (semidiminuito).
 * Un accordo «7» maiuscolo è accettato anche dove la scala ha la triade maggiore (I7, IV7 del blues).
 */
function hFromRoman(key, roman, ctx, mode = 'major') {
  const m = /^(b|#)?(VII|VI|V|IV|III|II|I|vii|vi|v|iv|iii|ii|i)(°|\+|maj7|ø7|7)?$/.exec(roman);
  if (!ok(m, `${ctx}: numero romano non valido «${roman}»`)) return null;
  const deg = ROMAN.indexOf(m[2].toUpperCase()) + 1;
  const upper = m[2] === m[2].toUpperCase();
  const quality = m[3] === '°' ? 'dim' : m[3] === '+' ? 'aug' : m[3] === 'maj7' ? 'maj7' : m[3] === 'ø7' ? 'm7b5'
    : m[3] === '7' ? (upper ? 'dom7' : 'min7') : upper ? 'maj' : 'min';
  ok(!(m[3] === 'maj7' && !upper) && !(m[3] === 'ø7' && upper), `${ctx}: «${roman}» maiuscolo/minuscolo`);
  const seventh = H_SEVENTHS.includes(quality);
  const base = T.SCALES.major.formula[deg - 1];
  const code = (m[1] || '') + base;                       // es. b + 7 = b7, # + 4 = #4
  if (!ok(T.INTERVALS[code], `${ctx}: grado alterato non previsto «${roman}»`)) return null;
  const root = T.transpose(key, code);
  // l'accordo deve esistere in una delle scale della tonica: maggiore, minore naturale o mixolidia
  const inSomeMode = Object.keys(H_MODES).some(md => {
    const d = hDiatonic(key, md, deg, seventh ? 4 : 3);
    if (T.pitchClass(d.root) !== T.pitchClass(root)) return false;
    if (d.quality === quality) return true;
    return quality === 'dom7' && hDiatonic(key, md, deg).quality === 'maj';
  });
  ok(inSomeMode, `${ctx}: ${roman} in ${key} non è un accordo della scala maggiore, minore o mixolidia`);
  if (!m[1]) eq(hDiatonic(key, mode, deg).quality, H_TRIAD[quality] || quality, `${ctx}: ${roman} in ${key}, maiuscolo/minuscolo`);
  return { root, quality };
}
/** Blues di 12 battute: gradi di ogni battuta. quick = quick change (IV alla battuta 2); turnaround = V alla battuta 12. */
function hBlues(key, mode = 'major', quick = false, turnaround = false) {
  const degs = [1, quick ? 4 : 1, 1, 1, 4, 4, 1, 1, 5, 4, 1, turnaround ? 5 : 1];
  const minor = mode === 'minor';
  return degs.map(d => {
    const root = T.transpose(key, d === 1 ? '1' : d === 4 ? '4' : '5');
    return [root, d === 5 ? 'dom7' : minor ? 'min7' : 'dom7'];
  });
}
{
  // ogni triade è fatta di terze: lettere a salti di due, una terza sopra l'altra
  for (let pc = 0; pc < 12; pc++) for (const q of ['maj', 'min', 'dim', 'aug']) {
    const r = T.tonicFor(pc, q === 'min' || q === 'dim' ? 'min' : 'maj');
    const n = hSpell(r, q);
    eq([T.mod(T.parseNote(n[1]).letter - T.parseNote(n[0]).letter, 7), T.mod(T.parseNote(n[2]).letter - T.parseNote(n[1]).letter, 7)], [2, 2], `Triade ${r} ${q}: lettere per terze`);
  }
  const thirds = q => { const n = hSpell('C', q); return [T.intervalBetween(n[0], n[1]), T.intervalBetween(n[1], n[2])]; };
  eq(thirds('maj'), ['3', 'b3'], 'Maggiore = 3M + 3m'); eq(thirds('min'), ['b3', '3'], 'Minore = 3m + 3M');
  eq(thirds('dim'), ['b3', 'b3'], 'Diminuita = 3m + 3m'); eq(thirds('aug'), ['3', '3'], 'Aumentata = 3M + 3M');
  // armonizzazione: in ogni tonalità maggiore I ii iii IV V vi vii°
  for (const k of H_KEYS) {
    eq([1, 2, 3, 4, 5, 6, 7].map(d => hDiatonic(k, 'major', d).quality), ['maj', 'min', 'min', 'maj', 'maj', 'min', 'dim'], `Armonizzazione di ${k}`);
    eq([1, 2, 3, 4, 5, 6, 7].map(d => { const x = hDiatonic(k, 'major', d); return hRoman(k, x.root, x.quality); }), ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'], `Numeri romani di ${k}`);
    eq(hDiatonic(k, 'mixolydian', 7).quality, 'maj', `Mixolidio di ${k}: bVII maggiore`);
    eq(hRoman(k, hDiatonic(k, 'mixolydian', 7).root, 'maj'), 'bVII', `Mixolidio di ${k}: si scrive bVII`);
    eq(hDiatonic(k, 'major', 6).root, T.relativeMinor(k), `vi di ${k} = relativa minore`);
  }
  eq([1, 2, 3, 4, 5, 6, 7].map(d => { const x = hDiatonic('C', 'major', d); return hName(x.root, x.quality); }),
    ['{C}', '{D}m', '{E}m', '{F}', '{G}', '{A}m', '{B}dim'], 'Accordi di C maggiore');
  // accordi aperti e barré standard (x = corda non suonata), riconosciuti dalle note
  const SHAPES = {
    'C': ['x', 3, 2, 0, 1, 0], 'A': ['x', 0, 2, 2, 2, 0], 'G': [3, 2, 0, 0, 0, 3], 'E': [0, 2, 2, 1, 0, 0], 'D': ['x', 'x', 0, 2, 3, 2],
    'Am': ['x', 0, 2, 2, 1, 0], 'Em': [0, 2, 2, 0, 0, 0], 'Dm': ['x', 'x', 0, 2, 3, 1],
    'F': [1, 3, 3, 2, 1, 1], 'Bm': ['x', 2, 4, 4, 3, 2], 'E5': [0, 2, 'x', 'x', 'x', 'x'],
  };
  for (const [name, frets] of Object.entries(SHAPES)) {
    const midi = frets.map((f, i) => (f === 'x' ? null : T.fretMidi(6 - i, f))).filter(x => x != null);
    const id = hIdentify(midi);
    const root = name.replace(/m$|5$/, ''); const q = name.endsWith('m') ? 'min' : name.endsWith('5') ? '5' : 'maj';
    ok(id && id.rootPc === T.pitchClass(root) && id.quality === q, `Forma di ${name}`);
    eq(T.mod(Math.min(...midi), 12), T.pitchClass(root), `Forma di ${name}: tonica al basso`);
  }
  // capotasto: la forma resta, il suono sale di un semitono per tasto
  eq(T.mod(T.pitchClass('G') + 2, 12), T.pitchClass('A'), 'Forma di G + capotasto al 2 = A');
  eq(T.mod(T.pitchClass('D') + 7, 12), T.pitchClass('A'), 'Forma di D + capotasto al 7 = A');

  // --- blocco 2: accordi di settima ---
  // ogni settima è una triade con una terza in più sopra la quinta
  const top = q => { const n = hSpell('C', q); return [H_TRIAD[q], T.intervalBetween(n[2], n[3]), T.intervalBetween(n[0], n[3])]; };
  eq(top('maj7'), ['maj', '3', '7'], 'maj7 = triade maggiore + 3M (settima maggiore)');
  eq(top('dom7'), ['maj', 'b3', 'b7'], '7 = triade maggiore + 3m (settima minore)');
  eq(top('min7'), ['min', 'b3', 'b7'], 'm7 = triade minore + 3m (settima minore)');
  eq(top('m7b5'), ['dim', '3', 'b7'], 'm7b5 = triade diminuita + 3M (settima minore)');
  for (const q of H_SEVENTHS) eq(hSpell('C', q).slice(0, 3), hSpell('C', H_TRIAD[q]), `${q}: le prime tre note sono la triade`);
  for (let pc = 0; pc < 12; pc++) for (const q of H_SEVENTHS) {
    const r = T.tonicFor(pc, q === 'min7' || q === 'm7b5' ? 'min' : 'maj');
    const n = hSpell(r, q);
    eq(n.slice(1).map((x, i) => T.mod(T.parseNote(x).letter - T.parseNote(n[i]).letter, 7)), [2, 2, 2], `Settima ${r} ${q}: lettere per terze`);
    if (T.CHORDS[q]) eq(T.chordNotes(r, q).map(x => x.note), n, `Settima ${r} ${q}: uguale a quella dell'app`);
  }
  eq(T.intervalBetween('G', 'B') && T.intervalBetween('B', 'F'), 'b5', 'G7: tra terza e settima c\'è un tritono');
  // armonizzazione con le settime: Imaj7 ii7 iii7 IVmaj7 V7 vi7 viiø7 in tutte le 15 tonalità
  for (const k of H_KEYS) {
    const sev = [1, 2, 3, 4, 5, 6, 7].map(d => hDiatonic(k, 'major', d, 4));
    eq(sev.map(x => x.quality), ['maj7', 'min7', 'min7', 'maj7', 'dom7', 'min7', 'm7b5'], `Settime di ${k}`);
    eq(sev.map(x => hRoman(k, x.root, x.quality)), ['Imaj7', 'ii7', 'iii7', 'IVmaj7', 'V7', 'vi7', 'viiø7'], `Gradi con le settime di ${k}`);
    sev.forEach((x, i) => eq(x.notes.slice(0, 3), hDiatonic(k, 'major', i + 1).notes, `Settima sul grado ${i + 1} di ${k} = triade + una terza`));
    // ii – V – I: le toniche scendono per quinte
    eq([2, 5, 1].map(d => hDiatonic(k, 'major', d).root), [T.transpose(k, '2'), T.transpose(k, '5'), k], `ii – V – I di ${k}`);
    eq(T.transpose(T.transpose(k, '2'), '4'), T.transpose(k, '5'), `ii → V di ${k}: una quarta sopra`);
    // dominante secondaria: il V7 di ogni grado
    for (const d of [2, 3, 4, 5, 6]) { const t = hDiatonic(k, 'major', d).root; eq(hSpell(T.transpose(t, '5'), 'dom7')[1], T.transpose(t, '7'), `V7 di ${t}: la terza sta un semitono sotto ${t}`); }
  }
  // blues: I7, IV7, V7 e minore i7, iv7, V7
  eq(hBlues('A').map(([r, q]) => hName(r, q)).join(' '), '{A}7 {A}7 {A}7 {A}7 {D}7 {D}7 {A}7 {A}7 {E}7 {D}7 {A}7 {A}7', 'Blues in A');
  eq(hBlues('E', 'major', true, true).map(([r, q]) => hName(r, q)).join(' '), '{E}7 {A}7 {E}7 {E}7 {A}7 {A}7 {E}7 {E}7 {B}7 {A}7 {E}7 {B}7', 'Blues in E con quick change e turnaround');
  eq(hBlues('A', 'minor').map(([r, q]) => hName(r, q)).slice(0, 10).filter((x, i) => [0, 4, 8].includes(i)), ['{A}m7', '{D}m7', '{E}7'], 'Blues minore in A');
  // sospesi, add9 e sesta
  eq(hSpell('D', 'sus4'), ['D', 'G', 'A'], 'Dsus4'); eq(hSpell('A', 'sus2'), ['A', 'B', 'E'], 'Asus2');
  eq(hSpell('C', 'add9'), ['C', 'E', 'G', 'D'], 'Cadd9'); eq(hSpell('C', '6'), ['C', 'E', 'G', 'A'], 'C6');
  ok(hMatch(hSpell('C', '6'), 'A', 'min7'), 'C6 ha le stesse note di Am7');
  ok(hMatch(hSpell('C', 'sus2'), 'G', 'sus4'), 'Csus2 ha le stesse note di Gsus4');
  ok(!hMatch(hSpell('C', 'add9'), 'C', 'sus2'), 'Cadd9 ha la terza, Csus2 no');
  // forme di settima (aperte, barré, corde alte, a tre note): x = corda non suonata, dalla 6ª alla 1ª
  const SHAPES7 = [
    ['C', 'maj7', ['x', 3, 2, 0, 0, 0]], ['A', 'min7', ['x', 0, 2, 0, 1, 0]], ['E', 'min7', [0, 2, 0, 0, 0, 0]],
    ['D', 'dom7', ['x', 'x', 0, 2, 1, 2]], ['E', 'dom7', [0, 2, 0, 1, 0, 0]], ['A', 'dom7', ['x', 0, 2, 0, 2, 0]],
    ['G', 'dom7', [3, 2, 0, 0, 0, 1]], ['B', 'dom7', ['x', 2, 1, 2, 0, 2]],
    ['D', 'maj7', ['x', 'x', 0, 2, 2, 2]], ['D', 'min7', ['x', 'x', 0, 2, 1, 1]], ['A', 'maj7', ['x', 0, 2, 1, 2, 0]],
    ['G', 'maj7', [3, 'x', 4, 4, 3, 'x']], ['G', 'dom7', [3, 5, 3, 4, 3, 3]], ['G', 'min7', [3, 5, 3, 3, 3, 3]],
    ['C', 'maj7', ['x', 3, 5, 4, 5, 3]], ['C', 'dom7', ['x', 3, 5, 3, 5, 3]], ['C', 'min7', ['x', 3, 5, 3, 4, 3]],
    ['G', 'maj7', ['x', 'x', 5, 7, 7, 7]], ['G', 'dom7', ['x', 'x', 5, 7, 6, 7]], ['G', 'min7', ['x', 'x', 5, 7, 6, 6]],
    ['D', 'sus2', ['x', 'x', 0, 2, 3, 0]], ['D', 'sus4', ['x', 'x', 0, 2, 3, 3]], ['A', 'sus2', ['x', 0, 2, 2, 0, 0]],
    ['A', 'sus4', ['x', 0, 2, 2, 3, 0]], ['C', 'add9', ['x', 3, 2, 0, 3, 0]],
  ];
  for (const [r, q, frets] of SHAPES7) {
    const midi = frets.map((f, i) => (f === 'x' ? null : T.fretMidi(6 - i, f))).filter(x => x != null);
    ok(hMatch(midi, r, q), `Forma di ${r}${H_SYM[q]} ${frets.join('')}`);
    eq(T.mod(Math.min(...midi), 12), T.pitchClass(r), `Forma di ${r}${H_SYM[q]}: tonica al basso`);
  }
  const SHELLS = [['G', 'maj7', [3, 'x', 4, 4, 'x', 'x']], ['G', 'dom7', [3, 'x', 3, 4, 'x', 'x']], ['G', 'min7', [3, 'x', 3, 3, 'x', 'x']],
    ['C', 'maj7', ['x', 3, 2, 4, 'x', 'x']], ['C', 'dom7', ['x', 3, 2, 3, 'x', 'x']], ['C', 'min7', ['x', 3, 1, 3, 'x', 'x']]];
  for (const [r, q, frets] of SHELLS) {
    const midi = frets.map((f, i) => (f === 'x' ? null : T.fretMidi(6 - i, f))).filter(x => x != null);
    ok(hMatch(midi, r, q, ['5']), `Forma a tre note di ${r}${H_SYM[q]}: tonica, terza e settima`);
  }
  // il C7 aperto (x32310) non ha la quinta: per questo non è tra le forme complete
  ok(!hMatch([T.fretMidi(5, 3), T.fretMidi(4, 2), T.fretMidi(3, 3), T.fretMidi(2, 1), T.fretMidi(1, 0)], 'C', 'dom7') &&
    hMatch([T.fretMidi(5, 3), T.fretMidi(4, 2), T.fretMidi(3, 3), T.fretMidi(2, 1), T.fretMidi(1, 0)], 'C', 'dom7', ['5']), 'C7 aperto senza quinta');
}

/* =====================================================================
   2. REGOLE (sblocco, ripasso)
   ===================================================================== */
{
  const st = (lessons, unlocked = []) => ({ lessons, cards: {}, settings: { unlocked } });
  const iso = (y, m, d, h = 12) => new Date(y, m, d, h).toISOString();

  const man = { paths: [
    { id: 'fondamenti', lessons: Array.from({ length: 20 }, (_, i) => 'f' + i) },
    { id: 'orecchio', lessons: ['o0', 'o1'] },
    { id: 'accordi', lessons: ['a0', 'a1', 'a2', 'a3'] },
    { id: 'improvvisazione', lessons: [] },
  ] };
  const done = n => Object.fromEntries(Array.from({ length: n }, (_, i) => ['f' + i, { completed_at: iso(2026, 0, 1) }]));
  const lessons = { o1: { requires: ['f3'] } };

  // Regole attuali (config.js): tutti i percorsi e tutte le lezioni aperti da subito
  ok(Object.values(UNLOCK).every(r => r.length === 0), 'config.js: nessuna soglia di sblocco dei percorsi');
  eq(FREE_ORDER, true, 'config.js: lezioni libere');
  const man3 = { paths: man.paths.map(p => p.id === 'improvvisazione' ? { ...p, lessons: ['i0', 'i1'] } : p) };
  const free = P.lessonStatuses(man3, st({}), { unlock: UNLOCK, lessons, freeOrder: FREE_ORDER });
  ok(Object.values(free).every(x => x.status === 'available'), 'Senza lezioni completate tutte le lezioni di tutti i percorsi sono disponibili');
  eq(P.lessonStatuses(man3, st(done(1)), { unlock: UNLOCK, lessons, freeOrder: true }).f0.status, 'done', 'Lezioni libere: le completate restano completate');

  // Il meccanismo resta (si può riattivare in config.js): prova con le soglie di prima e l'ordine obbligatorio
  const UNLOCK_OLD = { fondamenti: [], orecchio: [], accordi: [{ path: 'fondamenti', percent: 35 }], improvvisazione: [{ path: 'fondamenti', percent: 50 }, { path: 'accordi', percent: 25 }] };
  const cfg = { unlock: UNLOCK_OLD, lessons };
  let u = P.unlockedPaths(man, st(done(6)), UNLOCK_OLD);
  ok(u.unlocked.has('fondamenti') && u.unlocked.has('orecchio') && !u.unlocked.has('accordi'), 'Partono subito Fondamenti e Orecchio');
  u = P.unlockedPaths(man, st(done(7)), UNLOCK_OLD);
  ok(u.unlocked.has('accordi') && u.newly.includes('accordi'), 'Accordi al 35% di Fondamenti (7/20)');
  ok(!u.unlocked.has('improvvisazione'), 'Improvvisazione chiuso');
  const s50 = st({ ...done(10), a0: { completed_at: iso(2026, 0, 1) } });
  ok(P.unlockedPaths(man, s50, UNLOCK_OLD).unlocked.has('improvvisazione') === false, 'Improvvisazione: senza lezioni resta chiuso');
  const man2 = { paths: man.paths.map(p => p.id === 'improvvisazione' ? { ...p, lessons: ['i0'] } : p) };
  ok(P.unlockedPaths(man2, s50, UNLOCK_OLD).unlocked.has('improvvisazione'), 'Improvvisazione al 50% di Fondamenti e 25% di Accordi');
  ok(!P.unlockedPaths(man2, st(done(10)), UNLOCK_OLD).unlocked.has('improvvisazione'), 'Improvvisazione: serve anche il 25% di Accordi');
  ok(P.unlockedPaths(man, st(done(2), ['accordi']), UNLOCK_OLD).unlocked.has('accordi'), 'Lo sblocco resta anche se la percentuale scende');

  const sReq = st(done(2));
  let ls = P.lessonStatuses(man, sReq, cfg);
  eq(ls.f2.status, 'available', 'Prossima lezione disponibile');
  eq(ls.f3.status, 'locked', 'Ordine nel percorso'); eq(ls.f3.reason.type, 'order', 'Motivo: ordine');
  eq(ls.o0.status, 'available', 'Orecchio disponibile');
  ls = P.lessonStatuses(man, st({ ...done(2), o0: { completed_at: iso(2026, 0, 1) } }), cfg);
  eq(ls.o1.status, 'locked', 'requires blocca'); eq(ls.o1.reason, { type: 'requires', lessons: ['f3'] }, 'Motivo: requires');
  eq(ls.a0.reason.type, 'path', 'Percorso bloccato');
  // nessun limite di lezioni: anche dopo molte lezioni nello stesso giorno la successiva è subito disponibile
  const now = new Date().toISOString();
  const today = st({ ...Object.fromEntries(Array.from({ length: 10 }, (_, i) => ['f' + i, { completed_at: now }])), o0: { completed_at: now } });
  ls = P.lessonStatuses(man, today, cfg);
  eq([ls.f10.status, ls.o1.status], ['available', 'available'], 'Nessun limite settimanale: la lezione successiva si apre subito');
  ok(!('quota' in P) && !('weekStart' in P), 'La quota settimanale non esiste più');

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
  const m2 = bare.match(/(?<![\w{])[A-G](?=\s+(maggiore|minore)\b|m\b|m7|7\b|maj7|6\b|sus[24]|add9|dim\b|aug\b|ø|\/\{)/);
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
function runCheck(c, ctx, extra = null) {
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

    /* ----- Accordi e armonia (vedi 1b) ----- */
    case 'chord': eq(hSpell(c.root, c.quality), c.is, `${ctx}: note di ${c.root}${H_SYM[c.quality]}`); return c.is.map(n => `{${n}}`).join(' ');
    case 'stack': {
      const n = hSpell('C', c.quality);
      eq(n.slice(1).map((x, i) => T.intervalBetween(n[i], x)), c.is, `${ctx}: terze di ${c.quality}`);
      return c.is.map(x => T.INTERVALS[x].name).join(' + ');
    }
    case 'chordName': {
      const [r, q, bass] = c.is;
      ok(hMatch(c.notes, r, q, c.omit), `${ctx}: le note ${c.notes.join(' ')} non fanno ${r}${H_SYM[q]}`);
      eq([...new Set(c.notes)].sort(), hSpell(r, q).filter(n => c.notes.includes(n)).sort(), `${ctx}: ortografia delle note`);
      if (bass) eq(c.notes[0], bass, `${ctx}: basso`);
      return { exact: hName(r, q, bass || c.notes[0]) };
    }
    case 'chordShape': {
      const pos = (extra && extra.positions) || [];
      if (!ok(pos.length, `${ctx}: chordShape senza posizioni sul manico`)) return null;
      const midi = pos.map(p => T.fretMidi(p.s, p.f));
      const [r, q, bass] = c.is;
      ok(hMatch(midi, r, q, c.omit), `${ctx}: la forma sul manico non è ${r}${H_SYM[q]}${c.omit ? ' senza ' + c.omit.join(', ') : ''}`);
      const low = T.mod(Math.min(...midi), 12);
      eq(low, T.pitchClass(bass || r), `${ctx}: nota al basso della forma`);
      for (const p of pos) ok(hSpell(r, q).some(n => T.pitchClass(n) === T.fretPc(p.s, p.f)), `${ctx}: corda ${p.s} tasto ${p.f} non è nell'accordo`);
      return { exact: hName(r, q, bass) };
    }
    case 'playChords': {
      const spec = extra && extra.play;
      if (!ok(spec, `${ctx}: playChords senza ascolto`)) return null;
      const notes = B.resolvePlay(spec).notes; const size = notes.length / c.is.length;
      ok(Number.isInteger(size), `${ctx}: le note non si dividono in ${c.is.length} accordi`);
      c.is.forEach(([r, q, bass], i) => {
        const g = notes.slice(i * size, (i + 1) * size);
        ok(hMatch(g, r, q, c.omit), `${ctx}: l'accordo ${i + 1} suonato non è ${r}${H_SYM[q]}`);
        eq(T.mod(Math.min(...g), 12), T.pitchClass(bass || r), `${ctx}: accordo ${i + 1}, nota al basso`);
      });
      return null;
    }
    case 'diatonic': {
      const size = c.seventh ? 4 : 3;
      const d = hDiatonic(c.key, c.mode || 'major', c.degree, size);
      eq([d.root, d.quality], c.is, `${ctx}: grado ${c.degree} di ${c.key} ${c.mode || 'major'}`); return { exact: hName(d.root, d.quality) };
    }
    case 'diatonicQuality': {
      for (const k of H_KEYS) eq(hDiatonic(k, 'major', c.degree, c.seventh ? 4 : 3).quality, c.is, `${ctx}: grado ${c.degree} in ${k}`);
      return H_QNAME[c.is] || null;
    }
    case 'diatonicCount': {
      eq([1, 2, 3, 4, 5, 6, 7].filter(d => hDiatonic('C', 'major', d, c.seventh ? 4 : 3).quality === c.quality).length, c.is, `${ctx}: accordi ${c.quality}`); return String(c.is);
    }
    case 'roman': eq(hRoman(c.key, c.chord[0], c.chord[1]), c.is, `${ctx}: grado di ${c.chord.join(' ')} in ${c.key}`); return { exact: c.is };
    case 'romanOf': {
      const r = c.chords.map(([x, q]) => hRoman(c.key, x, q)).join(' – ');
      eq(r, c.is, `${ctx}: gradi della progressione in ${c.key}`); c.is.split(' – ').forEach(x => hFromRoman(c.key, x, ctx, c.mode)); return { exact: c.is };
    }
    case 'progression': {
      const got = c.degrees.map(x => hFromRoman(c.key, x, ctx, c.mode)).filter(Boolean).map(x => [x.root, x.quality]);
      eq(got, c.is, `${ctx}: ${c.degrees.join(' ')} in ${c.key}`); return { exact: c.is.map(([x, q]) => hName(x, q)).join(', ') };
    }
    case 'transposeProgression': {
      const got = c.chords.map(([x, q]) => hFromRoman(c.to, hRoman(c.from, x, q), ctx)).filter(Boolean).map(x => [x.root, x.quality]);
      eq(got, c.is, `${ctx}: trasporto da ${c.from} a ${c.to}`); return { exact: c.is.map(([x, q]) => hName(x, q)).join(', ') };
    }
    case 'shift': {
      const [r, q] = c.chord; const [r2, q2] = c.is;
      eq(T.mod(T.pitchClass(r) + c.semitones, 12), T.pitchClass(r2), `${ctx}: ${r} spostato di ${c.semitones} semitoni`); eq(q2, q, `${ctx}: la qualità non cambia`);
      return { exact: hName(r2, q2) };
    }
    case 'dominantOf': {
      // la settima di dominante che porta a `target`: costruita una quinta sopra
      eq([T.transpose(c.target, '5'), 'dom7'], c.is, `${ctx}: dominante di ${c.target}`); return { exact: hName(...c.is) };
    }
    case 'blues': {
      const b = hBlues(c.key, c.mode || 'major', !!c.quick, !!c.turnaround);
      if (c.bar) { eq(b[c.bar - 1], c.is, `${ctx}: battuta ${c.bar} del blues in ${c.key}`); return { exact: hName(...c.is) }; }
      eq(b, c.is, `${ctx}: blues in ${c.key}`); return null;
    }
    case 'capoFret': eq(T.mod(T.pitchClass(c.sounds) - T.pitchClass(c.shape), 12), c.is, `${ctx}: capotasto da ${c.shape} a ${c.sounds}`); return String(c.is);
    case 'common': {
      const a = hSpell(...c.a), b = hSpell(...c.b);
      eq(a.filter(n => b.includes(n)), c.is, `${ctx}: note in comune`); return { all: c.is.map(n => `{${n}}`) };
    }
    case 'coverScale': {
      const all = new Set(c.degrees.flatMap(x => { const ch = hFromRoman(c.key, x, ctx); return ch ? hSpell(ch.root, ch.quality) : []; }));
      eq(all.size === 7 && T.scaleNotes(c.key, 'major').every(x => all.has(x.note)), c.is, `${ctx}: ${c.degrees.join(' ')} coprono la scala di ${c.key}`); return null;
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
  if (expected && expected.exact != null) return option === expected.exact || /^[\s,.(:–-]/.test(option.slice(expected.exact.length)) && option.startsWith(expected.exact);
  if (expected && expected.all) return expected.all.every(e => option.includes(e));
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
      const want = runCheck(c, ctx, { positions: q.fretboard && q.fretboard.positions, play: q.fretboard && q.fretboard.play });
      if (want && c.answerCheck !== false) ok(answerHas(q.options[q.answer], want), `${ctx}: la risposta «${q.options[q.answer]}» non corrisponde al calcolo (${JSON.stringify(want)})`);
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
  if (q.type !== 'choice') for (const c of q.check || []) runCheck(c, ctx, { positions: q.fretboard && q.fretboard.positions, play: q.play });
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
      if (b.type === 'listen') for (const it of b.items || [b]) {
        checkPlay(it.play, bctx); checkText(it.label, bctx);
        for (const c of it.check || []) runCheck(c, bctx, { play: it.play });
      }
      // controlli facoltativi su un blocco (solo per la verifica, l'app li ignora)
      if (b.type !== 'listen') for (const c of b.check || []) runCheck(c, bctx, { positions: b.positions, play: b.play });
      if (b.type === 'songs') for (const s of b.items || []) {
        ok(s.title && s.artist, `${bctx}: brano senza titolo o artista`);
        checkText(s.listen, bctx);
        songs.push({ lesson: l.id, ...s });
      }
    }
    // Accordi e armonia: ogni forma sul manico e ogni accordo suonato deve avere un controllo ricalcolato
    if (p.id === 'accordi') {
      (l.blocks || []).forEach((b, i) => {
        if (b.type === 'fretboard' && (b.positions || []).length >= 3) ok((b.check || []).length, `${ctx} › blocco ${i + 1}: forma sul manico senza "check"`);
        if (b.type === 'listen') (b.items || []).forEach((it, j) => { if (it.play && (it.play.positions || it.play.notes)) ok((it.check || []).length, `${ctx} › blocco ${i + 1}, voce ${j + 1}: ascolto senza "check"`); });
      });
      qs.forEach(q => { if (q.fretboard && (q.fretboard.positions || []).length >= 3) ok((q.check || []).some(c => c.kind === 'chordShape'), `${ctx} › ${q.id}: forma sul manico senza chordShape`); });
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
