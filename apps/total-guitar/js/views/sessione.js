/**
 * sessione.js — la sessione in corso (#/sessione): un esercizio alla volta, con il timer già avviato.
 *
 *   interattivo → il drill di Guitar Trainer, dentro questa pagina, con le impostazioni del preset;
 *   tablatura   → anteprima e visualizzatore di TabShelf a schermo intero;
 *   libero      → istruzioni e metronomo.
 * «Fatto» chiede una sola cosa (voto, BPM o livello; nulla per gli interattivi, che misurano da soli).
 * Alla fine: riepilogo e «Hai ancora tempo?».
 */
import * as gtStore from '../../../guitar-trainer/js/store.js';
import { chips } from '../../../guitar-trainer/js/ui.js';
import { audioContext, output, unlock, stopAll } from '../../../guitar-trainer/js/audio.js';
import { createMetronome, clampBpm } from '../../../guitar-trainer/js/metronome.js';
import * as trovaNota from '../../../guitar-trainer/js/views/trova-nota.js';
import * as cheNota from '../../../guitar-trainer/js/views/che-nota.js';
import * as scale from '../../../guitar-trainer/js/views/scale.js';
import * as scaleMaggiori from '../../../guitar-trainer/js/views/scale-maggiori.js';
import * as intervalli from '../../../guitar-trainer/js/views/intervalli.js';
import * as accordiOrecchio from '../../../guitar-trainer/js/views/accordi-orecchio.js';
import * as costruisci from '../../../guitar-trainer/js/views/costruisci.js';
import * as gradi from '../../../guitar-trainer/js/views/gradi.js';
import * as trovaGradi from '../../../guitar-trainer/js/views/trova-gradi.js';
import { openViewer } from '../../../tabshelf/js/viewer.js';
import { thumbUrl } from '../../../tabshelf/js/storage.js';
import { updateDocument } from '../../../tabshelf/js/actions.js';
import { docTitle } from '../../../tabshelf/js/filter.js';
import { loadLibrary, esercizio, sottobiettivo, documentById, progressNow, candidatesNow } from '../data.js';
import { plan } from '../engine.js';
import { drillTitle } from '../presets.js';
import * as session from '../session.js';
import { el, icon, toast, ready, attempt, numberInput, textArea, confirmBox } from '../tg-ui.js';
import { kindIcon, kindLabel, clock } from './sessione-ui.js';

const DRILL_VIEWS = {
  'trova-nota': trovaNota, 'che-nota': cheNota, 'trova-gradi': trovaGradi, scale, 'scale-maggiori': scaleMaggiori,
  intervalli, 'accordi-orecchio': accordiOrecchio, 'costruisci-accordo': costruisci, gradi,
};
const EXTRA_MINUTES = [5, 10, 15, 20, 30];

export async function render(ctx) {
  const view = ctx.view;
  ctx.setBack('#/oggi');
  ctx.setTitle('Sessione');
  if (!(await ready(ctx))) return;
  await loadLibrary();
  if (!session.get()) { ctx.go('#/oggi'); return; }

  const cleanups = [];
  const onLeave = (fn) => cleanups.push(fn);
  ctx.onLeave(() => { session.pause(); for (const fn of cleanups.splice(0)) { try { fn(); } catch (e) { /* niente */ } } stopAll(); });
  ctx.keepAwake();

  const it = session.current();
  if (!it) { renderSummary(ctx); return; }
  renderItem(ctx, it, onLeave);
}

/* ================================================================ ESERCIZIO IN CORSO */

