/**
 * metronome.js — metronomo preciso con la Web Audio API.
 *
 * Non usa setInterval per il suono: un piccolo ciclo (ogni 25 ms) programma in anticipo, con l'orologio
 * dell'audio, i colpi che cadono nei prossimi 100 ms (tecnica «lookahead»). Così il tempo resta preciso
 * anche se la pagina è impegnata. Il clic è sintetizzato (nessun file audio).
 *
 *   const m = createMetronome({ bpm: 80, subdivision: 2, onTick(i, time, kind) {} });
 *   m.start(); m.setBpm(100); m.stop();
 * Il clic suona solo sui movimenti (semiminime) ed è sempre lo stesso: nessun accento sul primo.
 * subdivision = quante note per movimento (1 o 2): i colpi intermedi non fanno clic ma chiamano comunque
 * onTick (kind 'sub'), così l'interfaccia può evidenziare ogni nota a tempo.
 * onTick viene chiamata al momento giusto (sincronizzata col suono) con l'indice del colpo da 0.
 */
import { audioContext, output } from './audio.js';

export const MIN_BPM = 40, MAX_BPM = 220;
const LOOKAHEAD_MS = 25;
const AHEAD_S = 0.1;

export const clampBpm = b => Math.max(MIN_BPM, Math.min(MAX_BPM, Math.round(b)));

export function createMetronome(opts = {}) {
  const o = { bpm: 80, subdivision: 1, onTick: null, ...opts };
  let timer = null, next = 0, count = 0, running = false;
  const pending = [];

  function click(time) {
    const c = audioContext();
    if (!c) return;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.frequency.value = 1175;
    const peak = 0.6;
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(peak, time + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.05);
    osc.connect(g).connect(output());
    osc.start(time); osc.stop(time + 0.06);
  }

  function schedule() {
    const c = audioContext();
    while (next < c.currentTime + AHEAD_S) {
      const kind = count % o.subdivision !== 0 ? 'sub' : 'beat';
      if (kind === 'beat') click(next);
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
