/**
 * Progressi — per ogni esercizio: record, storico (grafico a linea) e i dettagli utili
 * (mappa dei punti deboli del manico, precisione per intervallo / tipo di accordo, confusioni).
 * Solo record personali e storico: nessun contatore di giorni consecutivi.
 */
import { el, icon, pct, secs, chips, ordString } from '../ui.js';
import { EXERCISES, exercise } from '../config.js';
import { sessionsOf, quizRecord, series, breakdown, confusions, bpmRecords } from '../engine/stats.js';
import { heat } from '../engine/weak.js';
import { majorDeck, cardKey, CHORD_LABEL } from '../engine/quiz.js';
import { mastered, LEVELS } from '../engine/leitner.js';
import { TRAIN_INTERVALS, MAJOR_KEYS, STRINGS, midiToName } from '../engine/theory.js';
import { lineChart } from '../chart.js';
import { createFretboard } from '../fretboard.js';
import { recordSummary, configLabel, gradiLabel, cardStates } from './records.js';
import { bestRuns } from '../engine/degrees.js';
import { playCounts, byPlays } from '../engine/melody.js';
import { weakStats } from './neck-common.js';
import { kpi, fmtNote } from './common.js';
import { MODES } from './intervalli.js';
import { LEVEL_LABEL } from './accordi-orecchio.js';
import * as store from '../store.js';

const KEY = 'guitartrainer.progressi';

export function render(ctx) {
  ctx.setTitle('Progressi');
  const view = ctx.view;
  let ex = ctx.params[0] || localStorage.getItem(KEY) || 'trova-nota';
  if (!exercise(ex)) ex = 'trova-nota';
  try { localStorage.setItem(KEY, ex); } catch (e) { /* niente */ }

  const pickerCard = el('section', { class: 'tk-card block' },
    el('h2', { class: 'sr-only', text: 'Esercizio' }),
    chips('Esercizio', EXERCISES.map(e => [e.id, e.title]), ex, v => ctx.go('#/progressi/' + v)));
  view.appendChild(pickerCard);

  const e = exercise(ex);
  const list = sessionsOf(store.sessions(), ex);
  const r = recordSummary(ex);
  view.appendChild(el('section', { class: 'tk-card block' },
    el('div', { class: 'block-head' },
      el('h2', { text: e.title }),
      el('a', { class: 'tk-btn tk-btn--sm tk-btn--tint', href: '#/es/' + ex }, icon('play'), el('span', { text: 'Allenati' }))),
    el('div', { class: 'kpis' },
      kpi('Record', r.main || '–', r.sub),
      kpi('Sessioni', String(list.length), list.length ? 'ultima ' + new Date(list[list.length - 1].creata_il).toLocaleDateString('it-IT', { day: 'numeric', month: 'long' }) : 'ancora nessuna'))));

  const detail = DETAILS[ex];
  if (detail) detail(view, list);
}

const section = (title, ...children) => el('section', { class: 'tk-card block' }, el('h3', { class: 'block-title', text: title }), ...children);
const accSeries = list => series(list, s => Math.round((s.metriche.accuracy || 0) * 100));
const timeSeries = list => series(list, s => (s.metriche.avgMs ? Math.round(s.metriche.avgMs / 100) / 10 : null));
const pctFmt = v => v + '%';
const secFmt = v => v.toLocaleString('it-IT', { maximumFractionDigits: 1 }) + ' s';

function quizCharts(view, list) {
  view.appendChild(section('Precisione nelle sessioni', lineChart(accSeries(list), { min: 0, max: 100, format: pctFmt, label: 'Precisione' })));
  view.appendChild(section('Tempo medio di risposta', lineChart(timeSeries(list), { min: 0, format: secFmt, label: 'Tempo medio' })));
}

