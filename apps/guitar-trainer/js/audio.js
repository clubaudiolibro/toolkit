/**
 * audio.js — suono di corda pizzicata sintetizzato con la Web Audio API (algoritmo Karplus-Strong).
 * Nessun file audio: ogni nota viene calcolata la prima volta che serve e poi tenuta in memoria.
 *
 * Intonazione esatta: il buffer è calcolato con un ritardo intero e poi suonato con playbackRate
 * corretto, così la frequenza è quella giusta anche sulle note acute.
 */
import { midiToFreq, parsePitch } from './engine/theory.js';

let ctx = null;
let master = null;          // nodo da cui passano le note (si sostituisce per fermarle tutte)
let volume = null;          // volume generale (controllo nelle Impostazioni)
let comp = null;
let level = 0.8;
const cache = new Map();           // midi → { buffer, base }
const DURATION = 2.4;              // secondi di suono calcolato per nota

function context() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.8;
    volume = ctx.createGain();
    volume.gain.value = level;
    comp = ctx.createDynamicsCompressor();      // evita distorsioni con gli accordi
    comp.threshold.value = -14; comp.knee.value = 12; comp.ratio.value = 4;
    master.connect(comp).connect(volume).connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

export const supported = () => !!(window.AudioContext || window.webkitAudioContext);

/** Volume generale, da 0 a 1. */
export function setVolume(v) {
  level = Math.max(0, Math.min(1, Number(v)));
  if (volume) volume.gain.setTargetAtTime(level, ctx.currentTime, 0.02);
}

/** Contesto audio e uscita col volume (li usa il metronomo). */
export function audioContext() { return context(); }
export function output() { context(); return volume; }

/** Va chiamata in risposta a un tocco (i browser sbloccano l'audio solo così). */
export function unlock() { context(); }

function pluck(midi) {
  if (cache.has(midi)) return cache.get(midi);
  const c = context();
  const sr = c.sampleRate;
  const f = midiToFreq(midi);
  const N = Math.max(2, Math.floor(sr / f - 0.5));
  const base = sr / (N + 0.5);                 // frequenza reale del buffer (il filtro aggiunge mezzo campione)
  const len = Math.floor(sr * DURATION);
  const buf = c.createBuffer(1, len, sr);
  const y = buf.getChannelData(0);
  // eccitazione: rumore filtrato (attacco morbido, come un plettro leggero)
  const decay = midi < 52 ? 0.996 : midi < 64 ? 0.994 : 0.991;
  let prev = 0;
  for (let i = 0; i < N; i++) {
    const r = Math.random() * 2 - 1;
    prev = prev * 0.45 + r * 0.55;
    y[i] = prev;
  }
  for (let i = N; i < len; i++) {
    y[i] = decay * 0.5 * (y[i - N] + y[i - N - 1 < 0 ? 0 : i - N - 1]);
  }
  // normalizza e smorza la coda
  let peak = 0;
  for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(y[i]));
  const g = peak ? 0.6 / peak : 1;
  const fade = Math.floor(sr * 0.25);
  for (let i = 0; i < len; i++) {
    y[i] *= g;
    if (i > len - fade) y[i] *= (len - i) / fade;
  }
  const out = { buffer: buf, base };
  cache.set(midi, out);
  return out;
}

/** Suona una nota (MIDI o nome con ottava, es. "A2"). when = secondi da adesso. */
export function playNote(note, when = 0, gain = 1) {
  const c = context();
  if (!c) return 0;
  const midi = typeof note === 'number' ? note : parsePitch(note);
  if (midi == null) return 0;
  const { buffer, base } = pluck(midi);
  const src = c.createBufferSource();
  src.buffer = buffer;
  src.playbackRate.value = midiToFreq(midi) / base;
  const g = c.createGain();
  g.gain.value = gain;
  src.connect(g).connect(master);
  src.start(c.currentTime + 0.03 + when);
  return DURATION;
}

/** Più note: mode "arp" (arpeggio), "block" (insieme, con una leggera pennata), "seq" (melodia lenta). */
export function playNotes(notes, mode = 'block') {
  const step = mode === 'arp' ? 0.32 : mode === 'seq' ? 0.55 : 0.025;
  const gain = mode === 'block' ? Math.max(0.45, 1 / Math.sqrt(notes.length)) : 1;
  notes.forEach((n, i) => playNote(n, i * step, gain));
  return (notes.length - 1) * step + 1.5;
}

/** Intervallo da due note MIDI: "up" e "down" melodici, "harmonic" insieme. */
export function playInterval(a, b, mode = 'up') {
  if (mode === 'harmonic') return playNotes([a, b], 'block');
  const [x, y] = mode === 'down' ? [Math.max(a, b), Math.min(a, b)] : [Math.min(a, b), Math.max(a, b)];
  playNote(x, 0);
  playNote(y, 0.75);
  return 2;
}

export function stopAll() {
  if (master && ctx) {
    const old = master;
    master = ctx.createGain();
    master.gain.value = 0.8;
    master.connect(comp);
    old.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
    setTimeout(() => { try { old.disconnect(); } catch (e) { /* già staccato */ } }, 400);
  }
}