function renderItem(ctx, it, onLeave) {
  const view = ctx.view;
  const s = session.get();
  const n = s.current + 1;
  const sotto = sottobiettivo(it.sottoId);
  ctx.setTitle(`Esercizio ${n} di ${s.items.length}`);

  /* ---------- testata con timer e comandi ---------- */
  const time = el('strong', { class: 'tg-clock', 'aria-live': 'off' });
  const timeLabel = el('span', { class: 'tg-clock-label' });
  const pauseBtn = el('button', { type: 'button', class: 'tk-btn' });
  const doneBtn = el('button', { type: 'button', class: 'tk-btn tk-btn--primary' }, icon('check'), el('span', { text: 'Fatto' }));
  const skipBtn = el('button', { type: 'button', class: 'tk-btn', text: 'Salta' });
  const head = el('section', { class: 'tk-card block tg-focus' },
    el('div', { class: 'tg-focus-top' },
      el('span', { class: 'tk-icon-disc' }, kindIcon(it)),
      el('span', { class: 'tg-row-text' },
        el('strong', { class: 'tg-focus-title', text: it.title }),
        el('span', { class: 'tg-row-sub', text: [kindLabel(it), sotto ? sotto.nome : null, it.minutes + ' min'].filter(Boolean).join(' · ') }))),
    el('div', { class: 'tg-focus-timer' }, el('div', { class: 'tg-clock-box' }, time, timeLabel),
      el('div', { class: 'tg-focus-btns' }, pauseBtn, skipBtn, doneBtn)),
    el('div', { class: 'tg-steps-bar', 'aria-hidden': 'true' }, ...s.items.map((x, i) =>
      el('span', { class: 'tg-step' + (i === s.current ? ' is-now' : x.status === 'done' ? ' is-done' : x.status === 'skipped' ? ' is-skip' : '') }))));
  const body = el('div', { class: 'tg-focus-body' });
  view.append(head, body);

  /* ---------- timer ---------- */
  const total = it.minutes * 60;
  let beeped = session.elapsedSec() >= total;
  const paintTime = () => {
    const left = total - session.elapsedSec();
    time.textContent = clock(left);
    head.classList.toggle('is-over', left < 0);
    timeLabel.textContent = !session.running() ? 'In pausa' : left < 0 ? 'Tempo finito: continua o tocca Fatto' : 'Rimanenti';
    if (left < 0 && !beeped) { beeped = true; signal(); }
  };
  const paintPause = () => {
    pauseBtn.textContent = '';
    pauseBtn.append(icon(session.running() ? 'stop' : 'play'), el('span', { text: session.running() ? 'Pausa' : 'Riprendi' }));
  };
  pauseBtn.addEventListener('click', () => { if (session.running()) session.pause(); else session.resume(); paintPause(); paintTime(); });
  session.resume();
  paintPause(); paintTime();
  const tick = setInterval(paintTime, 250);
  onLeave(() => clearInterval(tick));

  /* ---------- contenuto ---------- */
  const es = it.kind === 'esercizio' ? esercizio(it.id) : null;
  const doc = it.kind === 'tab' ? documentById(it.id) : null;
  let metro = null;
  if (it.kind === 'tab') body.appendChild(tabContent(doc));
  else if (es && es.variante === 'interattivo') body.appendChild(drillContent(ctx, es, onLeave));
  else if (es) { const f = freeContent(es); metro = f.metro; body.appendChild(f.el); }
  else body.appendChild(el('div', { class: 'tk-card block' }, el('p', { text: 'Questo elemento non esiste più (eliminato). Tocca «Salta».' })));
  onLeave(() => { if (metro) metro.stop(); });

  /* ---------- Fatto / Salta ---------- */
  skipBtn.addEventListener('click', async () => {
    if (metro) metro.stop();
    if (await attempt(() => session.finishCurrent('skipped'), 'Saltato')) ctx.rerender();
  });
  doneBtn.addEventListener('click', () => {
    if (metro) metro.stop();
    askResult(ctx, it, es, doc, head);
  });
  document.querySelector('.top-actions')?.replaceChildren(
    el('button', { type: 'button', class: 'round-btn', title: 'Termina la sessione', 'aria-label': 'Termina la sessione', on: { click: () => endSession(ctx) } }, icon('close')));
  onLeave(() => document.querySelector('.top-actions')?.replaceChildren());
}

/** Segnale leggero a tempo scaduto (due bip brevi e una vibrazione, se il telefono può). */
function signal() {
  try {
    const c = audioContext();
    if (c) {
      for (const at of [0, 0.22]) {
        const osc = c.createOscillator(), g = c.createGain(), t = c.currentTime + at;
        osc.frequency.value = 880;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.35, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
        osc.connect(g).connect(output());
        osc.start(t); osc.stop(t + 0.2);
      }
    }
  } catch (e) { /* senza audio va bene lo stesso */ }
  try { navigator.vibrate && navigator.vibrate([120, 80, 120]); } catch (e) { /* niente */ }
}

