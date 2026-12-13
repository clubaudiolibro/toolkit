// Rilevamento della nota con segnali sintetici a frequenze note.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectPitch, centsOff, freqToMidi, createStability } from '../../js/trainer/engine/pitch.js';

const SR = 48000, N = 2048;
const midiFreq = m => 440 * Math.pow(2, (m - 69) / 12);

// generatore pseudo-casuale ripetibile
function rng(seed = 1) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647); }

function sine(f, amp = 0.5, sr = SR, n = N) {
  const b = new Float32Array(n);
  for (let i = 0; i < n; i++) b[i] = amp * Math.sin(2 * Math.PI * f * i / sr);
  return b;
}
/** Suono «da chitarra»: armoniche con fondamentale debole (caso tipico degli errori d'ottava). */
function rich(f, sr = SR, n = N) {
  const amps = [0.35, 1, 0.6, 0.45, 0.3, 0.2, 0.12];
  const b = new Float32Array(n);
  for (let h = 1; h <= amps.length; h++) {
    if (f * h > sr / 2) break;
    for (let i = 0; i < n; i++) b[i] += 0.15 * amps[h - 1] * Math.sin(2 * Math.PI * f * h * i / sr + h);
  }
  return b;
}
/** Corda pizzicata (Karplus-Strong, come l'audio dell'app), letta dopo l'attacco. */
function pluck(f, sr = SR, n = N, rnd = rng(7)) {
  const P = sr / f, len = n + 4096;
  const Ni = Math.floor(P - 0.5);
  const y = new Float32Array(len);
  for (let i = 0; i < Ni; i++) y[i] = rnd() * 2 - 1;
  for (let i = Ni; i < len; i++) y[i] = 0.996 * 0.5 * (y[i - Ni] + y[i - Ni - 1 < 0 ? 0 : i - Ni - 1]);
  // frequenza reale di questo KS: sr / (Ni + 0.5)
  return { buf: y.slice(4096, 4096 + n), real: sr / (Ni + 0.5) };
}
function addNoise(b, amp, rnd = rng(3)) { return b.map(x => x + amp * (rnd() * 2 - 1)); }

// tutte le note della chitarra: E2 (40) … tasto 15 del cantino G5 (79)
const GUITAR = Array.from({ length: 40 }, (_, i) => 40 + i);

test('sinusoidi: ogni nota della chitarra entro ±5 cent', () => {
  for (const m of GUITAR) {
    const r = detectPitch(sine(midiFreq(m)), SR);
    assert.ok(r, 'nessuna nota per ' + m);
    assert.ok(Math.abs(centsOff(r.freq, m)) < 5, `${m}: ${r.freq.toFixed(2)} Hz`);
  }
});

test('suoni ricchi di armoniche (fondamentale debole): ottava giusta', () => {
  for (const m of GUITAR) {
    const r = detectPitch(rich(midiFreq(m)), SR);
    assert.ok(r, 'nessuna nota per ' + m);
    assert.equal(Math.round(freqToMidi(r.freq)), m, `${m}: ${r.freq.toFixed(2)} Hz`);
    assert.ok(Math.abs(centsOff(r.freq, m)) < 8);
  }
});

test('corda pizzicata sintetica con rumore', () => {
  for (const m of GUITAR) {
    const { buf, real } = pluck(midiFreq(m));
    const r = detectPitch(addNoise(buf, 0.02), SR);
    assert.ok(r, 'nessuna nota per ' + m);
    assert.ok(Math.abs(1200 * Math.log2(r.freq / real)) < 10, `${m}: ${r.freq.toFixed(2)} vs ${real.toFixed(2)}`);
  }
});

test('anche a 44100 Hz', () => {
  for (const m of [40, 45, 52, 64, 76]) {
    const r = detectPitch(sine(midiFreq(m), 0.4, 44100), 44100);
    assert.ok(Math.abs(centsOff(r.freq, m)) < 5);
  }
});

test('stonature: lo scarto in cent si legge giusto', () => {
  const f = midiFreq(57) * Math.pow(2, 30 / 1200);          // A3 crescente di 30 cent
  const r = detectPitch(sine(f), SR);
  assert.ok(Math.abs(centsOff(r.freq, 57) - 30) < 3);
});

test('silenzio e rumore: nessuna nota', () => {
  assert.equal(detectPitch(new Float32Array(N), SR), null);
  assert.equal(detectPitch(sine(220, 0.003), SR), null);            // sotto la soglia di rumore
  const noise = addNoise(new Float32Array(N), 0.3, rng(11));
  assert.equal(detectPitch(noise, SR), null);
});

test('stabilità: accetta dopo 150 ms entro ±50 cent dalla nota attesa', () => {
  const st = createStability({ holdMs: 150, tolerance: 50, expected: 55 });
  const g = { freq: midiFreq(55) * Math.pow(2, 20 / 1200) };       // G3 +20 cent
  assert.equal(st.push(g, 0).accepted, false);
  assert.equal(st.push(g, 100).accepted, false);
  assert.equal(st.push(g, 160).accepted, true);
  assert.equal(st.push(g, 200).accepted, false);                   // una volta sola
});

test('stabilità: ottava sbagliata, nota sbagliata o troppo stonata non valgono', () => {
  for (const f of [midiFreq(67), midiFreq(56), midiFreq(55) * Math.pow(2, 60 / 1200)]) {
    const st = createStability({ holdMs: 150, tolerance: 50, expected: 55 });
    let ok = false;
    for (let t = 0; t <= 500; t += 40) ok = ok || st.push({ freq: f }, t).accepted;
    assert.equal(ok, false, f);
  }
});

test('stabilità: un buco (silenzio) fa ripartire il conteggio', () => {
  const st = createStability({ holdMs: 150, expected: 45 });
  const a = { freq: midiFreq(45) };
  st.push(a, 0); st.push(a, 100); st.push(null, 120);
  assert.equal(st.push(a, 140).accepted, false);
  assert.equal(st.push(a, 300).accepted, true);
});
