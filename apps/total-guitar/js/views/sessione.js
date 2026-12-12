/**
 * sessione.js — la sessione in corso (#/sessione): un esercizio alla volta, con il timer già avviato.
 *
 * Per ogni esercizio si vede tutto quello che ha: note, esercizio del tool (gira dentro questa pagina con le
 * impostazioni salvate; se sono più d'uno si sceglie quale), tablature (visualizzatore di TabShelf a schermo
 * intero), link esterni (si aprono in una nuova scheda), metronomo e task da spuntare.
 * «Fatto» chiede solo quello che serve (voto delle tablature, progresso se l'esercizio non ha una misura
 * automatica). Alla fine: riepilogo e «Hai ancora tempo?».
 */
import * as gtStore from '../../../guitar-trainer/js/store.js';
import { chips, seg } from '../../../guitar-trainer/js/ui.js';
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
import { loadLibrary, esercizio, path, documentById, tasksOf, toggleTask, save, progressNow, candidatesNow } from '../data.js';
import { hasAutoProgress, linksOf } from '../progress.js';
import { plan } from '../engine.js';
import { drillTitle, describePreset } from '../presets.js';
import * as session from '../session.js';
import { el, icon, toast, ready, attempt, textArea, confirmBox } from '../tg-ui.js';
import { kindIcon, clock, hostOf, svgIcon } from './sessione-ui.js';

const DRILL_VIEWS = {
  'trova-nota': trovaNota, 'che-nota': cheNota, 'trova-gradi': trovaGradi, scale, 'scale-maggiori': scaleMaggiori,
  intervalli, 'accordi-orecchio': accordiOrecchio, 'costruisci-accordo': costruisci, gradi,
};
const EXTRA_MINUTES = [5, 10, 15, 20, 30];

