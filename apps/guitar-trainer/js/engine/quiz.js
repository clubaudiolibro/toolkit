/**
 * quiz.js — domande degli esercizi e controllo delle risposte (nessun DOM).
 *
 * Una domanda è un oggetto { id, kind, prompt, answer, ... }:
 *   prompt  testo con i nomi di nota tra graffe ({F#}) che l'interfaccia scrive nella notazione scelta
 *   answer  cosa serve rispondere:
 *     { type: 'note', note }               una nota, con lo spelling giusto (selettore lettera + alterazione)
 *     { type: 'seq', notes }               più note in ordine
 *     { type: 'set', notes }               più note in qualsiasi ordine (anche nessuna)
 *     { type: 'pcs', notes }               note dai 12 pulsanti: conta il suono (classe di nota), non lo spelling
 *     { type: 'choice', options, correct } una scelta tra pulsanti (options: [{ id, label }])
 *     { type: 'chord', root, quality }     fondamentale (spelling giusto) + qualità
 *   explain testo della correzione (sempre con lo spelling corretto)
 */
import {
  parseNote, pitchClass, transpose, intervalBetween, scaleNotes, chordNotes, chordRootFor, chordSymbol, CHORDS,
  keySignature, MAJOR_KEYS, diatonicTriads, ROMAN, TRAIN_INTERVALS, trainInterval, trainIntervalByCode,
  sameSpelling, STRINGS, mod,
} from './theory.js';
import { shuffle } from './leitner.js';
import { pickWeighted } from './weak.js';

const pick = (arr, rnd = Math.random) => arr[Math.floor(rnd() * arr.length)];
const ORD = n => n + 'ª';                             // 3ª, 7ª (nota/grado: femminile)
const hasDouble = n => /##|bb/.test(n);

/* =================================================================== controllo risposte */

/**
 * Controlla una risposta. Restituisce { ok, nearly } — nearly = suono giusto ma nome sbagliato
 * (es. F al posto di E#): conta come errore, la correzione lo spiega.
 */
export function check(answer, given) {
  switch (answer.type) {
    case 'note': {
      const ok = sameSpelling(answer.note, given);
      return { ok, nearly: !ok && pitchClass(given) === pitchClass(answer.note) };
    }
    case 'seq': {
      const g = given || [];
      const ok = g.length === answer.notes.length && answer.notes.every((n, i) => sameSpelling(n, g[i]));
      const nearly = !ok && g.length === answer.notes.length && answer.notes.every((n, i) => pitchClass(n) === pitchClass(g[i]));
      return { ok, nearly };
    }
    case 'set': {
      const g = [...new Set((given || []).map(n => parseNote(n) && parseNote(n).name))];
      const want = answer.notes.map(n => parseNote(n).name);
      const ok = g.length === want.length && want.every(n => g.includes(n));
      const pcs = a => [...new Set(a.map(pitchClass))].sort().join();
      return { ok, nearly: !ok && g.length === want.length && pcs(g) === pcs(want) };
    }
    case 'pcs': {
      const g = [...new Set((given || []).map(Number))].sort((a, b) => a - b);
      const want = [...new Set(answer.notes.map(pitchClass))].sort((a, b) => a - b);
      return { ok: g.length === want.length && g.every((x, i) => x === want[i]), nearly: false };
    }
    case 'choice': return { ok: given === answer.correct, nearly: false };
    case 'chord': {
      const ok = !!given && sameSpelling(answer.root, given.root) && given.quality === answer.quality;
      return { ok, nearly: !ok && !!given && pitchClass(given.root) === pitchClass(answer.root) && given.quality === answer.quality };
    }
    default: throw new Error('Tipo di risposta sconosciuto: ' + answer.type);
  }
}

/**
 * Come check(), ma conta solo il suono (classe di nota 0–11): per le risposte date con i 12 pulsanti
 * A, A#/Bb … G#/Ab, dove non si sceglie lo spelling. given: numero (note) o array di numeri (seq, set).
 */
