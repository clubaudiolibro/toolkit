/**
 * Suona il brano — si leggono le note di una canzone (blocchi: larghezza = durata, altezza = altezza della nota)
 * e si trovano sul manico usando solo la zona evidenziata, toccando o suonando (microfono). Il tempo non conta.
 * I brani stanno in engine/songs.js, la logica in engine/melody.js.
 */
import { el, icon, ctl, chips, secs, pct, toast, notes } from '../ui.js';
import { createFretboard } from '../fretboard.js';
import { createFeedback } from '../feedback.js';
import { createNoteTracker, freqToMidi } from '../engine/pitch.js';
import { STRINGS, midiToName } from '../engine/theory.js';
import { SONGS, song as songById } from '../engine/songs.js';
import { MIN_FRETS, zoneMap, zoneOk, tonicsFor, buildTune, barStart, judgeTap, judgeHeard, heardAdvance, playCounts, byPlays, pickLeast } from '../engine/melody.js';
import { startMic, micErrorText, micSupported } from '../mic.js';
import { playNote, unlock, stopAll } from '../audio.js';
import { setupScreen, kpi, fmtNote } from './common.js';
import { sessionsOf } from '../engine/stats.js';
import { MAX_FRETS } from '../config.js';
import * as store from '../store.js';

const EX = 'suona-brano';
const RANDOM = 'caso';
const ZONES = [[0, 5], [3, 7], [5, 8], [7, 10], [9, 12]];
const DEFAULTS = { song: RANDOM, from: 0, to: 5, keys: 'easy', names: true, mode: 'tap' };
const WRONG_MS = 800, OK_MS = 350;
const LISTEN_BEAT = 560;                         // «Ascolta»: millisecondi per tempo
const AFTER_LISTEN_MS = 700;                     // dopo «Ascolta» il microfono aspetta che il suono si spenga

const counts = () => playCounts(sessionsOf(store.sessions(), EX));
export const timesText = n => (n === 0 ? 'mai suonato' : n === 1 ? '1 volta' : `${n} volte`);
export const zoneText = (from, to) => `Tasti ${from}–${to}`;
const errorsText = n => (n ? `${n} ${n === 1 ? 'errore' : 'errori'}` : '');
const keyText = (s, root) => fmtNote(root) + (s.minor ? ' minore' : ' maggiore');

/* ============================================================== impostazioni */

