/**
 * mic.js — microfono: legge l'audio e passa ogni blocco al rilevatore della nota (engine/pitch.js).
 *
 *   const mic = await startMic(frame => { … }, { gate: 'media' });   // frame = { freq, clarity, rms } | null
 *   mic.stop();
 * Errori (err.reason): 'denied' permesso negato, 'nomic' nessun microfono, 'unsupported' browser o
 * pagina non adatti (serve https), 'other'.
 * Il microfono si chiude da solo quando si cambia schermata (chi lo apre chiama stop()).
 */
import { detectPitch, rms } from './engine/pitch.js';
import { audioContext } from './audio.js';

/** Soglia di rumore: sotto questo livello il suono è considerato silenzio. */
export const GATES = { bassa: 0.004, media: 0.01, alta: 0.025 };
const EVERY_MS = 30;                 // un'analisi ogni 30 ms circa (basta per i 150 ms di stabilità)

export const micSupported = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.isSecureContext !== false);

function fail(reason, cause) { const e = new Error(reason); e.reason = reason; e.cause = cause; return e; }

export async function startMic(onFrame, opts = {}) {
  if (!micSupported()) throw fail('unsupported');
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
  } catch (e) {
    if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')) throw fail('denied', e);
    if (e && (e.name === 'NotFoundError' || e.name === 'OverconstrainedError')) throw fail('nomic', e);
    throw fail('other', e);
  }
  const ctx = audioContext();
  const src = ctx.createMediaStreamSource(stream);
  const an = ctx.createAnalyser();
  an.fftSize = 2048;
  src.connect(an);                               // NON va agli altoparlanti: niente ritorno
  const buf = new Float32Array(an.fftSize);
  let gate = GATES[opts.gate] || GATES.media;
  let stopped = false, raf = 0, last = 0;

  function loop(t) {
    if (stopped) return;
    raf = requestAnimationFrame(loop);
    if (t - last < EVERY_MS) return;
    last = t;
    an.getFloatTimeDomainData(buf);
    const res = detectPitch(buf, ctx.sampleRate, { minRms: gate });
    onFrame(res, t, rms(buf));
  }
  raf = requestAnimationFrame(loop);

  return {
    setGate(g) { gate = GATES[g] || gate; },
    stop() {
      stopped = true;
      cancelAnimationFrame(raf);
      try { src.disconnect(); } catch (e) { /* già staccato */ }
      stream.getTracks().forEach(tr => tr.stop());
    },
  };
}

/** Messaggio chiaro per ogni errore del microfono. */
export function micErrorText(reason) {
  if (reason === 'denied') return 'Il permesso del microfono è stato negato: continuo con le risposte a tocco. Per riattivarlo tocca il lucchetto accanto all\'indirizzo, poi Autorizzazioni → Microfono → Consenti, e ricarica la pagina.';
  if (reason === 'nomic') return 'Non trovo nessun microfono su questo dispositivo: continuo con le risposte a tocco.';
  if (reason === 'unsupported') return 'Questo browser non permette di usare il microfono qui (serve Chrome e la pagina in https): continuo con le risposte a tocco.';
  return 'Non riesco ad aprire il microfono: continuo con le risposte a tocco.';
}