export function checkByPitchClass(answer, given) {
  const pcs = notes => notes.map(pitchClass);
  switch (answer.type) {
    case 'note': return { ok: given === pitchClass(answer.note), nearly: false };
    case 'seq': {
      const want = pcs(answer.notes), g = given || [];
      return { ok: g.length === want.length && want.every((n, i) => n === g[i]), nearly: false };
    }
    case 'set': {
      const want = [...new Set(pcs(answer.notes))].sort((a, b) => a - b);
      const g = [...new Set((given || []).map(Number))].sort((a, b) => a - b);
      return { ok: g.length === want.length && want.every((n, i) => n === g[i]), nearly: false };
    }
    default: return check(answer, given);
  }
}

const list = notes => notes.map(n => `{${n}}`).join(' ');

/* =================================================================== D) scale maggiori a memoria */

/** Tutte le carte del mazzo, tonalità per tonalità (nell'ordine di MAJOR_KEYS). */
export function majorDeck() {
  const out = [];
  for (const k of MAJOR_KEYS) {
    for (let n = 2; n <= 7; n++) out.push(`deg:${k}:${n}`);
    out.push(`sig:${k}`, `spell:${k}`, `seventh:${k}`);
  }
  return out;
}
export const cardKey = id => id.split(':')[1];

/** Tonalità «aperte» del mazzo: si parte da C G D A E F, se ne aggiunge una quando quelle aperte sono ben avviate. */
export function openKeys(states, all = false) {
  if (all) return [...MAJOR_KEYS];
  const deck = majorDeck();
  const share = (keys, level) => {
    const ids = deck.filter(id => keys.includes(cardKey(id)));
    return ids.filter(id => states[id] && states[id].level >= level).length / ids.length;
  };
  // la tonalità successiva si apre quando il 70% delle carte aperte è almeno al livello 3
  // e l'ultima tonalità aggiunta ha almeno metà delle carte al livello 2
  let n = 6;
  while (n < MAJOR_KEYS.length) {
    if (share(MAJOR_KEYS.slice(0, n), 3) < 0.7) break;
    if (n > 6 && share([MAJOR_KEYS[n - 1]], 2) < 0.5) break;
    n++;
  }
  return MAJOR_KEYS.slice(0, n);
}

/** Domanda di una carta del mazzo. */
export function majorCard(id) {
  const [kind, key, n] = id.split(':');
  const sc = scaleNotes(key, 'major').map(x => x.note);
  if (kind === 'deg') {
    const i = Number(n) - 1;
    return { id, kind, prompt: `Qual è la ${ORD(n)} nota di {${key}} maggiore?`, answer: { type: 'note', note: sc[i] },
      explain: `{${key}} maggiore: ${list(sc)}. La ${ORD(n)} è {${sc[i]}}.` };
  }
  if (kind === 'sig') {
    const ks = keySignature(key);
    const alt = ks.sharps.length ? ks.sharps : ks.flats;
    const word = ks.count === 0 ? 'nessuna alterazione' : ks.count === 1 ? '1 alterazione' : `${ks.count} alterazioni`;
    return { id, kind, prompt: `Quante alterazioni ha {${key}} maggiore e quali?`, answer: { type: 'set', notes: alt },
      explain: `{${key}} maggiore ha ${word}${alt.length ? ': ' + list(alt) : ''}. Scala: ${list(sc)}.` };
  }
  if (kind === 'spell') {
    return { id, kind, prompt: `Scrivi le note di {${key}} maggiore, in ordine dalla tonica.`, answer: { type: 'seq', notes: sc },
      explain: `{${key}} maggiore: ${list(sc)} (una nota per ogni lettera, formula T T S T T T S).` };
  }
  if (kind === 'seventh') {
    return { id, kind, prompt: `Di quale scala maggiore {${sc[6]}} è il 7° grado?`, answer: { type: 'note', note: key },
      explain: `{${sc[6]}} è il 7° grado di {${key}} maggiore (${list(sc)}): sta un semitono sotto la tonica.` };
  }
  throw new Error('Carta sconosciuta: ' + id);
}

/* =================================================================== E) intervalli */

const INTERVAL_ROOTS = ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'Bb', 'Eb', 'Ab', 'Db', 'F#', 'C#'];

/** Opzioni-pulsante degli intervalli scelti. */
export function intervalOptions(ids) {
  return TRAIN_INTERVALS.filter(x => ids.includes(x.id)).map(x => ({ id: x.id, label: x.short, title: x.name }));
}

