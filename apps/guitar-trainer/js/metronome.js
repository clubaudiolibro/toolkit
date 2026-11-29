/**
 * metronome.js — metronomo preciso con la Web Audio API.
 *
 * Non usa setInterval per il suono: un piccolo ciclo (ogni 25 ms) programma in anticipo, con l'orologio
 * dell'audio, i colpi che cadono nei prossimi 100 ms (tecnica «lookahead»). Così il tempo resta preciso
 * anche se la pagina è impegnata. Il clic è sintetizzato (nessun file audio).
 *
 *   const m = createMetronome({ bpm: 80, subdivision: 2, onTick(i, time, accent) {} });
 *   m.start(); m.setBpm(100); m.stop();
 * subdivision: 1 semiminime, 2 crome, 3 terzine, 4 semicrome. Accento sul primo movimento della battuta (4/4).
 * onTick viene chiamata al momento giusto (sincronizzata col suono) con l'indice del colpo da 0.
 */
import { audioContext, output } from './audio.js';

export const MIN_BPM = 40, MAX_BPM = 220;
const LOOKAHEAD_MS = 25;
const AHEAD_S = 0.1;
const BEATS = 4;

export const clampBpm = b => Math.max(MIN_BPM, Math.min(MAX_BPM, Math.round(b)));

export function createMetronome(opts = {}) {
  const o = { bpm: 80, subdivision: 1, accent: true, onTick: null, ...opts };
  let timer = null, next = 0, count = 0, running = false;
  const pending = [];

  function click(time, kind) {
    const c = audioContext();
    if (!c) return;
    const osc = c.createOscillator();
    const g = c.createGain();
    // accento: più acuto e forte; movimento: medio; suddivisione: leggero
    osc.frequency.value = kind === 'accent' ? 1760 : kind === 'beat' ? 1175 : 880;
    const peak = kind === 'accent' ? 0.9 : kind === 'beat' ? 0.6 : 0.3;
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(peak, time + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.05);
    osc.connect(g).connect(output());
    osc.start(time); osc.stop(time + 0.06);
  }

  function schedule() {
    const c = audioContext();
    while (next < c.currentTime + AHEAD_S) {
      const sub = count % o.subdivision;
      const beat = Math.floor(count / o.subdivision) % BEATS;
      const kind = sub !== 0 ? 'sub' : beat === 0 && o.accent ? 'accent' : 'beat';
      click(next, kind);
      pending.push({ i: count, time: next, kind });
      next += 60 / o.bpm / o.subdivision;
      count++;
    }
    // avvisa l'interfaccia dei colpi arrivati (al massimo pochi ms di ritardo visivo)
    while (pending.length && pending[0].time <= c.currentTime + 0.01) {
      const p = pending.shift();
      if (o.onTick) o.onTick(p.i, p.time, p.kind);
    }
  }

  return {
    get running() { return running; },
    get bpm() { return o.bpm; },
    start() {
      const c = audioContext();
      if (!c || running) return;
      running = true; count = 0; pending.length = 0;
      next = c.currentTime + 0.08;
      schedule();
      timer = setInterval(schedule, LOOKAHEAD_MS);
    },
    stop() { running = false; clearInterval(timer); timer = null; pending.length = 0; },
    setBpm(b) { o.bpm = clampBpm(b); },
    setSubdivision(s) { o.subdivision = s; },
    setOnTick(fn) { o.onTick = fn; },
  };
}

/** Tap tempo: restituisce il BPM medio degli ultimi tocchi (o null se servono altri tocchi). */
export function createTapTempo() {
  let taps = [];
  return function tap(t = performance.now()) {
    if (taps.length && t - taps[taps.length - 1] > 2000) taps = [];
    taps.push(t);
    if (taps.length > 6) taps.shift();
    if (taps.length < 2) return null;
    const gaps = taps.slice(1).map((x, i) => x - taps[i]);
    return clampBpm(60000 / (gaps.reduce((a, b) => a + b, 0) / gaps.length));
  };
}
