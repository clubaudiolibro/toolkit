/**
 * neck.js — il manico come dati (nessun DOM): posizioni delle note, box delle pentatoniche,
 * posizioni CAGED delle scale maggiore e minore, sequenze da suonare a tempo.
 *
 * Chitarra destrimano, accordatura standard. Corde: 1 = Mi cantino (E4) … 6 = Mi grave (E2).
 * Una posizione è { string, fret, midi, note, code }: note = nome con lo spelling della scala,
 * code = intervallo dalla tonica ("1", "b3", …).
 */
import { STRINGS, scaleNotes, pitchClass, mod, SCALES } from './theory.js';

export const MAX_FRETS = 15;

/** Scale dell'esercizio «Scale con metronomo». family: minor = box come la pentatonica minore. */
export const TRAIN_SCALES = {
  pentaMinor: { label: 'Pentatonica minore', family: 'minor', kind: 'box' },
  pentaMajor: { label: 'Pentatonica maggiore', family: 'major', kind: 'box' },
  blues:      { label: 'Blues', family: 'minor', kind: 'box' },
  major:      { label: 'Maggiore', family: 'major', kind: 'caged' },
  minor:      { label: 'Minore naturale', family: 'minor', kind: 'caged' },
};

/**
 * Nomi delle 5 posizioni. La posizione 1 ha sempre la tonica come nota più grave sulla 6a corda;
 * le altre seguono salendo sul manico. Per maggiore e minore naturale si indica la forma CAGED
 * dell'accordo di tonica contenuta nella posizione (maggiore: E D C A G; minore: Em Dm Cm Am Gm).
 */
const CAGED_MAJOR = ['E', 'D', 'C', 'A', 'G'];
const CAGED_MINOR = ['Em', 'Dm', 'Cm', 'Am', 'Gm'];
const BOX_SHAPES = ['E', 'D', 'C', 'A', 'G'];          // le 5 posizioni delle pentatoniche (e del blues) per forma CAGED
export function positionLabel(scale, k) {
  if (k === 'all') return 'Tutto il manico';
  const s = TRAIN_SCALES[scale];
  if (s && s.kind === 'caged') return `Posizione ${k} (forma ${(s.family === 'major' ? CAGED_MAJOR : CAGED_MINOR)[k - 1]})`;
  return `${BOX_SHAPES[k - 1]} shape`;
}

/** Etichetta breve di una posizione per i pulsanti: «E shape» (pentatoniche) o «1 · E» (CAGED: numero e forma). */
export function shapeOptionLabel(scale, k) {
  return TRAIN_SCALES[scale].kind === 'caged' ? `${k} · ${positionLabel(scale, k).replace(/^.*forma /, '').replace(')', '')}` : positionLabel(scale, k);
}

const posOf = (string, fret, item) => ({ string, fret, midi: STRINGS[string] + fret, note: item.note, code: item.code });

/** Tutte le note di una scala tra i tasti f0 e f1, in ordine di altezza (a parità, dalla corda grave). */
export function scaleOnNeck(scale, root, f0 = 0, f1 = 12) {
  const items = scaleNotes(root, scale);
  const byPc = new Map(items.map(it => [pitchClass(it.note), it]));
  const out = [];
  for (let s = 6; s >= 1; s--) {
    for (let f = f0; f <= f1; f++) {
      const it = byPc.get(mod(STRINGS[s] + f, 12));
      if (it) out.push(posOf(s, f, it));
    }
  }
  return out.sort((a, b) => a.midi - b.midi || b.string - a.string);
}

/**
 * Box k (1..5) della pentatonica minore di `minorRoot`: due note per corda, dalla 6a alla 1a,
 * prendendo le note della scala una dopo l'altra in altezza a partire dalla k-esima nota sulla 6a corda.
 * Così il «salto» sulla corda di B viene da sé. Restituisce le posizioni in ordine di altezza.
 */
function pentaMinorBox(minorRoot, k) {
  const items = scaleNotes(minorRoot, 'pentaMinor');          // 5 note: 1 b3 4 5 b7
  const startPc = pitchClass(items[(k - 1) % 5].note);
  let start = mod(startPc - STRINGS[6], 12);                  // tasto sulla 6a corda (0..11)
  const seq = [];
  let idx = (k - 1) % 5;
  let midi = STRINGS[6] + start;
  for (let n = 0; n < 12; n++) {
    seq.push({ midi, item: items[idx] });
    const nextIdx = (idx + 1) % 5;
    const step = mod(pitchClass(items[nextIdx].note) - pitchClass(items[idx].note), 12);
    midi += step; idx = nextIdx;
  }
  const out = [];
  for (let i = 0; i < 12; i++) {
    const string = 6 - Math.floor(i / 2);
    out.push(posOf(string, seq[i].midi - STRINGS[string], seq[i].item));
  }
  return out;
}