/** Drill di Guitar Trainer dentro la sessione, con le impostazioni dell'esercizio. */
function drillContent(ctx, es, onLeave) {
  const mod = DRILL_VIEWS[es.drill];
  const box = el('div', { class: `view view--es view--${es.drill} tg-embed` });
  if (!mod) { box.appendChild(el('p', { text: 'Esercizio non disponibile.' })); return box; }
  let drillCleanup = null;
  const sub = {
    params: [], view: box,
    setTitle() {}, setBack() {},
    onLeave(fn) { drillCleanup = fn; },
    keepAwake() { ctx.keepAwake(); },
    go() { paint(); },              // «Esercizi», «Ancora una sessione»…: si resta qui e si riparte
    rerender() { paint(); },
  };
  function paint() {
    if (drillCleanup) { try { drillCleanup(); } catch (e) { /* niente */ } drillCleanup = null; }
    stopAll();
    box.textContent = '';
    gtStore.setLast(es.drill, { ...(gtStore.getStato('ultimo:' + es.drill) || {}), ...(es.preset || {}) });
    Promise.resolve(mod.render(sub)).catch((e) => { console.error(e); box.textContent = 'Errore nell\'esercizio: ' + e.message; });
  }
  onLeave(() => { if (drillCleanup) { try { drillCleanup(); } catch (e) { /* niente */ } } });
  paint();
  return box;
}

/** Tablatura: anteprima grande e visualizzatore di TabShelf a schermo intero. */
function tabContent(doc) {
  if (!doc) return el('div', { class: 'tk-card block' }, el('p', { text: 'Questa tablatura non è più nella Libreria. Tocca «Salta».' }));
  const img = el('img', { class: 'tg-tab-thumb', alt: '' });
  if (doc.thumb_path) thumbUrl(doc.thumb_path).then((u) => { if (u) img.src = u; }).catch(() => {});
  const open = () => {
    document.body.classList.add('sec-lib');           // gli stili della Libreria valgono solo con questa classe
    openViewer([doc], 0);
    const obs = new MutationObserver(() => {
      if (!document.body.classList.contains('viewer-open')) { document.body.classList.remove('sec-lib'); obs.disconnect(); }
    });
    obs.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  };
  return el('section', { class: 'tk-card block tg-tab' },
    el('button', { type: 'button', class: 'tg-tab-open', 'aria-label': 'Apri a schermo intero', on: { click: open } }, img),
    el('div', { class: 'tg-tab-info' },
      el('strong', { text: docTitle(doc) }),
      doc.artist ? el('span', { class: 'tg-row-sub', text: doc.artist }) : null,
      doc.notes ? el('p', { class: 'tg-notes', text: doc.notes }) : null,
      el('button', { type: 'button', class: 'tk-btn tk-btn--tint', on: { click: open } }, icon('play'), el('span', { text: 'Apri a schermo intero' }))));
}

