/**
 * pitch.js — rilevamento di una nota singola (algoritmo YIN, de Cheveigné & Kawahara 2002).
 * Nessun DOM e nessuna Web Audio: riceve campioni (Float32Array) e restituisce la frequenza.
 * Lo usano js/mic.js (microfono) e i test con segnali sintetici (test/pitch.test.mjs).
 *
 * Campo utile per la chitarra: da E2 (82 Hz) a circa C6 (1047 Hz).
 */

export const DEFAULTS = {
  minFreq: 70,          // Hz: un po' sotto il Mi grave
  maxFreq: 1100,        // Hz
  threshold: 0.12,      // soglia YIN (più bassa = più severo)
  minRms: 0.01,         // soglia di rumore: sotto questo livello si considera silenzio
};

/** Livello del segnale (RMS). */
export function rms(buf) {
  let s = 0;
  for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
  return Math.sqrt(s / buf.length);
}

/**
 * Frequenza fondamentale di un blocco di campioni, o null (silenzio o suono non intonato).
 * Restituisce { freq, clarity, rms }: clarity 0..1 (1 = periodico perfetto).
 */
export function detectPitch(buf, sampleRate, opts = {}) {
  const o = { ...DEFAULTS, ...opts };
  const level = rms(buf);
  if (level < o.minRms) return null;
  const tauMin = Math.max(2, Math.floor(sampleRate / o.maxFreq));
  const tauMax = Math.min(Math.floor(sampleRate / o.minFreq), Math.floor(buf.length / 2));
  if (tauMax <= tauMin + 2) return null;
  const W = buf.length - tauMax;                 // finestra di integrazione
  // 1-2. funzione differenza e differenza normalizzata cumulativa
  const d = new Float32Array(tauMax + 1);
  for (let tau = 1; tau <= tauMax; tau++) {
    let sum = 0;
    for (let i = 0; i < W; i++) { const x = buf[i] - buf[i + tau]; sum += x * x; }
    d[tau] = sum;
  }
  const cmnd = new Float32Array(tauMax + 1);
  cmnd[0] = 1;
  let running = 0;
  for (let tau = 1; tau <= tauMax; tau++) {
    running += d[tau];
    cmnd[tau] = running > 0 ? d[tau] * tau / running : 1;
  }
  // 3. primo minimo sotto la soglia (evita gli errori d'ottava verso il basso)
  let tau = -1;
  for (let t = tauMin; t <= tauMax; t++) {
    if (cmnd[t] < o.threshold) {
      while (t + 1 <= tauMax && cmnd[t + 1] < cmnd[t]) t++;
      tau = t; break;
    }
  }
  if (tau < 0) {
    // nessun minimo sotto soglia: si prende il minimo assoluto solo se abbastanza chiaro
    let best = tauMin;
    for (let t = tauMin; t <= tauMax; t++) if (cmnd[t] < cmnd[best]) best = t;
    if (cmnd[best] > 0.3) return null;
    tau = best;
  }
  // 4. interpolazione parabolica per la precisione sotto il campione
  let better = tau;
  if (tau > 1 && tau < tauMax) {
    const a = cmnd[tau - 1], b = cmnd[tau], c = cmnd[tau + 1];
    const den = a + c - 2 * b;
    if (den !== 0) better = tau + (a - c) / (2 * den);
  }
  const freq = sampleRate / better;
  if (freq < o.minFreq || freq > o.maxFreq) return null;
  return { freq, clarity: Math.max(0, Math.min(1, 1 - cmnd[tau])), rms: level };
}

/** Frequenza → numero MIDI con decimali (69 = A4 = 440 Hz). */
export const freqToMidi = f => 69 + 12 * Math.log2(f / 440);
/** Scarto in cent tra una frequenza e una nota MIDI intera. */
export const centsOff = (f, midi) => 1200 * Math.log2(f / (440 * Math.pow(2, (midi - 69) / 12)));

/**
 * Stabilità: una nota viene «accettata» quando la stessa nota (MIDI intero più vicino) resta
 * per almeno holdMs. Con expected impostato, conta solo se la frequenza è entro ±tolerance cent
 * dalla nota attesa (nota e ottava giuste).
 *
 *   const st = createStability({ holdMs: 150, tolerance: 50 });
 *   st.push(result, timeMs) → { midi, cents, stableMs, accepted }
 */
export function createStability({ holdMs = 150, tolerance = 50, expected = null } = {}) {
  let cur = null, since = 0, done = false;
  return {
    setExpected(m) { expected = m; cur = null; done = false; },
    reset() { cur = null; done = false; },
    push(res, t) {
      if (!res) { cur = null; return { midi: null, cents: 0, stableMs: 0, accepted: false }; }
      const midi = Math.round(freqToMidi(res.freq));
      const cents = centsOff(res.freq, midi);
      const target = expected != null ? expected : midi;
      const ok = Math.abs(centsOff(res.freq, target)) <= tolerance;
      const key = ok ? target : 'x' + midi;
      if (key !== cur) { cur = key; since = t; }
      const stableMs = t - since;
      const accepted = ok && stableMs >= holdMs && !done;
      if (accepted) done = true;
      return { midi, cents, stableMs, accepted, match: ok };
    },
  };
}

/**
 * Nota stabile qualunque (senza nota attesa): restituisce il MIDI intero quando la stessa nota resta per
 * almeno holdMs entro ±tolerance cent. Lo stesso suono tenuto non conta due volte: per contare ancora la stessa
 * nota serve un nuovo attacco (silenzio, oppure il livello che risale), per una nota diversa basta suonarla.
 *
 *   const tr = createNoteTracker({ holdMs: 150, tolerance: 40 });
 *   tr.push(result, timeMs, rms) → { midi, accepted }   // accepted = true una sola volta per nota suonata
 */
export function createNoteTracker({ holdMs = 150, tolerance = 40, attackRatio = 1.6, silenceMs = 90 } = {}) {
  let cur = null, since = 0;          // nota (MIDI) che si sta ascoltando e da quando
  let spent = null;                   // nota già contata e ancora in corso
  let low = Infinity;                 // livello più basso dall'ultimo conteggio (per riconoscere un nuovo attacco)
  let quietSince = null;
  return {
    reset() { cur = null; spent = null; low = Infinity; quietSince = null; },
    push(res, t, level = 0) {
      if (!res) {
        cur = null;
        if (quietSince == null) quietSince = t;
        if (spent != null && t - quietSince >= silenceMs) { spent = null; low = Infinity; }
        return { midi: null, accepted: false };
      }
      quietSince = null;
      const m = Math.round(freqToMidi(res.freq));
      if (Math.abs(centsOff(res.freq, m)) > tolerance) { cur = null; return { midi: null, accepted: false }; }
      if (spent != null) {
        if (m !== spent) spent = null;                                   // nota diversa: di nuovo valida
        else {
          low = Math.min(low, level);
          if (level > low * attackRatio && level > 0) { spent = null; cur = null; low = Infinity; }   // stessa nota ripizzicata
        }
      }
      if (m !== cur) { cur = m; since = t; }
      if (spent == null && t - since >= holdMs) { spent = m; low = level || Infinity; return { midi: m, accepted: true }; }
      return { midi: m, accepted: false };
    },
  };
}
