/**
 * presets.js — collegamenti a un esercizio del tool (drill di Guitar Trainer): elenco dei drill e descrizione
 * leggibile delle loro impostazioni.
 *
 * Le impostazioni (preset) hanno la stessa forma di quelle che ogni drill salva come «ultime impostazioni»
 * (Guitar Trainer, stato "ultimo:<drill>"): per avviare un esercizio basta scriverle lì e aprire il drill.
 */
import { EXERCISES } from './trainer/config.js';
import { TRAIN_SCALES, positionLabel } from './trainer/engine/neck.js';
import { song } from './trainer/engine/songs.js';
import { NOTE_BUTTONS, TRAIN_INTERVALS } from './trainer/engine/theory.js';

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
      case 'suona-brano':
        if (!p.song) return '';
        return [(song(p.song) || { title: 'brano a caso' }).title, fretRange(p), answer('tap')].filter(Boolean).join(' · ');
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