/** Esercizio libero: istruzioni e, se previsto, metronomo. */
function freeContent(es) {
  const box = el('section', { class: 'tk-card block tg-free' });
  box.appendChild(el('p', { class: 'tg-instr', text: es.istruzioni || 'Nessuna istruzione.' }));
  const p = es.preset || {};
  if (!p.metronomo) return { el: box, metro: null };
  let bpm = clampBpm(p.bpm || 70);
  const out = el('strong', { class: 'tg-bpm', text: String(bpm) });
  const dot = el('span', { class: 'tg-beat', 'aria-hidden': 'true' });
  const metro = createMetronome({ bpm, onTick: () => { dot.classList.remove('is-on'); void dot.offsetWidth; dot.classList.add('is-on'); } });
  const toggleBtn = el('button', { type: 'button', class: 'tk-btn tk-btn--primary' });
  const paintBtn = () => { toggleBtn.textContent = ''; toggleBtn.append(icon(metro.running ? 'stop' : 'play'), el('span', { text: metro.running ? 'Ferma' : 'Avvia il metronomo' })); };
  toggleBtn.addEventListener('click', () => { unlock(); if (metro.running) metro.stop(); else metro.start(); paintBtn(); });
  const step = (d) => el('button', { type: 'button', class: 'tk-btn', text: (d > 0 ? '+' : '−') + Math.abs(d), on: { click: () => { bpm = clampBpm(bpm + d); metro.setBpm(bpm); out.textContent = String(bpm); } } });
  paintBtn();
  box.appendChild(el('div', { class: 'tg-metro' },
    el('div', { class: 'tg-metro-read' }, dot, out, el('span', { class: 'tg-row-sub', text: 'BPM' })),
    el('div', { class: 'tg-metro-steps' }, step(-5), step(-1), step(1), step(5)),
    toggleBtn));
  return { el: box, metro };
}

/* ================================================================ FATTO: UNA SOLA DOMANDA */

function askResult(ctx, it, es, doc, head) {
  const view = ctx.view;
  session.pause();
  const index = progressNow();
  const panel = el('section', { class: 'tk-card block tg-result' });
  let valore = null;
  let metriche = {};
  let trainerSessionId = null;
  let mastery = null;

  if (it.kind === 'tab') {
    mastery = doc ? doc.mastery || null : null;
    valore = mastery;
    panel.append(el('h2', { text: 'Quanto la padroneggi?' }),
      el('p', { class: 'tg-sub', text: 'Lo stesso voto della Libreria: 1 = appena iniziata, 5 = la suoni bene.' }),
      chips('Voto', [1, 2, 3, 4, 5].map((v) => [v, '★'.repeat(v)]), mastery, (v) => { mastery = v; valore = v; }));
  } else if (es && es.variante === 'interattivo') {
    const since = Date.parse(it.startedAt || 0) || 0;
    const mine = gtStore.sessions().filter((x) => x.esercizio === es.drill && (Date.parse(x.creata_il) || 0) >= since)
      .sort((a, b) => Date.parse(a.creata_il) - Date.parse(b.creata_il));
    const last = mine[mine.length - 1];
    if (last) { metriche = { ...(last.metriche || {}), giri: mine.length }; trainerSessionId = last.id; }
    const m = last ? last.metriche || {} : {};
    const what = m.bpm ? `${m.bpm} BPM` : m.accuracy != null ? `precisione ${Math.round(m.accuracy * 100)}%` : '';
    panel.append(el('h2', { text: 'Fatto' }),
      el('p', { text: mine.length
        ? `${mine.length === 1 ? 'Un giro registrato' : mine.length + ' giri registrati'} di «${drillTitle(es.drill)}»${what ? ' (ultimo: ' + what + ')' : ''}: il progresso si aggiorna da solo.`
        : 'Non hai completato nessun giro dell\'esercizio (risultato o «Pulita» col metronomo): conta il tempo, ma il progresso non cambia.' }));
  } else if (es) {
    const prev = index.lastValue(it.key);
    if (es.misura === 'bpm') {
      valore = prev || (es.preset && es.preset.bpm) || 70;
      const n = numberInput(valore, { min: 20, max: 400 });
      n.addEventListener('input', () => { valore = Number(n.value) || null; });
      panel.append(el('h2', { text: 'A che BPM sei arrivato pulito?' }), el('p', { class: 'tg-sub', text: `Obiettivo: ${es.obiettivo_bpm || 100} BPM.` }), n);
    } else if (es.misura === 'livelli') {
      const L = es.livelli || 5;
      valore = prev;
      panel.append(el('h2', { text: 'A che livello sei arrivato?' }),
        chips('Livello', Array.from({ length: L }, (_, i) => [i + 1, String(i + 1)]), prev, (v) => { valore = v; }));
    } else {
      valore = prev;
      panel.append(el('h2', { text: 'Com\'è andata?' }), el('p', { class: 'tg-sub', text: '1 = faticoso, 5 = scorrevole.' }),
        chips('Voto', [1, 2, 3, 4, 5].map((v) => [v, '★'.repeat(v)]), prev, (v) => { valore = v; }));
    }
  }
  const nota = textArea('', { rows: 2, maxlength: 2000, placeholder: 'Una nota per la prossima volta (facoltativa)' });
  const saveBtn = el('button', { type: 'button', class: 'tk-btn tk-btn--primary' }, el('span', { text: 'Salva e avanti' }), icon('next'));
  panel.append(nota, el('div', { class: 'tg-actions' },
    el('button', { type: 'button', class: 'tk-btn', text: 'Torna all\'esercizio', on: { click: () => { panel.remove(); head.hidden = false; view.querySelector('.tg-focus-body').hidden = false; session.resume(); } } }),
    saveBtn));
  saveBtn.addEventListener('click', async () => {
    if (it.kind !== 'tab' && es && es.variante === 'libero' && valore == null) { toast('Scegli un valore'); return; }
    saveBtn.disabled = true;
    const ok = await attempt(async () => {
      if (it.kind === 'tab' && doc && mastery && mastery !== doc.mastery) await updateDocument(doc.id, { mastery });
      await session.finishCurrent('done', { valore, metriche, nota: nota.value.trim(), trainerSessionId });
    });
    saveBtn.disabled = false;
    if (ok) ctx.rerender();
  });
  head.hidden = true;
  view.querySelector('.tg-focus-body').hidden = true;
  stopAll();
  view.appendChild(panel);
  window.scrollTo(0, 0);
}