export async function render(ctx) {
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
  const es = esercizio(it.id);
  const p = path(it.pathId);
  ctx.setTitle(`Esercizio ${s.current + 1} di ${s.items.length}`);

  /* ---------- testata con timer e comandi ---------- */
  const time = el('strong', { class: 'tg-clock', 'aria-live': 'off' });
  const timeLabel = el('span', { class: 'tg-clock-label' });
  const pauseBtn = el('button', { type: 'button', class: 'tk-btn' });
  const doneBtn = el('button', { type: 'button', class: 'tk-btn tk-btn--primary' }, icon('check'), el('span', { text: 'Fatto' }));
  const skipBtn = el('button', { type: 'button', class: 'tk-btn', text: 'Salta' });
  const head = el('section', { class: 'tk-card block tg-focus' },
    el('div', { class: 'tg-focus-top' },
      el('span', { class: 'tk-icon-disc' }, kindIcon(es || it)),
      el('span', { class: 'tg-row-text' },
        el('strong', { class: 'tg-focus-title', text: es ? es.titolo : it.title }),
        el('span', { class: 'tg-row-sub', text: [p ? p.nome : null, it.minutes + ' min'].filter(Boolean).join(' · ') }))),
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
  let metro = null;
  if (!es) body.appendChild(el('div', { class: 'tk-card block' }, el('p', { text: 'Questo esercizio non esiste più (eliminato). Tocca «Salta».' })));
  else {
    if (es.note) body.appendChild(el('section', { class: 'tk-card block' }, el('p', { class: 'tg-instr', text: es.note })));
    const urls = linksOf(es, 'url');
    if (urls.length) {
      body.appendChild(el('section', { class: 'tk-card block tg-urls' }, ...urls.map((l) =>
        el('a', { class: 'tk-btn tk-btn--tint', href: l.url, target: '_blank', rel: 'noopener noreferrer' }, svgIcon('link'), el('span', { text: l.etichetta || hostOf(l.url) })))));
    }
    const tl = tasksOf(es.id);
    if (tl.length) body.appendChild(taskBox(es, tl));
    for (const l of linksOf(es, 'tab')) body.appendChild(tabContent(documentById(l.id)));
    if (es.metronomo_bpm) { const f = metronomeBox(es.metronomo_bpm); metro = f.metro; body.appendChild(f.el); }
    const drills = linksOf(es, 'drill');
    if (drills.length) body.appendChild(drillArea(ctx, drills, onLeave));
    if (!body.children.length) body.appendChild(el('section', { class: 'tk-card block' }, el('p', { class: 'tg-sub', text: 'Questo esercizio non ha note, task o collegamenti: suona e tocca «Fatto» quando hai finito. Puoi aggiungerli dalla scheda dell\'esercizio.' })));
  }
  onLeave(() => { if (metro) metro.stop(); });

  /* ---------- Fatto / Salta / Termina ---------- */
  skipBtn.addEventListener('click', async () => {
    if (metro) metro.stop();
    if (await attempt(() => session.finishCurrent('skipped'), 'Saltato')) ctx.rerender();
  });
  doneBtn.addEventListener('click', () => {
    if (metro) metro.stop();
    askResult(ctx, it, es, head, body);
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

/** Task da spuntare (si salvano subito). */
function taskBox(es, list) {
  const box = el('section', { class: 'tk-card block' }, el('h2', { class: 'tg-q', text: 'Task' }));
  const l = el('div', { class: 'tg-checks' });
  for (const t of list) {
    const cb = el('input', { type: 'checkbox', checked: t.fatto ? true : null });
    cb.addEventListener('change', async () => {
      cb.disabled = true;
      if (!(await attempt(() => toggleTask(t, cb.checked)))) cb.checked = !cb.checked;
      cb.disabled = false;
    });
    l.appendChild(el('label', { class: 'tg-check' }, cb, el('span', {}, el('strong', { text: t.titolo }))));
  }
  box.appendChild(l);
  return box;
}

/** Esercizi del tool collegati: se sono più d'uno si sceglie quale aprire. */
function drillArea(ctx, drills, onLeave) {
  const wrap = el('div', { class: 'tg-focus-body' });
  const slot = el('div');
  let stopCurrent = null;
  const show = (i) => {
    if (stopCurrent) { try { stopCurrent(); } catch (e) { /* niente */ } stopCurrent = null; }
    slot.textContent = '';
    const r = drillContent(ctx, drills[i]);
    stopCurrent = r.stop;
    slot.appendChild(r.el);
  };
  if (drills.length > 1) {
    wrap.appendChild(seg('Esercizio del tool', drills.map((d, i) => [i, drillTitle(d.drill) + (describePreset(d.drill, d.preset) ? ' · ' + describePreset(d.drill, d.preset) : '')]), 0, show));
  }
  wrap.appendChild(slot);
  onLeave(() => { if (stopCurrent) stopCurrent(); });
  show(0);
  return wrap;
}

/** Un drill di Guitar Trainer dentro la sessione, con le impostazioni salvate. */
function drillContent(ctx, link) {
  const mod = DRILL_VIEWS[link.drill];
  const box = el('div', { class: `view view--es view--${link.drill} tg-embed` });
  if (!mod) { box.appendChild(el('p', { text: 'Esercizio non disponibile.' })); return { el: box, stop() {} }; }
  let drillCleanup = null;
  const sub = {
    params: [], view: box,
    setTitle() {}, setBack() {},
    onLeave(fn) { drillCleanup = fn; },
    keepAwake() { ctx.keepAwake(); },
    go() { paint(); },              // «Esercizi», «Ancora una sessione»…: si resta qui e si riparte
    rerender() { paint(); },
  };
  const stop = () => { if (drillCleanup) { try { drillCleanup(); } catch (e) { /* niente */ } drillCleanup = null; } stopAll(); };
  function paint() {
    stop();
    box.textContent = '';
    gtStore.setLast(link.drill, { ...(gtStore.getStato('ultimo:' + link.drill) || {}), ...(link.preset || {}) });
    Promise.resolve(mod.render(sub)).catch((e) => { console.error(e); box.textContent = 'Errore nell\'esercizio: ' + e.message; });
  }
  paint();
  return { el: box, stop };
}

/** Tablatura: anteprima e visualizzatore di TabShelf a schermo intero. */
function tabContent(doc) {
  if (!doc) return el('div', { class: 'tk-card block' }, el('p', { class: 'tg-sub', text: 'Una tablatura collegata non è più nella Libreria.' }));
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

/** Metronomo semplice. */
function metronomeBox(startBpm) {
  let bpm = clampBpm(startBpm || 70);
  const out = el('strong', { class: 'tg-bpm', text: String(bpm) });
  const dot = el('span', { class: 'tg-beat', 'aria-hidden': 'true' });
  const metro = createMetronome({ bpm, onTick: () => { dot.classList.remove('is-on'); void dot.offsetWidth; dot.classList.add('is-on'); } });
  const toggleBtn = el('button', { type: 'button', class: 'tk-btn tk-btn--primary' });
  const paintBtn = () => { toggleBtn.textContent = ''; toggleBtn.append(icon(metro.running ? 'stop' : 'play'), el('span', { text: metro.running ? 'Ferma' : 'Avvia il metronomo' })); };
  toggleBtn.addEventListener('click', () => { unlock(); if (metro.running) metro.stop(); else metro.start(); paintBtn(); });
  const step = (d) => el('button', { type: 'button', class: 'tk-btn', text: (d > 0 ? '+' : '−') + Math.abs(d), on: { click: () => { bpm = clampBpm(bpm + d); metro.setBpm(bpm); out.textContent = String(bpm); } } });
  paintBtn();
  const box = el('section', { class: 'tk-card block tg-free' }, el('div', { class: 'tg-metro' },
    el('div', { class: 'tg-metro-read' }, dot, out, el('span', { class: 'tg-row-sub', text: 'BPM' })),
    el('div', { class: 'tg-metro-steps' }, step(-5), step(-1), step(1), step(5)),
    toggleBtn));
  return { el: box, metro };
}

/* ================================================================ FATTO: SOLO LE DOMANDE CHE SERVONO */

function askResult(ctx, it, es, head, body) {
  const view = ctx.view;
  session.pause();
  stopAll();
  const panel = el('section', { class: 'tk-card block tg-result' }, el('h2', { text: 'Fatto' }));
  let metriche = {};
  let trainerSessionId = null;
  const mastery = new Map();
  let manual = null;

  if (es) {
    const drills = linksOf(es, 'drill');
    if (drills.length) {
      const since = Date.parse(it.startedAt || 0) || 0;
      const ids = new Set(drills.map((d) => d.drill));
      const mine = gtStore.sessions().filter((x) => ids.has(x.esercizio) && (Date.parse(x.creata_il) || 0) >= since)
        .sort((a, b) => Date.parse(a.creata_il) - Date.parse(b.creata_il));
      const last = mine[mine.length - 1];
      if (last) { metriche = { ...(last.metriche || {}), giri: mine.length }; trainerSessionId = last.id; }
      const m = last ? last.metriche || {} : {};
      const what = m.bpm ? `${m.bpm} BPM` : m.accuracy != null ? `precisione ${Math.round(m.accuracy * 100)}%` : '';
      panel.appendChild(el('p', { text: mine.length
        ? `${mine.length === 1 ? 'Un giro registrato' : mine.length + ' giri registrati'} negli esercizi del tool${what ? ' (ultimo: ' + what + ')' : ''}: il progresso si aggiorna da solo.`
        : 'Nessun giro completato negli esercizi del tool (risultato o «Pulita» col metronomo): conta il tempo, ma quella parte del progresso non cambia.' }));
    }
    const tl = tasksOf(es.id);
    if (tl.length) panel.appendChild(el('p', { class: 'tg-sub', text: `Task fatti: ${tl.filter((t) => t.fatto).length} di ${tl.length}. Puoi spuntarli anche dopo, dalla scheda dell'esercizio.` }));
    for (const l of linksOf(es, 'tab')) {
      const d = documentById(l.id);
      if (!d) continue;
      mastery.set(d.id, d.mastery || null);
      panel.append(el('h3', { class: 'tg-q', text: `Quanto padroneggi «${docTitle(d)}»?` }),
        chips('Voto', [1, 2, 3, 4, 5].map((v) => [v, '★'.repeat(v)]), d.mastery || null, (v) => { mastery.set(d.id, v); }));
    }
    if (!hasAutoProgress(es, tl)) {
      manual = es.progresso_manuale ?? 0;
      const out = el('strong', { class: 'tg-range-val', text: manual + '%' });
      const r = el('input', { type: 'range', class: 'tg-range', min: 0, max: 100, step: 5, value: manual, 'aria-label': 'Progresso' });
      r.addEventListener('input', () => { manual = Number(r.value); out.textContent = r.value + '%'; });
      panel.append(el('h3', { class: 'tg-q', text: 'A che punto sei con questo esercizio?' }), el('div', { class: 'tg-range-row' }, r, out));
    }
  }
  const nota = textArea('', { rows: 2, maxlength: 2000, placeholder: 'Una nota per la prossima volta (facoltativa)' });
  const saveBtn = el('button', { type: 'button', class: 'tk-btn tk-btn--primary' }, el('span', { text: 'Salva e avanti' }), icon('next'));
  panel.append(nota, el('div', { class: 'tg-actions' },
    el('button', { type: 'button', class: 'tk-btn', text: 'Torna all\'esercizio', on: { click: () => { panel.remove(); head.hidden = false; body.hidden = false; session.resume(); } } }),
    saveBtn));
  saveBtn.addEventListener('click', async () => {
    saveBtn.disabled = true;
    const ok = await attempt(async () => {
      for (const [id, v] of mastery) {
        const d = documentById(id);
        if (d && v && v !== d.mastery) await updateDocument(id, { mastery: v });
      }
      if (es && manual != null && manual !== es.progresso_manuale) await save('esercizi', { ...es, progresso_manuale: manual });
      const progresso = es ? Math.round(progressNow().of(es.id).progress * 100) : null;
      await session.finishCurrent('done', { progresso, metriche, nota: nota.value.trim(), trainerSessionId });
    });
    saveBtn.disabled = false;
    if (ok) ctx.rerender();
  });
  head.hidden = true;
  body.hidden = true;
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
    const extra = plan(candidatesNow(), m, { exclude: new Set(s.items.map((x) => x.key)) });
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