/** Intervallo per nome: «C → E = ?» (dir 'up') oppure «terza maggiore sopra A = ?» (dir 'rev'). */
export function intervalNameQuestion(ids, rnd = Math.random) {
  for (let tries = 0; tries < 50; tries++) {
    const iv = trainInterval(pick(ids, rnd));
    const code = pick(iv.codes, rnd);
    const root = pick(INTERVAL_ROOTS, rnd);
    let top;
    try { top = transpose(root, code); } catch (e) { continue; }
    if (hasDouble(top)) continue;
    const base = { iv: iv.id, explain: `Da {${root}} a {${top}}: ${iv.name} (${iv.semis} semitoni).` };
    if (rnd() < 0.5) {
      return { ...base, kind: 'name', prompt: `{${root}} → {${top}} = ?`, answer: { type: 'choice', options: intervalOptions(ids), correct: iv.id } };
    }
    const label = iv.id === 'tt' ? (code === '#4' ? 'quarta aumentata' : 'quinta diminuita') : iv.name;
    return { ...base, kind: 'rev', prompt: `${cap(label)} sopra {${root}} = ?`, answer: { type: 'note', note: top } };
  }
  throw new Error('Nessuna domanda possibile');
}
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Intervallo sul manico: data una tonica (corda, tasto), dove sta l'intervallo sopra?
 * Valgono tutte le posizioni con l'altezza esatta sulla stessa corda o su quelle vicine (fino a due corde sopra,
 * come le forme dell'ottava). Si sceglie una tonica che ne abbia almeno una entro i tasti scelti.
 */
export function intervalFretQuestion(ids, maxFret, rnd = Math.random) {
  for (let tries = 0; tries < 200; tries++) {
    const iv = trainInterval(pick(ids, rnd));
    const s = 1 + Math.floor(rnd() * 6), f = Math.floor(rnd() * (maxFret + 1));
    const midi = STRINGS[s] + f + iv.semis;
    const targets = [];
    for (const t of [s, s - 1, s - 2]) {
      if (t < 1) continue;
      const tf = midi - STRINGS[t];
      if (tf >= 0 && tf <= maxFret) targets.push({ s: t, f: tf });
    }
    if (!targets.length) continue;
    return { kind: 'fret', iv: iv.id, root: { s, f }, midi, targets };
  }
  throw new Error('Nessuna domanda possibile');
}

/* =================================================================== F) accordi a orecchio */

export const EAR_LEVELS = { 1: ['maj', 'min'], 2: ['maj', 'min', 'dom7'], 3: ['maj', 'min', 'dom7', 'maj7', 'min7'] };
export const CHORD_LABEL = { maj: 'Maggiore', min: 'Minore', dim: 'Diminuito', dom7: '7', maj7: 'maj7', min7: 'm7', m7b5: 'm7b5' };

/** Accordo da ascoltare: note MIDI in posizione stretta (fondamentale grave + accordo sopra). */
export function earChordQuestion(level, rnd = Math.random) {
  const types = EAR_LEVELS[level] || EAR_LEVELS[1];
  const type = pick(types, rnd);
  const rootMidi = 45 + Math.floor(rnd() * 12);                     // A2 … G#3
  const semis = CHORDS[type].formula.map(c => ({ '1': 0, b3: 3, '3': 4, b5: 6, '5': 7, b7: 10, '7': 11 }[c]));
  const notes = [rootMidi, ...semis.map(x => rootMidi + 12 + x)];
  return { kind: 'ear', type, notes, answer: { type: 'choice', options: types.map(t => ({ id: t, label: CHORD_LABEL[t] })), correct: type } };
}

/* =================================================================== G) costruisci l'accordo */

export const BUILD_LEVELS = { triads: ['maj', 'min', 'dim'], sevenths: ['maj', 'min', 'dim', 'dom7', 'maj7', 'min7', 'm7b5'] };

export function buildChordQuestion(level, rnd = Math.random) {
  const quality = pick(BUILD_LEVELS[level] || BUILD_LEVELS.triads, rnd);
  const root = chordRootFor(Math.floor(rnd() * 12), quality);
  const notes = chordNotes(root, quality);
  const sym = chordSymbol(root, quality);
  return {
    kind: 'build', quality, prompt: `Quali note ha {${root}}${CHORDS[quality].symbol}?`, symbol: sym,
    answer: { type: 'pcs', notes: notes.map(x => x.note) },
    explain: `{${root}}${CHORDS[quality].symbol} (${CHORDS[quality].name}): ${notes.map(x => `{${x.note}}`).join(' ')} — formula ${notes.map(x => x.code).join(' ')}.`,
  };
}

