/**
 * presets.js — esercizi interattivi: descrizione leggibile delle impostazioni di un drill di Guitar Trainer
 * e obiettivo «CAGED» proposto al primo avvio (solo dati: lo crea js/data.js).
 *
 * Le impostazioni (preset) hanno la stessa forma di quelle che ogni drill salva come «ultime impostazioni»
 * (Guitar Trainer, stato "ultimo:<drill>"): per avviare un esercizio basta scriverle lì e aprire il drill.
 */
import { EXERCISES } from '../../guitar-trainer/js/config.js';
import { TRAIN_SCALES, positionLabel } from '../../guitar-trainer/js/engine/neck.js';
import { NOTE_BUTTONS, TRAIN_INTERVALS } from '../../guitar-trainer/js/engine/theory.js';

/** Etichette copiate dalle schermate di Guitar Trainer (intervalli.js, accordi-orecchio.js…). */
const INTERVAL_MODES = { name: 'per nome', fret: 'sul manico', ear: 'a orecchio' };
const CHORD_LEVELS = { 1: 'maggiore / minore', 2: '+ settima di dominante', 3: '+ maj7 e m7' };

export const DRILLS = EXERCISES.map((e) => ({ id: e.id, title: e.title, icon: e.icon }));
export const drillTitle = (id) => (EXERCISES.find((e) => e.id === id) || {}).title || id;

const noteOf = (pc) => (NOTE_BUTTONS[pc] ? NOTE_BUTTONS[pc].names[0] : '?');
const scaleOf = (s) => (TRAIN_SCALES[s] ? TRAIN_SCALES[s].label.toLowerCase() : s);
const listIt = (arr) => arr.length <= 1 ? arr.join('') : arr.slice(0, -1).join(', ') + ' e ' + arr[arr.length - 1];

function fretRange(p) {
  const strings = Array.isArray(p.strings) ? p.strings : [];
  const parts = [];
  if (strings.length && strings.length < 6) parts.push('corde ' + [...strings].sort().join(' '));
  if (p.from != null && p.to != null) parts.push(`tasti ${p.from}–${p.to}`);
  return parts.join(' · ');
}

/** Descrizione breve delle impostazioni di un drill (per il catalogo). */
export function describePreset(drill, p = {}) {
  p = p || {};
  const answer = (dflt) => ({ tap: 'tocco', mic: 'microfono' })[p.mode || dflt];
  try {
    switch (drill) {
      case 'scale':
        if (!p.scale || p.pc == null) return '';
        return [`${noteOf(p.pc)} ${scaleOf(p.scale)}`, positionLabel(p.scale, p.pos), p.sub === 2 ? '2 note per beat' : null]
          .filter(Boolean).join(' · ');
      case 'trova-gradi': {
        if (!p.scale || p.pc == null) return '';
        const shapes = p.shapes || [];
        const zone = p.all ? 'tutto il manico' : shapes.length === 5 ? 'tutte le shape' : shapes.map((k) => positionLabel(p.scale, k)).join(', ');
        const deg = (p.degrees || []).length ? 'gradi ' + listIt((p.degrees || []).map(String)) : '';
        return [`${noteOf(p.pc)} ${scaleOf(p.scale)}`, zone, deg, answer('mic')].filter(Boolean).join(' · ');
      }
      case 'trova-nota':
        return [fretRange(p), p.from != null ? answer('tap') : null].filter(Boolean).join(' · ');
      case 'che-nota':
        return fretRange(p);
      case 'intervalli': {
        if (!p.mode) return '';
        const ids = (p.ids || []).map((id) => (TRAIN_INTERVALS.find((x) => x.id === id) || {}).short || id);
        return [INTERVAL_MODES[p.mode] || '', ids.join(' ')].filter(Boolean).join(' · ');
      }
      case 'accordi-orecchio': return CHORD_LEVELS[p.level] || '';
      case 'costruisci-accordo': return p.level ? (p.level === 'sevenths' ? 'con le settime' : 'solo triadi') : '';
      case 'scale-maggiori': return p.keys ? (p.keys === 'all' ? 'tutte le tonalità' : 'un po\' alla volta') : '';
      case 'gradi': return p.keys ? (p.keys === 'all' ? 'tutte e 12 le tonalità' : 'tonalità di partenza') : '';
      default: return '';
    }
  } catch (e) { return ''; }
}

/* ================================================================ OBIETTIVO CAGED PROPOSTO */

const scalePreset = (pos) => ({ scale: 'pentaMinor', pc: 9, pos, labels: 'note', bpm: 70, sub: 1, follow: true });
const SHAPES = ['E', 'D', 'C', 'A', 'G'];