/** Tabella con barra: rows = [{ label, n, accuracy, avgMs }]. */
function statTable(rows, { time = false, empty = 'Ancora nessun dato.' } = {}) {
  if (!rows.length) return el('p', { class: 'muted', text: empty });
  const t = el('table', { class: 'stat-table' },
    el('thead', {}, el('tr', {}, el('th', { text: '' }), el('th', { text: 'Precisione' }), time ? el('th', { text: 'Tempo' }) : null, el('th', { text: 'Risposte' }))));
  const tb = el('tbody');
  for (const r of rows) {
    tb.appendChild(el('tr', {},
      el('th', { scope: 'row', text: r.label }),
      el('td', {}, el('span', { class: 'meter' }, el('span', { class: 'meter-bar', style: `width:${Math.round(r.accuracy * 100)}%` })), el('span', { class: 'meter-num', text: pct(r.accuracy) })),
      time ? el('td', { text: secs(r.avgMs) }) : null,
      el('td', { class: 'num', text: String(r.n) })));
  }
  t.appendChild(tb);
  return t;
}

/** Mappa dei punti deboli: solo le risposte dell'esercizio scelto (Trova la nota o Che nota è). */
function weakMap(view, ex) {
  const byPos = weakStats([ex]);
  const heatMap = new Map();
  for (const [k, st] of byPos) heatMap.set(k, heat(st));
  const maxF = store.settings().frets || 12;
  const info = el('p', { class: 'map-info', 'aria-live': 'polite', text: 'Tocca una casella per vederne i numeri.' });
  const fb = createFretboard({ frets: [0, maxF], heat: heatMap, sound: false, onTap: (s, f) => {
    const st = byPos.get(s + '-' + f);
    const name = fmtNote(midiToName(STRINGS[s] + f).replace(/-?\d+$/, ''));
    info.textContent = `${ordString(s)}, ${f === 0 ? 'a vuoto' : f + '° tasto'} (${name}): ` + (st
      ? `${st.n} risposte; delle ultime ${st.recent}, ${Math.round(st.errRate * st.recent)} sbagliate${st.avgMs ? ', tempo medio ' + secs(st.avgMs) : ''}.`
      : 'mai chiesta.');
  } });
  const legend = el('ul', { class: 'legend' },
    [['good', 'Sicura'], ['mid', 'Da rivedere'], ['weak', 'Debole (errori o lentezza)'], ['none', 'Mai chiesta']].map(([k, t]) =>
      el('li', {}, el('span', { class: 'sw heat-sw heat-' + k }), el('span', { text: t }))));
  view.appendChild(section('Mappa dei punti deboli', el('p', { class: 'muted', text: 'Solo le risposte di «' + exercise(ex).title + '»: conta le ultime risposte di ogni posizione. Le posizioni deboli escono più spesso nelle domande.' }), fb.el, legend, info));
}

