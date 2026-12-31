/**
 * melody.js — logica di «Suona il brano» (nessun DOM): lettura delle melodie, zona del manico, tonalità possibili,
 * giudizio di una nota e conteggio delle volte in cui ogni brano è stato suonato.
 */
import { STRINGS, midiToName, transpose, tonicFor, pitchClass, mod } from './theory.js';
import { SONGS } from './songs.js';

export const MIN_FRETS = 4;                      // con 3 tasti mancano quasi sempre delle note
export const zoneOk = (from, to) => to - from + 1 >= MIN_FRETS;

const DUR = { '': 1, '/': 0.5, '.': 1.5, '-': 2, '-.': 3, '--': 4 };
const BASE = [0, 2, 4, 5, 7, 9, 11];
const TOKEN = /^(?:0|([b#]?)([1-7])([,']?))(--|-\.|-|\.|\/)?$/;

/** Battute → [[{ code, semi, dur } | { rest, dur }]]. Lancia un errore se un simbolo non è valido. */
export function parseBars(s) {
  return s.m.split('|').map(b => b.trim().split(/\s+/).map(tok => {
    const m = TOKEN.exec(tok);
    if (!m) throw new Error(`${s.id}: simbolo «${tok}» non valido`);
    const dur = DUR[m[4] || ''];
    if (!m[2]) return { rest: true, dur };
    const semi = BASE[m[2] - 1] + (m[1] === 'b' ? -1 : m[1] === '#' ? 1 : 0) + (m[3] === ',' ? -12 : m[3] === "'" ? 12 : 0);
    return { code: m[1] + m[2], semi, dur };
  }));
}

const cache = new Map();
/** { notes: [{ code, semi, dur, at }], pickup, length }: at = tempi dall'inizio, pause già tolte. */
export function parseSong(s) {
  if (cache.has(s.id)) return cache.get(s.id);
  const bars = parseBars(s);
  let at = 0;
  const notes = [];
  for (const x of bars.flat()) { if (!x.rest) notes.push({ code: x.code, semi: x.semi, dur: x.dur, at }); at += x.dur; }
  const first = bars[0].reduce((t, x) => t + x.dur, 0);
  const out = { notes, pickup: first < s.bar ? first : 0, length: at };
  cache.set(s.id, out);
  return out;
}

/** Caselle della zona per altezza: Map midi → [{ string, fret }]. */
export function zoneMap(from, to) {
  const z = new Map();
  for (let string = 6; string >= 1; string--) for (let fret = from; fret <= to; fret++) {
    const m = STRINGS[string] + fret;
    if (!z.has(m)) z.set(m, []);
    z.get(m).push({ string, fret });
  }
  return z;
}

const EASY = { major: [0, 2, 5, 7, 9], minor: [9, 2, 4, 11] };      // C D F G A · Am Dm Em Bm

/**
 * Toniche (MIDI) con cui OGNI nota del brano, ottava compresa, esiste nella zona. keys 'easy': solo le tonalità
 * con poche alterazioni; se nessuna ci sta si usano le altre, così il brano resta suonabile.
 */
export function tonicsFor(s, from, to, keys = 'all') {
  const z = zoneMap(from, to), semis = [...new Set(parseSong(s).notes.map(n => n.semi))];
  const all = [];
  for (let t = 28; t <= 91; t++) if (semis.every(x => z.has(t + x))) all.push(t);
  const easy = all.filter(t => EASY[s.minor ? 'minor' : 'major'].includes(mod(t, 12)));
  return keys === 'easy' && easy.length ? easy : all;
}

/** Il brano nella tonalità scelta: { root, notes: [{ midi, name, dur, at }], pickup, length }. */
export function buildTune(s, tonic) {
  const p = parseSong(s), root = tonicFor(tonic, s.minor ? 'minor' : 'major');
  const names = new Map();
  for (const { code, semi } of p.notes) if (!names.has(code)) {
    const n = transpose(root, code);
    names.set(code, /##|bb/.test(n) ? midiToName(tonic + semi).replace(/-?\d+$/, '') : n);      // niente doppie alterazioni
  }
  return { ...p, root, notes: p.notes.map(n => ({ midi: tonic + n.semi, name: names.get(n.code), dur: n.dur, at: n.at })) };
}
export const samePc = (midi, name) => mod(midi, 12) === pitchClass(name);

/**
 * Giudizio di una nota. want = nota attesa (MIDI), prev = nota appena indovinata (può ancora risuonare).
 *   tocco: 'ok' | 'out' (fuori zona) | 'octave' | 'wrong'
 *   microfono: 'ok' | 'ring' (è la coda della nota prima: si ignora) | 'octave' | 'wrong'
 */
export function judgeTap({ from, to, want, string, fret }) {
  if (fret < from || fret > to) return 'out';
  return judge(STRINGS[string] + fret, want);
}
export function judgeHeard({ midi, want, prev = null }) {
  const r = judge(midi, want);
  return r !== 'ok' && midi === prev ? 'ring' : r;
}
const judge = (midi, want) => (midi === want ? 'ok' : mod(midi - want, 12) === 0 ? 'octave' : 'wrong');

/**
 * Quante note vale un suono sentito al microfono, a partire dalla nota i: 0 = nessuna, 1 = la nota attesa.
 * Se si aspetta la ripetizione della nota appena suonata e arriva già la successiva, la ripetizione è stata suonata ma
 * non distinta (il suono di prima copriva l'attacco): valgono tutte e due, così il giro non si blocca.
 */
export function heardAdvance(notes, i, midi, prev = null) {
  if (midi === notes[i].midi) return 1;
  let j = i;
  while (j < notes.length && notes[j].midi === prev) j++;
  return j > i && j < notes.length && notes[j].midi === midi ? j - i + 1 : 0;
}

/**
 * Da quale nota riparte «Ricomincia battuta» quando si aspetta la nota i: la prima della battuta in corso oppure, se
 * quella battuta non è ancora iniziata, la prima della precedente. bar = tempi per battuta, lead = tempi mancanti al levare.
 */
export function barStart(notes, i, bar, lead = 0) {
  if (i <= 0) return 0;
  const barOf = k => Math.floor((notes[k].at + lead) / bar);
  const b = barOf(i - 1);                         // battuta dell'ultima nota suonata
  let k = i - 1;
  while (k > 0 && barOf(k - 1) === b) k--;
  return k;
}

/* ---------- Quante volte ---------- */

/** Per ogni brano { n, best (precisione), last (data) }, dalle sessioni finite dell'esercizio (config = id del brano). */
export function playCounts(sessions) {
  const out = Object.fromEntries(SONGS.map(s => [s.id, { n: 0, best: null, last: null }]));
  for (const x of sessions) {
    const c = out[x.config];
    if (!c) continue;
    c.n++;
    const acc = Number((x.metriche || {}).accuracy);
    if (isFinite(acc)) c.best = Math.max(c.best ?? 0, acc);
    if (!c.last || Date.parse(x.creata_il) > Date.parse(c.last)) c.last = x.creata_il;
  }
  return out;
}

/** Brani dal meno al più suonato (a parità, in ordine alfabetico). */
export const byPlays = counts => [...SONGS].sort((a, b) => counts[a.id].n - counts[b.id].n || a.title.localeCompare(b.title, 'it'));

/** Un brano a caso tra i meno suonati di `list` (se si può, diverso da `avoid`). */
export function pickLeast(list, counts, avoid = null, rnd = Math.random) {
  const pool = list.length > 1 ? list.filter(s => s.id !== avoid) : list;
  const min = Math.min(...pool.map(s => counts[s.id].n));
  const least = pool.filter(s => counts[s.id].n === min);
  return least[Math.floor(rnd() * least.length)] || null;
}