/**
 * Obiettivo proposto. Ogni sottobiettivo ha i suoi esercizi (creati nel catalogo e aggiunti a mano);
 * «Lick per forma» prende le tablature con un tag che contiene «lick», se esiste.
 */
export const CAGED_PROPOSTA = {
  nome: 'Improvvisare col sistema CAGED',
  descrizione: 'Muoversi con agio su tutto il manico usando le cinque forme della pentatonica.',
  sottobiettivi: [
    {
      nome: 'Le 5 forme (box)', peso: 5,
      descrizione: 'Suonare pulite e a tempo le cinque forme della pentatonica minore.',
      esercizi: SHAPES.map((sh, i) => ({
        titolo: `Pentatonica minore di A · ${sh} shape`, variante: 'interattivo', drill: 'scale',
        preset: scalePreset(i + 1), misura: 'auto', obiettivo_bpm: 100, durata_min: 3, durata_max: 8,
      })),
    },
    {
      nome: 'Gradi dentro le forme', peso: 4,
      descrizione: 'Sapere dove sono tonica, terza e quinta in ogni forma.',
      esercizi: [
        { titolo: 'Toniche in tutte le shape', variante: 'interattivo', drill: 'trova-gradi',
          preset: { pc: 9, scale: 'pentaMinor', all: false, shapes: [1, 2, 3, 4, 5], degrees: [1], mode: 'mic' }, misura: 'auto', durata_min: 3, durata_max: 8 },
        { titolo: 'Terza e quinta in tutte le shape', variante: 'interattivo', drill: 'trova-gradi',
          preset: { pc: 9, scale: 'pentaMinor', all: false, shapes: [1, 2, 3, 4, 5], degrees: [3, 5], mode: 'mic' }, misura: 'auto', durata_min: 3, durata_max: 8 },
      ],
    },
    {
      nome: 'Note sul manico', peso: 3,
      descrizione: 'Trovare subito qualsiasi nota su qualsiasi corda.',
      esercizi: [
        { titolo: 'Trova la nota (tutto il manico)', variante: 'interattivo', drill: 'trova-nota',
          preset: { strings: [1, 2, 3, 4, 5, 6], from: 0, to: 12, count: 25, mode: 'tap' }, misura: 'auto', durata_min: 3, durata_max: 6 },
        { titolo: 'Che nota è (tutto il manico)', variante: 'interattivo', drill: 'che-nota',
          preset: { strings: [1, 2, 3, 4, 5, 6], from: 0, to: 12, count: 25 }, misura: 'auto', durata_min: 3, durata_max: 6 },
      ],
    },
    {
      nome: 'Collegare le forme', peso: 3,
      descrizione: 'Passare da una forma all\'altra senza fermarsi.',
      esercizi: [
        { titolo: 'Pentatonica minore di A · tutto il manico', variante: 'interattivo', drill: 'scale',
          preset: scalePreset('all'), misura: 'auto', obiettivo_bpm: 90, durata_min: 3, durata_max: 8 },
        { titolo: 'Scendi e sali tra due forme vicine', variante: 'libero', misura: 'voto', durata_min: 5, durata_max: 10,
          istruzioni: 'Scegli due forme vicine (es. E e D shape). Sali nella prima, passa alla seconda sulla corda più comoda e torna indietro. Cambia coppia ogni volta.',
          preset: { metronomo: true, bpm: 70 } },
      ],
    },
    {
      nome: 'Lick per forma', peso: 4,
      descrizione: 'Avere qualche frase pronta in ogni forma. Prende le tablature con il tag «lick» (modificabile).',
      lickTag: true,
      esercizi: [],
    },
    {
      nome: 'Improvvisazione applicata', peso: 4,
      descrizione: 'Usare forme e lick su una base vera.',
      esercizi: [
        { titolo: 'Improvvisa in una sola forma', variante: 'libero', misura: 'voto', durata_min: 5, durata_max: 15,
          istruzioni: 'Metti una base blues o rock in La. Improvvisa usando solo una forma (cambiala ogni volta: E, D, C, A, G). Punta su poche note e frasi brevi.',
          preset: { metronomo: false } },
        { titolo: 'Improvvisa collegando due forme', variante: 'libero', misura: 'voto', durata_min: 5, durata_max: 15,
          istruzioni: 'Sulla stessa base, improvvisa spostandoti tra due forme vicine. Prova a far finire le frasi sulla tonica.',
          preset: { metronomo: false } },
      ],
    },
  ],
};