export function render(ctx) {
  ctx.setTitle('Suona il brano');
  ctx.setBack('#/');
  const s = store.getLast(EX, DEFAULTS);
  if (!zoneOk(s.from, s.to)) { s.from = DEFAULTS.from; s.to = DEFAULTS.to; }
  if (s.song !== RANDOM && !songById(s.song)) s.song = RANDOM;
  const save = () => store.setLast(EX, s);
  const played = counts();

  const songSel = el('select', { class: 'tk-input', id: 'sb-song', 'aria-label': 'Brano' });
  const songInfo = el('p', { class: 'ctl-hint', 'aria-live': 'polite' });
  const zoneBox = el('div', { class: 'chips', role: 'group', 'aria-label': 'Zona del manico' });
  const range = el('div', { class: 'range-row' });
  const neckBox = el('div', { class: 'sb-zone-neck' });
  const micNote = el('p', { class: 'ctl-hint', text: 'Contano la nota e l\'ottava (entro ±40 cent). La corda e il tasto non si riconoscono dal suono: resta tu nella zona evidenziata. Puoi sempre rispondere anche toccando.' });
  const micLink = el('a', { class: 'tk-btn tk-btn--sm tk-btn--tint mic-test-link', href: '#/microfono/es/' + EX }, icon('mic'), el('span', { text: 'Prova il microfono' }));
  let fb = null;

  /** Menu dei brani, dal meno al più suonato e raggruppati per numero di volte. */
  function paintSongs() {
    songSel.textContent = '';
    songSel.appendChild(el('option', { value: RANDOM, text: 'A caso, tra i meno suonati' }));
    const groups = new Map();
    for (const x of byPlays(played)) { const n = played[x.id].n; if (!groups.has(n)) groups.set(n, []); groups.get(n).push(x); }
    for (const [n, list] of groups) {
      songSel.appendChild(el('optgroup', { label: n === 0 ? `Mai suonati (${list.length})` : `Suonati ${timesText(n)} (${list.length})` },
        list.map(x => el('option', { value: x.id, text: n ? `${x.title} · ${timesText(n)}` : x.title, disabled: !tonicsFor(x, s.from, s.to, s.keys).length }))));
    }
    songSel.value = s.song;
    paintInfo();
  }
  function paintInfo() {
    if (s.song === RANDOM) {
      const done = SONGS.filter(x => played[x.id].n).length;
      songInfo.textContent = `Brani già suonati: ${done} su ${SONGS.length}.`;
      return;
    }
    const c = played[s.song];
    songInfo.textContent = c.n ? `Suonato ${timesText(c.n)}, l'ultima il ${new Date(c.last).toLocaleDateString('it-IT', { day: 'numeric', month: 'long' })}. Miglior precisione ${pct(c.best)}.` : 'Mai suonato finora.';
  }
  songSel.addEventListener('change', () => { s.song = songSel.value; save(); paintInfo(); });

  const fretSelect = (label, min, max, value, onPick) => {
    const x = el('select', { class: 'tk-input select-sm', 'aria-label': label });
    for (let f = min; f <= max; f++) x.appendChild(el('option', { value: f, text: String(f), selected: f === value }));
    x.addEventListener('change', () => onPick(Number(x.value)));
    return x;
  };
  function setZone(from, to) {
    s.from = from; s.to = to;
    if (s.song !== RANDOM && !tonicsFor(songById(s.song), from, to, s.keys).length) s.song = RANDOM;
    save(); paintZone(); paintSongs();
  }
  function paintZone() {
    zoneBox.textContent = ''; range.textContent = ''; neckBox.textContent = '';
    for (const [a, b] of ZONES) {
      zoneBox.appendChild(el('button', { type: 'button', class: 'tk-chip', 'aria-pressed': String(s.from === a && s.to === b), text: a === 0 ? 'Primi 5 tasti' : `${a}–${b}`, on: { click: () => setZone(a, b) } }));
    }
    const gap = MIN_FRETS - 1;
    range.append(el('span', { class: 'ctl-label', text: 'oppure dal' }), fretSelect('Dal tasto', 0, MAX_FRETS - gap, s.from, v => setZone(v, Math.max(s.to, v + gap))),
      el('span', { class: 'ctl-label', text: 'al' }), fretSelect('Al tasto', s.from + gap, MAX_FRETS, s.to, v => setZone(s.from, v)));
    if (fb) fb.destroy();
    fb = board(s, { sound: false });
    neckBox.appendChild(fb.el);
  }

  const showMic = () => { micNote.hidden = micLink.hidden = s.mode !== 'mic'; };
  setupScreen(ctx, {
    title: 'Suona il brano',
    intro: 'Leggi le note di una canzone e trovale sul manico, usando solo la zona evidenziata. La prima nota te la mostra il manico, così parti dall\'ottava giusta; per le altre, un blocco più in alto è un suono più acuto. Vai al tuo passo: il tempo non conta.',
    controls: [
      ctl('Brano', el('div', { class: 'sb-song' }, songSel, songInfo)),
      ctl('Zona del manico', el('div', { class: 'sb-zone' }, zoneBox, range, neckBox), `Almeno ${MIN_FRETS} tasti: con meno mancherebbero delle note.`),
      ctl('Tonalità', chips('Tonalità', [['easy', 'Facili'], ['all', 'Tutte e 12']], s.keys, v => { s.keys = v; save(); }), 'Scelta a caso tra quelle in cui tutte le note del brano stanno nella zona. «Facili» preferisce quelle con poche alterazioni.'),
      ctl('Nomi delle note', chips('Nomi delle note', [[true, 'Scritti'], [false, 'Solo la prima']], s.names, v => { s.names = v; save(); }), 'Con «Solo la prima» ricavi le altre dall\'altezza dei blocchi e a orecchio.'),
      ctl('Come rispondi', chips('Come rispondi', [['tap', 'Tocco'], ['mic', 'Microfono']], s.mode, v => { s.mode = v; save(); showMic(); })),
      micNote, micLink,
    ],
    start: () => start(ctx, { ...s }),
  });
  ctx.onLeave(() => { if (fb) fb.destroy(); });
  showMic(); paintZone(); paintSongs();
}

/** Manico con la zona evidenziata: intero su tablet e PC, sul telefono solo la zona con un tasto per lato. */
function board({ from, to }, extra) {
  const small = window.innerWidth < 700;
  const frets = small ? [Math.max(0, from - 1), Math.min(MAX_FRETS, to + 1)] : [0, Math.max(12, store.settings().frets || 12, to)];
  const cells = new Map();
  for (let st = 1; st <= 6; st++) for (let f = frets[0]; f <= frets[1]; f++) cells.set(st + '-' + f, f >= from && f <= to ? 'zone' : 'out');
  const pref = store.settings().neck;
  return createFretboard({ frets, cells, marks: [], labels: 'none', orientation: pref && pref !== 'auto' ? pref : 'horizontal', ...extra });
}