/* =================================================================== H) gradi della tonalità */

export const START_KEYS = ['E', 'A', 'G', 'C', 'D'];
const QUALITY_WORD = { maj: 'maggiore', min: 'minore', dim: 'diminuito' };

export function degreeQuestion(keys, rnd = Math.random) {
  const key = pick(keys, rnd);
  const tri = diatonicTriads(key);
  const sc = tri.map(t => t.root);
  const r = rnd();
  if (r < 0.4) {
    let a = Math.floor(rnd() * 7), b = Math.floor(rnd() * 7);
    if (rnd() < 0.35) { a = 3; b = 4; }                                  // IV e V: la domanda più utile
    while (b === a) b = Math.floor(rnd() * 7);
    if (a > b) [a, b] = [b, a];
    const ra = ROMAN[a].replace('°', '').toUpperCase(), rb = ROMAN[b].replace('°', '').toUpperCase();
    return { kind: 'pair', prompt: `In {${key}} maggiore, quali sono il ${ra} e il ${rb} grado?`, answer: { type: 'seq', notes: [sc[a], sc[b]] },
      explain: `{${key}} maggiore: ${sc.map((n, i) => `${ROMAN[i]} {${n}}`).join(' · ')}.` };
  }
  if (r < 0.8) {
    const d = 1 + Math.floor(rnd() * 6);                                 // dal 2° al 7°: il 1° è troppo facile
    const t = tri[d];
    return { kind: 'chord', prompt: `Che accordo si costruisce sul ${d + 1}° grado di {${key}} maggiore?`,
      answer: { type: 'chord', root: t.root, quality: t.quality },
      explain: `Il ${t.roman} di {${key}} è {${t.root}}${CHORDS[t.quality].symbol} (${QUALITY_WORD[t.quality]}): ${t.notes.map(n => `{${n}}`).join(' ')}.` };
  }
  const blues = [sc[0], sc[3], sc[4]];
  return { kind: 'blues', prompt: `Accordi del blues in {${key}} (I – IV – V)?`, answer: { type: 'seq', notes: blues },
    explain: `Blues in {${key}}: ${blues.map(n => `{${n}}`).join(' – ')}, di solito suonati come accordi di settima: ${blues.map(n => `{${n}}7`).join(' ')}.` };
}

/* =================================================================== A, B) note sul manico */

/** Posizioni candidate: corde scelte × tasti da f0 a f1. */
export function candidates(strings, f0, f1) {
  const out = [];
  for (const s of strings) for (let f = f0; f <= f1; f++) out.push({ s, f });
  return out;
}

const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

/**
 * «Trova G sulla 4a corda»: posizione scelta (pesata sui punti deboli) e tutte le risposte valide sulla corda.
 * La nota non è mai uguale (né enarmonica, es. G#/Ab) alla precedente, nemmeno su un'altra corda:
 * col microfono la corda che vibra ancora verrebbe presa per la risposta nuova.
 */
export function findNoteQuestion(cands, byPos, f0, f1, last = null, rnd = Math.random) {
  const lastPc = last ? mod(STRINGS[last.s] + last.f, 12) : null;
  const other = lastPc == null ? cands : cands.filter(c => mod(STRINGS[c.s] + c.f, 12) !== lastPc);
  const p = pickWeighted(other.length ? other : cands, byPos, last, rnd);
  const pc = mod(STRINGS[p.s] + p.f, 12);
  const name = (rnd() < 0.5 ? SHARP : FLAT)[pc];
  const valid = [];
  for (let f = f0; f <= f1; f++) if (mod(STRINGS[p.s] + f, 12) === pc) valid.push({ s: p.s, f, midi: STRINGS[p.s] + f });
  return { kind: 'find', target: p, note: name, pc, valid };
}

/** «Che nota è?»: una posizione da riconoscere. */
export function nameNoteQuestion(cands, byPos, last = null, rnd = Math.random) {
  const p = pickWeighted(cands, byPos, last, rnd);
  return { kind: 'name', target: p, pc: mod(STRINGS[p.s] + p.f, 12) };
}

export { shuffle, intervalBetween, trainIntervalByCode };