const DETAILS = {
  'trova-nota': (view, list) => { quizCharts(view, list); weakMap(view, 'trova-nota'); },
  'che-nota': (view, list) => { quizCharts(view, list); weakMap(view, 'che-nota'); },

  'trova-gradi'(view, list) {
    const runs = bestRuns(list);
    const configs = Object.keys(runs).filter(c => runs[c].best).sort((a, b) => runs[a].best.ms - runs[b].best.ms);
    if (!configs.length) { view.appendChild(section('Record', el('p', { class: 'muted', text: 'Ancora nessun giro completato: i tempi si salvano per tonalità, scala e zona.' }))); return; }
    const t = el('table', { class: 'stat-table' }, el('thead', {}, el('tr', {}, el('th', { text: 'Tonalità · scala · zona' }), el('th', { text: 'Miglior tempo' }), el('th', { text: 'Errori' }), el('th', { text: 'Giri' }))));
    const tb = el('tbody');
    for (const c of configs) tb.appendChild(el('tr', {}, el('th', { scope: 'row', text: gradiLabel(c) }), el('td', { class: 'num strong', text: secs(runs[c].best.ms) }), el('td', { class: 'num', text: String(runs[c].best.errors) }), el('td', { class: 'num', text: String(runs[c].n) })));
    t.appendChild(tb);
    view.appendChild(section('Record per tonalità, scala e zona', el('p', { class: 'muted', text: 'Gli errori sono quelli del giro più veloce.' }), t));
    const chartBox = el('div');
    const paint = c => { chartBox.textContent = ''; chartBox.appendChild(lineChart(series(list.filter(s => s.config === c), s => (s.metriche.ms ? Math.round(s.metriche.ms / 100) / 10 : null)), { min: 0, format: secFmt, label: 'Tempo totale' })); };
    view.appendChild(section('Storico dei tempi', chips('Configurazione', configs.map(c => [c, gradiLabel(c)]), configs[0], paint), chartBox));
    paint(configs[0]);
  },

  'suona-brano'(view, list) {
    const c = playCounts(list);
    const tb = el('tbody', {}, byPlays(c).map(s => el('tr', {}, el('th', { scope: 'row', text: s.title }), el('td', { class: 'num strong', text: String(c[s.id].n) }), el('td', { class: 'num', text: c[s.id].n ? pct(c[s.id].best) : '–' }))));
    view.appendChild(section('Quante volte li hai suonati', el('p', { class: 'muted', text: 'Dal meno al più suonato. Contano solo i brani finiti.' }),
      el('table', { class: 'stat-table' }, el('thead', {}, el('tr', {}, el('th', { text: 'Brano' }), el('th', { class: 'num', text: 'Volte' }), el('th', { class: 'num', text: 'Miglior precisione' }))), tb)));
    view.appendChild(section('Precisione nel tempo', lineChart(accSeries(list), { min: 0, max: 100, format: pctFmt, label: 'Precisione' })));
  },

  scale(view, list) {
    const rec = bpmRecords(list);
    const configs = Object.keys(rec).sort((a, b) => rec[b].bpm - rec[a].bpm);
    if (!configs.length) { view.appendChild(section('Record', el('p', { class: 'muted', text: 'Ancora nessun record: nell\'esercizio premi «Pulita» quando hai suonato la scala senza errori.' }))); return; }
    const t = el('table', { class: 'stat-table' }, el('thead', {}, el('tr', {}, el('th', { text: 'Scala · posizione · suddivisione' }), el('th', { text: 'Record' }), el('th', { text: 'Volte' }))));
    const tb = el('tbody');
    for (const c of configs) tb.appendChild(el('tr', {}, el('th', { scope: 'row', text: configLabel(c) }), el('td', { class: 'num strong', text: rec[c].bpm + ' BPM' }), el('td', { class: 'num', text: String(list.filter(s => s.config === c).length) })));
    t.appendChild(tb);
    view.appendChild(section('Record per configurazione', el('p', { class: 'muted', text: 'La tonica non conta: vale lo stesso record per tutte le tonalità.' }), t));
    const chartBox = el('div');
    const paint = c => { chartBox.textContent = ''; chartBox.appendChild(lineChart(series(list.filter(s => s.config === c), s => s.metriche.bpm), { format: v => v + ' BPM', label: 'BPM' })); };
    view.appendChild(section('Storico dei BPM', chips('Configurazione', configs.map(c => [c, configLabel(c)]), configs[0], paint), chartBox));
    paint(configs[0]);
  },

  'scale-maggiori'(view, list) {
    view.appendChild(section('Carte padroneggiate', lineChart(series(list, s => (s.metriche.mastered != null ? Math.round(s.metriche.mastered * 100) : null)), { min: 0, max: 100, format: pctFmt, label: 'Padroneggiate' })));
    const states = cardStates();
    const deck = majorDeck();
    const rows = MAJOR_KEYS.map(k => {
      const ids = deck.filter(id => cardKey(id) === k);
      const seen = ids.filter(id => states[id]);
      return { label: fmtNote(k) + ' maggiore', n: seen.length, accuracy: mastered(ids, states) };
    });
    const levels = [0, 1, 2, 3, 4, 5].map(l => deck.filter(id => (states[id] ? states[id].level : 0) === l).length);
    view.appendChild(section('Livelli delle carte',
      el('div', { class: 'levels' }, levels.map((n, l) => el('div', { class: 'level' }, el('strong', { text: String(n) }), el('span', { text: l === 0 ? 'mai viste' : `livello ${l}` + (l === LEVELS ? ' (padroneggiate)' : '') })))),
      el('p', { class: 'muted', text: 'Per tonalità: percentuale di carte al livello 5 (su 9 carte per tonalità).' }),
      statTable(rows.map(r => ({ ...r, n: r.n })), {})));
  },

  intervalli(view, list) {
    const box = el('div');
    const paint = mode => {
      box.textContent = '';
      const sub = list.filter(s => s.config === mode);
      const rec = quizRecord(sub);
      box.appendChild(el('div', { class: 'kpis' }, kpi('Record ' + MODES[mode].toLowerCase(), rec.bestAcc ? pct(rec.bestAcc.accuracy) : '–', rec.bestAcc ? 'tempo medio ' + secs(rec.bestAcc.avgMs) : 'da 10 domande in su')));
      box.appendChild(lineChart(accSeries(sub), { min: 0, max: 100, format: pctFmt, label: 'Precisione' }));
      const b = breakdown(sub, d => d.iv);
      const rows = TRAIN_INTERVALS.filter(x => b[x.id]).map(x => ({ label: `${x.short} · ${x.name}`, ...b[x.id] }));
      box.appendChild(el('h4', { class: 'sub-title', text: 'Precisione per intervallo' }));
      box.appendChild(statTable(rows, { time: true }));
    };
    const modes = Object.keys(MODES);
    const first = modes.find(m => list.some(s => s.config === m)) || 'name';
    view.appendChild(section('Per modalità', chips('Modalità', Object.entries(MODES), first, paint), box));
    paint(first);
  },

  'accordi-orecchio'(view, list) {
    const box = el('div');
    const paint = lv => {
      box.textContent = '';
      const sub = list.filter(s => s.config === String(lv));
      box.appendChild(lineChart(accSeries(sub), { min: 0, max: 100, format: pctFmt, label: 'Precisione' }));
    };
    const first = [3, 2, 1].find(l => list.some(s => s.config === String(l))) || 1;
    view.appendChild(section('Precisione per livello', chips('Livello', Object.entries(LEVEL_LABEL).map(([k, v]) => [Number(k), v]), first, paint), box));
    paint(first);
    const b = breakdown(list, d => d.type);
    view.appendChild(section('Precisione per tipo', statTable(['maj', 'min', 'dom7', 'maj7', 'min7'].filter(t => b[t]).map(t => ({ label: CHORD_LABEL[t], ...b[t] })))));
    const conf = confusions(list);
    const rows = [];
    for (const [type, row] of Object.entries(conf)) for (const [ans, n] of Object.entries(row)) rows.push({ type, ans, n });
    rows.sort((a, b2) => b2.n - a.n);
    view.appendChild(section('Confusioni', rows.length
      ? el('table', { class: 'stat-table' }, el('thead', {}, el('tr', {}, el('th', { text: 'Era' }), el('th', { text: 'Hai risposto' }), el('th', { text: 'Volte' }))),
        el('tbody', {}, rows.map(r => el('tr', {}, el('th', { scope: 'row', text: CHORD_LABEL[r.type] }), el('td', { text: CHORD_LABEL[r.ans] }), el('td', { class: 'num', text: String(r.n) })))))
      : el('p', { class: 'muted', text: 'Nessuna confusione finora.' })));
  },

  'costruisci-accordo'(view, list) {
    quizCharts(view, list);
    const b = breakdown(list, d => d.type);
    view.appendChild(section('Per tipo di accordo', statTable(['maj', 'min', 'dim', 'dom7', 'maj7', 'min7', 'm7b5'].filter(t => b[t]).map(t => ({ label: CHORD_LABEL[t], ...b[t] })), { time: true })));
  },

  gradi(view, list) {
    quizCharts(view, list);
    const b = breakdown(list, d => d.kind);
    const LABEL = { pair: 'Due gradi (es. IV e V)', chord: 'Accordo su un grado', blues: 'Blues I-IV-V' };
    view.appendChild(section('Per tipo di domanda', statTable(Object.keys(LABEL).filter(k => b[k]).map(k => ({ label: LABEL[k], ...b[k] })), { time: true })));
  },
};