/** Porta un insieme di posizioni nel punto più basso del manico (tasto minimo tra 0 e 11). */
function normalize(list) {
  const min = Math.min(...list.map(p => p.fret));
  const shift = min < 0 ? 12 : min >= 12 ? -12 : 0;
  return shift ? list.map(p => ({ ...p, fret: p.fret + shift, midi: p.midi + shift })) : list;
}

/** Tonica della relativa minore (per le scale «maggiori» le posizioni sono quelle della relativa). */
function minorRootOf(scale, root) {
  return TRAIN_SCALES[scale].family === 'major' ? scaleNotes(root, 'major')[5].note : root;
}

/** Numero di box della pentatonica minore corrispondente alla posizione k della scala. */
function boxIndex(scale, k) {
  // per le scale maggiori la posizione 1 (tonica grave sulla 6a corda) è il box 2 della relativa minore
  return TRAIN_SCALES[scale].family === 'major' ? (k % 5) + 1 : k;
}

/**
 * Posizione k (1..5) di una scala, in ordine di altezza.
 * - pentatoniche: il box;
 * - blues: il box della pentatonica minore + la blue note (b5);
 * - maggiore e minore naturale: il box della pentatonica + le due note mancanti.
 * Le note aggiunte vanno sulla corda dove cadono dentro l'estensione del box (al massimo un tasto
 * fuori, l'allungamento delle forme CAGED).
 */
export function scalePosition(scale, root, k) {
  if (!TRAIN_SCALES[scale]) throw new Error('Scala sconosciuta: ' + scale);
  const minorRoot = minorRootOf(scale, root);
  const box = normalize(pentaMinorBox(minorRoot, boxIndex(scale, k)));
  const items = scaleNotes(root, scale);
  const byPc = new Map(items.map(it => [pitchClass(it.note), it]));
  // rinomina le note con lo spelling e i gradi della scala scelta
  const base = box.map(p => ({ ...p, ...pick(byPc, p.midi) }));
  if (scale === 'pentaMinor' || scale === 'pentaMajor') return base;
  const lo = Math.min(...base.map(p => p.fret)), hi = Math.max(...base.map(p => p.fret));
  const have = new Set(base.map(p => pitchClass(p.note)));
  const extra = items.filter(it => !have.has(pitchClass(it.note)));
  const out = [...base];
  // blues, maggiore, minore: ogni nota mancante tra la più grave e la più acuta del box
  const minMidi = base[0].midi, maxMidi = base[base.length - 1].midi;
  for (let m = minMidi; m <= maxMidi; m++) {
    const it = extra.find(x => pitchClass(x.note) === mod(m, 12));
    if (!it) continue;
    const place = bestPlace(m, base, lo, hi);
    if (place) out.push(posOf(place.string, place.fret, it));
  }
  return out.sort(byPitch);
}

function pick(byPc, midi) { const it = byPc.get(mod(midi, 12)); return { note: it.note, code: it.code }; }
const byPitch = (a, b) => a.midi - b.midi || b.string - a.string;

/**
 * Corda e tasto per una nota da aggiungere a un box: su una delle corde delle note vicine, al massimo
 * un tasto fuori dall'estensione del box. Si sceglie la corda dove la mano resta più raccolta
 * (estensione più piccola su quella corda), come nelle diteggiature standard.
 */
function bestPlace(midi, base, lo, hi) {
  const below = [...base].reverse().find(p => p.midi < midi);
  const above = base.find(p => p.midi > midi);
  const strings = [...new Set([below && below.string, above && above.string].filter(Boolean))];
  let best = null;
  for (const s of strings) {
    const f = midi - STRINGS[s];
    if (f < 0) continue;
    const out = f < lo ? lo - f : f > hi ? f - hi : 0;           // tasti fuori dal box
    if (out > 1) continue;
    const frets = base.filter(p => p.string === s).map(p => p.fret).concat(f);
    const span = Math.max(...frets) - Math.min(...frets);
    const score = span * 10 + out * 2 + (below && s === below.string ? 0 : 1);
    if (!best || score < best.score) best = { string: s, fret: f, score };
  }
  return best;
}

/**
 * Sequenza da suonare a tempo, in ciclo: salita e discesa senza ripetere la nota più acuta
 * né la più grave (a b c d c b | a b c …).
 */
export function upDown(list) {
  const up = [...list].sort(byPitch);
  return up.concat(up.slice(1, -1).reverse());
}

/** Estensione in tasti di un insieme di posizioni. */
export function fretSpan(list) {
  return [Math.min(...list.map(p => p.fret)), Math.max(...list.map(p => p.fret))];
}

/** Elenco delle scale per i menu (nome di teoria). */
export const scaleName = scale => SCALES[scale].name;