async function endSession(ctx) {
  if (!(await confirmBox({ title: 'Terminare la sessione?', text: 'Gli esercizi non fatti restano da fare la prossima volta.', ok: 'Termina' }))) return;
  const s = await attempt(() => session.end());
  if (s) { toast(`Sessione chiusa: ${Math.round(s.minutes)} minuti`); ctx.go('#/oggi'); }
}

/* ================================================================ RIEPILOGO E «HAI ANCORA TEMPO?» */

function renderSummary(ctx) {
  const view = ctx.view;
  const s = session.get();
  ctx.setTitle('Sessione finita');
  const minutes = Math.round(session.minutesSoFar());
  const done = s.items.filter((x) => x.status === 'done');
  const list = el('ul', { class: 'tg-summary-list' });
  for (const x of s.items) {
    list.appendChild(el('li', { class: 'is-' + x.status },
      icon(x.status === 'done' ? 'check' : 'next', 'ico'),
      el('span', { text: x.title }),
      el('span', { class: 'tg-row-sub', text: x.status === 'done' ? (x.spentSec < 30 ? 'meno di 1 min' : `${Math.round(x.spentSec / 60)} min`) : 'saltato' })));
  }
  view.appendChild(el('section', { class: 'tk-card block tg-end' },
    el('span', { class: 'done-icon' }, icon('trophy')),
    el('h2', { text: `${minutes} ${minutes === 1 ? 'minuto' : 'minuti'} di chitarra` }),
    el('p', { class: 'tg-sub', text: `${done.length} di ${s.items.length} esercizi fatti.` }),
    list));

  const more = el('section', { class: 'tk-card block' }, el('h2', { class: 'tg-q', text: 'Hai ancora tempo?' }));
  more.appendChild(chips('Minuti in più', EXTRA_MINUTES.map((m) => [m, m + ' min']), null, async (m) => {
    const exclude = new Set(s.items.map((x) => x.key));
    const extra = plan(candidatesNow(), m, { exclude });
    if (!extra.length) { toast('Non c\'è altro da proporre oggi: ottimo lavoro!'); return; }
    if (await attempt(() => session.extend(extra, m))) ctx.rerender();
  }));
  const endBtn = el('button', { type: 'button', class: 'tk-btn tk-btn--primary start-btn btn-block', text: 'No, ho finito' });
  endBtn.addEventListener('click', async () => {
    endBtn.disabled = true;
    const r = await attempt(() => session.end());
    endBtn.disabled = false;
    if (r) { toast('Sessione salvata'); ctx.go('#/oggi'); }
  });
  more.appendChild(endBtn);
  view.appendChild(more);
}