/* ============================================================== svolgimento */

/** s = impostazioni del giro; avoid = brano appena fatto (con «A caso» non si ripete subito). */
async function start(ctx, s, avoid = null) {
  const playable = SONGS.filter(x => tonicsFor(x, s.from, s.to, s.keys).length);
  const song = s.song === RANDOM ? pickLeast(playable, counts(), avoid) : songById(s.song);
  if (!song) { toast('In questa zona non si può suonare nessun brano: allargala'); return; }
  const tonics = tonicsFor(song, s.from, s.to, s.keys);
  const tune = buildTune(song, tonics[Math.floor(Math.random() * tonics.length)]);
  const N = tune.notes, zone = zoneMap(s.from, s.to);

  // microfono (ripiego sul tocco, come negli altri esercizi)
  let mic = null, mode = s.mode, micError = null, onFrame = null, left = false;
  ctx.onLeave(() => { left = true; });
  if (mode === 'mic') {
    if (!micSupported()) { mode = 'tap'; micError = 'unsupported'; }
    else {
      try { mic = await startMic((res, t, lv) => onFrame && onFrame(res, t, lv), { gate: store.settings().micGate || 'media' }); }
      catch (e) { mode = 'tap'; micError = e.reason || 'other'; }
    }
    if (left) { if (mic) mic.stop(); return; }                     // schermata cambiata durante la richiesta del permesso
  }
  if (micError) toast(notes(micErrorText(micError)), 7000);

  /* ---- schermata ---- */
  const view = ctx.view;
  view.textContent = '';
  ctx.keepAwake();
  const card = el('section', { class: 'tk-card block quiz sb-play' });
  view.appendChild(card);
  if (card.getBoundingClientRect().top < 0) card.scrollIntoView({ block: 'start' });   // si arriva dal fondo delle impostazioni
  const fx = createFeedback(card);
  const progress = el('span', { class: 'quiz-count' });
  const errorsOut = el('span', { class: 'quiz-score' });
  const bar = el('div', { class: 'quiz-bar', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': N.length }, el('span'));

  /* blocchi delle note */
  const BEAT = window.innerWidth < 700 ? 60 : 76;
  const lead = tune.pickup ? song.bar - tune.pickup : 0;           // levare: la prima stanghetta cade dopo il levare
  const lo = Math.min(...N.map(n => n.midi)), hi = Math.max(...N.map(n => n.midi));
  const step = 92 / Math.max(7, hi - lo);
  const x = t => t * BEAT;
  const roll = el('div', { class: 'sb-roll-in', style: `width:${x(tune.length)}px` });
  const unit = song.meter === '6/8' ? 1.5 : 1;                      // righe sottili: una per movimento
  for (let t = tune.pickup % unit; t <= tune.length; t += unit) roll.appendChild(el('i', { class: 'sb-beat' + ((t + lead) % song.bar ? '' : ' is-bar'), style: `left:${x(t)}px` }));
  const blocks = N.map((n, k) => {
    const b = el('span', { class: 'sb-note', style: `left:${x(n.at) + 2}px;width:${x(n.dur) - 4}px;top:${10 + (hi - n.midi) * step}px`, text: s.names || k === 0 ? fmtNote(n.name) : '' });
    roll.appendChild(b);
    return b;
  });
  const scroller = el('div', { class: 'sb-roll', tabindex: 0, role: 'group', 'aria-label': s.names ? 'Note del brano: ' + N.map(n => fmtNote(n.name)).join(' ') : 'Note del brano' }, roll);

  const heard = el('div', { class: 'mic-live', 'aria-live': 'off' });
  const fb = board(s, { sound: false, onTap: (st, f) => tapped(st, f) });
  const listenLabel = el('span', { text: 'Ascolta' });
  const listenBtn = el('button', { type: 'button', class: 'tk-btn', on: { click: () => (listening ? stopListen() : listen()) } }, icon('sound'), listenLabel);
  const helpBtn = el('button', { type: 'button', class: 'tk-btn', on: { click: () => { if (done) return; if (i) fail(); hint = true; paintNeck(); } } }, icon('target'), el('span', { text: 'Mostra dove' }));
  const barBtn = el('button', { type: 'button', class: 'tk-btn', on: { click: () => restart(barStart(N, i, song.bar, lead)) } }, icon('undo'), el('span', { text: 'Ricomincia battuta' }));
  const songBtn = el('button', { type: 'button', class: 'tk-btn', on: { click: () => { if (!done) { errors = 0; t0 = 0; score.fill(null); restart(0); } } } }, icon('repeat'), el('span', { text: 'Ricomincia brano' }));
  card.append(
    el('div', { class: 'quiz-head' }, progress, errorsOut), bar,
    el('div', { class: 'sb-head' }, el('h2', { text: song.title }),
      el('div', { class: 'sb-tags' },
        el('span', { class: 'tk-badge', text: zoneText(s.from, s.to) }),
        el('span', { class: 'tk-badge tk-badge--neutral', text: keyText(song, tune.root) }),
        el('span', { class: 'tk-badge tk-badge--neutral', text: song.meter || `${song.bar}/4` }))),
    scroller, fb.el);
  if (mode === 'mic') card.appendChild(heard);
  card.append(el('div', { class: 'sb-tools' }, listenBtn, helpBtn, barBtn, songBtn), fx.slot);

  /* ---- stato del giro ---- */
  let i = 0, errors = 0, hint = false, t0 = 0, done = false;
  const score = N.map(() => null);                                 // per nota: true = al primo colpo, false = no; vale il primo tentativo, anche se si rifà la battuta
  const fail = () => { score[i] = score[i] ?? false; };
  let prev = null, deafUntil = 0;                                  // nota appena indovinata; istante fino a cui il microfono non conta
  let listening = false, timers = [], flashTimer = null, endTimer = null;
  let wrong = [], right = [];
  const tracker = createNoteTracker({ holdMs: 150, tolerance: 40, attackRatio: 1.25 });   // le melodie ripetono spesso la stessa nota

  function cleanup() {
    left = true; onFrame = null;
    timers.forEach(clearTimeout); clearTimeout(flashTimer); clearTimeout(endTimer);
    if (listening) stopAll();
    if (mic) { mic.stop(); mic = null; }
    fx.destroy(); fb.destroy();
  }
  ctx.onLeave(cleanup);

  function paintNeck() {
    const marks = [
      ...((hint || i === 0) && !done ? zone.get(N[i].midi).map(p => ({ ...p, role: 'target', label: fmtNote(N[i].name) })) : []),
      ...right.map(p => ({ ...p, role: 'ok', label: '' })),
      ...wrong.map(p => ({ ...p, role: 'wrong', label: '' })),
    ];
    fb.update({ marks });
  }
  function flashNeck(ok, bad, ms) {
    right = ok; wrong = bad; paintNeck();
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => { right = []; wrong = []; paintNeck(); }, ms);
  }
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const follow = k => scroller.scrollTo({ left: Math.max(0, x(N[k].at) - scroller.clientWidth * 0.3), behavior: calm ? 'auto' : 'smooth' });
  function paint() {
    progress.textContent = `Nota ${Math.min(i + 1, N.length)} di ${N.length}`;
    errorsOut.textContent = errorsText(errors);
    bar.setAttribute('aria-valuenow', i);
    bar.firstChild.style.width = (100 * i / N.length) + '%';
    blocks.forEach((b, k) => {
      b.classList.toggle('is-done', k < i);
      b.classList.toggle('is-now', k === i);
      b.textContent = k < i || k === 0 || s.names ? fmtNote(N[k].name) : '';
    });
    if (i < N.length) follow(i);
  }

  function good(spots, count = 1) {
    for (let k = i; k < i + count; k++) score[k] = score[k] ?? true;
    i += count;
    prev = N[i - 1].midi;
    hint = false;
    fx.clear();
    if (i >= N.length) done = true;
    flashNeck(spots, [], OK_MS);
    paint();
    if (done) { onFrame = null; endTimer = setTimeout(finish, 700); }
  }
  function bad(text, spots) {
    errors++; fail();
    errorsOut.textContent = errorsText(errors);
    fx.flash('wrong');
    fx.say('wrong', text);
    flashNeck([], spots, WRONG_MS);
  }
  /** Riparte dalla nota k. `prev` resta: se l'ultima nota suona ancora, il microfono non la conta come errore. */
  function restart(k) {
    if (done) return;
    if (listening) stopListen();
    i = k; hint = false;
    clearTimeout(flashTimer); right = []; wrong = [];
    fx.clear();
    paint(); paintNeck();
  }
  const named = new Map(N.map(n => [n.midi % 12, n.name]));         // nomi come nel brano (Bb e non A#)
  const nameOf = midi => fmtNote(named.get(midi % 12) || midiToName(midi).replace(/-?\d+$/, ''));
  const octaveText = midi => `La nota è giusta, l'ottava no: cercala più ${midi > N[i].midi ? 'in basso' : 'in alto'} (suono più ${midi > N[i].midi ? 'grave' : 'acuto'}).`;
  const begin = () => { if (!t0) t0 = performance.now(); };

  function tapped(string, fret) {
    if (done) return;
    if (listening) stopListen();
    begin();
    const midi = STRINGS[string] + fret;
    if (mode === 'tap') playNote(midi);                            // col microfono niente suono: lo sentirebbe
    const r = judgeTap({ from: s.from, to: s.to, want: N[i].midi, string, fret });
    if (r === 'ok') good([{ string, fret }]);
    else bad(r === 'out' ? 'Fuori dalla zona: resta nei tasti evidenziati.' : r === 'octave' ? octaveText(midi) : `Questa è ${nameOf(midi)}: riprova.`, [{ string, fret }]);
  }
  onFrame = (res, t, lv) => {
    if (listening || t < deafUntil) { tracker.reset(); heard.textContent = 'Ascolta la melodia…'; return; }
    heard.textContent = res ? `Sento: ${nameOf(Math.round(freqToMidi(res.freq)))} ${Math.round(res.freq)} Hz` : 'Suona…';
    const n = tracker.push(res, t, lv);
    if (done || !n.accepted) return;
    const steps = heardAdvance(N, i, n.midi, prev);
    if (steps) { begin(); good(zone.get(n.midi), steps); return; }
    const r = judgeHeard({ midi: n.midi, want: N[i].midi, prev });
    if (r === 'ring') return;                                      // è ancora la nota di prima che suona
    begin();
    bad(r === 'octave' ? octaveText(n.midi) : `Sento ${nameOf(n.midi)}: riprova.`, zone.get(n.midi) || []);
  };
  heard.textContent = 'Suona…';

  /* ---- ascolto della melodia ---- */
  function listen() {
    unlock();
    listening = true; listenLabel.textContent = 'Ferma';
    N.forEach((n, k) => timers.push(setTimeout(() => {
      playNote(n.midi);
      blocks.forEach((b, j) => b.classList.toggle('is-play', j === k));
      follow(k);
    }, n.at * LISTEN_BEAT)));
    timers.push(setTimeout(stopListen, tune.length * LISTEN_BEAT));
  }
  function stopListen() {
    timers.forEach(clearTimeout); timers = [];
    listening = false; listenLabel.textContent = 'Ascolta';
    stopAll();
    deafUntil = performance.now() + AFTER_LISTEN_MS;
    blocks.forEach(b => b.classList.remove('is-play'));
    if (!done) follow(i);
  }

  /* ---- fine ---- */
  function finish() {
    const ms = Math.round(performance.now() - t0), first = score.filter(Boolean).length;
    cleanup();
    store.addSession({
      esercizio: EX, config: song.id, impostazioni: { ...s, tonalita: tune.root },
      metriche: { accuracy: first / N.length, correct: first, total: N.length, errors, ms, avgMs: Math.round(ms / N.length) }, dettagli: [],
    });
    const n = counts()[song.id].n;
    const others = ZONES.filter(([a, b]) => (a !== s.from || b !== s.to) && tonicsFor(song, a, b, s.keys).length);
    const again = (next, avoidId) => () => { unlock(); start(ctx, next, avoidId); };
    card.textContent = '';
    card.classList.remove('fx-host');
    card.appendChild(el('div', { class: 'done' },
      el('span', { class: 'done-icon' }, icon('check')),
      el('h2', { text: song.title }),
      el('p', { class: 'done-note', text: n === 1 ? 'È la prima volta che lo completi.' : `L'hai completato ${timesText(n)}.` }),
      el('div', { class: 'kpis' },
        kpi('Precisione', pct(first / N.length), `${first} note su ${N.length} al primo colpo`),
        kpi('Errori', String(errors), `${zoneText(s.from, s.to)} · ${keyText(song, tune.root)}`)),
      el('div', { class: 'done-actions' },
        el('button', { type: 'button', class: 'tk-btn tk-btn--primary', text: 'Un altro brano', on: { click: again({ ...s, song: RANDOM }, song.id) } }),
        el('button', { type: 'button', class: 'tk-btn', text: 'Stesso brano, altra zona', on: { click: () => { const [from, to] = others[Math.floor(Math.random() * others.length)]; again({ ...s, song: song.id, from, to })(); } } }),
        el('a', { class: 'tk-btn', href: '#/', text: 'Esercizi' }),
        el('a', { class: 'tk-btn', href: '#/progressi/' + EX, text: 'Progressi' }))));
  }

  paint(); paintNeck();
}
