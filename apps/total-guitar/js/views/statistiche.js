/**
 * statistiche.js — scheda Progressi, «Riepilogo» (#/statistiche): numeri principali, calendario dei minuti,
 * minuti per settimana, tempo per Path, progresso dei Path e dei singoli esercizi, traguardi.
 * «Esercizi del tool» (#/progressi) sono i progressi di Guitar Trainer, con i loro record.
 */
import { lineChart } from '../../../guitar-trainer/js/chart.js';
import { data, paths, membersOf, pathsOf, esercizi, loadLibrary, progressNow, pathProgressOf } from '../data.js';
import { minutesByDay, weeklyMinutes, minutesSince, timePerPath, progressSeries, pathSeries, weekStart } from '../stats.js';
import { barChart, calendar, hBars, fmtMin } from '../tg-charts.js';
import { el, icon, ready, select } from '../tg-ui.js';
import { pctText } from './sessione-ui.js';

let shown = null;      // mese mostrato nel calendario { y, m }
let pickedEs = null;   // esercizio scelto per la curva

export function progressSwitch(current) {
  return el('nav', { class: 'tk-seg tg-switch-nav', 'aria-label': 'Progressi' },
    el('a', { href: '#/statistiche', class: 'tg-seg-link', 'aria-current': current === 'riepilogo' ? 'page' : null, text: 'Riepilogo' }),
    el('a', { href: '#/progressi', class: 'tg-seg-link', 'aria-current': current === 'tool' ? 'page' : null, text: 'Esercizi del tool' }));
}

const section = (title, ...kids) => el('section', { class: 'tk-card block tg-stat-sec' }, el('h2', { class: 'tg-q', text: title }), ...kids);

export async function render(ctx) {
  const view = ctx.view;
  ctx.setTitle('Progressi');
  view.appendChild(progressSwitch('riepilogo'));
  if (!(await ready(ctx))) return;
  await loadLibrary();
  const now = new Date();
  const ses = data.sessioni;
  const days30 = new Date(now); days30.setDate(days30.getDate() - 30);

  /* ---------- numeri principali ---------- */
  const done = esercizi().filter((e) => e.stato === 'completato').length;
  const tiles = [
    ['Questa settimana', fmtMin(minutesSince(ses, weekStart(now)))],
    ['Ultimi 30 giorni', fmtMin(minutesSince(ses, days30))],
    ['Sessioni in 30 giorni', String(ses.filter((s) => !s.deleted_at && new Date(s.iniziata_il) >= days30).length)],
    ['Esercizi completati', String(done)],
  ];
  view.appendChild(el('div', { class: 'tg-tiles' }, ...tiles.map(([l, v]) =>
    el('div', { class: 'tk-card tg-tile' }, el('span', { class: 'tg-tile-v', text: v }), el('span', { class: 'tg-tile-l', text: l })))));

  if (!ses.some((s) => !s.deleted_at)) {
    view.appendChild(el('div', { class: 'tk-card block empty' }, el('strong', { text: 'Ancora nessuna sessione' }),
      el('p', { text: 'Le statistiche si riempiono man mano che fai le sessioni dalla scheda Oggi.' }),
      el('a', { class: 'tk-btn tk-btn--primary', href: '#/oggi', text: 'Vai a Oggi' })));
  }

  /* ---------- calendario ---------- */
  if (!shown) shown = { y: now.getFullYear(), m: now.getMonth() };
  const byDay = minutesByDay(ses);
  const calBox = el('div');
  const paintCal = () => {
    calBox.textContent = '';
    calBox.appendChild(calendar(shown.y, shown.m, byDay, { onNav: (d) => { const x = new Date(shown.y, shown.m + d, 1); shown = { y: x.getFullYear(), m: x.getMonth() }; paintCal(); } }));
  };
  paintCal();
  view.appendChild(section('Calendario', calBox));

  /* ---------- minuti per settimana ---------- */
  const weeks = weeklyMinutes(ses, 12, now);
  const fmtD = (d) => d.toLocaleDateString('it-IT', { day: 'numeric', month: 'numeric' });
  view.appendChild(section('Minuti per settimana',
    barChart(weeks.map((w) => ({ label: fmtD(w.start), long: 'Settimana dal ' + w.start.toLocaleDateString('it-IT', { day: 'numeric', month: 'long' }), value: w.minutes })),
      { label: 'Minuti suonati per settimana, ultime 12 settimane', hint: 'Tocca una barra per vedere i minuti della settimana.' })));

  /* ---------- tempo per Path ---------- */
  const tp = timePerPath(data.esecuzioni, (id) => pathsOf(id).map((p) => p.id), days30);
  const tpItems = [...tp].map(([id, v]) => ({ label: id === 'nessuno' ? 'Senza Path' : (paths().find((p) => p.id === id) || {}).nome || 'Path eliminato', value: v }))
    .filter((i) => i.value > 0).sort((a, b) => b.value - a.value);
  view.appendChild(section('Tempo per Path · ultimi 30 giorni',
    tpItems.length ? hBars(tpItems) : el('p', { class: 'tg-sub', text: 'Nessun esercizio fatto negli ultimi 30 giorni.' }),
    el('p', { class: 'ctl-hint', text: 'Un esercizio che sta in più Path divide il suo tempo tra di loro.' })));

  /* ---------- progresso dei Path ---------- */
  const index = progressNow();
  const ps = paths();
  if (ps.length) {
    const box = el('div', { class: 'tg-multiples' });
    for (const p of ps) {
      const ids = membersOf(p.id).map((e) => e.id);
      const cur = pathProgressOf(p.id, index);
      box.appendChild(el('div', { class: 'tg-multiple' },
        el('div', { class: 'tg-multiple-head' }, el('strong', { text: p.nome }), el('span', { class: 'tg-tile-v tg-tile-v--sm', text: pctText(cur) })),
        lineChart(pathSeries(ids, data.esecuzioni), { min: 0, max: 100, format: (v) => v + '%', label: 'Progresso di ' + p.nome })));
    }
    view.appendChild(section('Progresso dei Path', box,
      el('p', { class: 'ctl-hint', text: 'Ogni punto è un giorno di pratica: la media dell\'ultimo progresso registrato dei suoi esercizi. Il numero in alto è il progresso di adesso.' })));
  }

  /* ---------- un esercizio ---------- */
  const withHist = esercizi().filter((e) => progressSeries(data.esecuzioni, e.id).length);
  if (withHist.length) {
    if (!pickedEs || !withHist.some((e) => e.id === pickedEs)) pickedEs = withHist[0].id;
    const chartBox = el('div');
    const paint = () => {
      chartBox.textContent = '';
      const e = withHist.find((x) => x.id === pickedEs);
      chartBox.appendChild(lineChart(progressSeries(data.esecuzioni, e.id), { min: 0, max: 100, format: (v) => v + '%', label: 'Progresso di ' + e.titolo }));
    };
    const sel = select(withHist.map((e) => [e.id, e.titolo]), pickedEs, { 'aria-label': 'Esercizio' });
    sel.addEventListener('change', () => { pickedEs = sel.value; paint(); });
    paint();
    view.appendChild(section('Un esercizio nel tempo', sel, chartBox));
  }

  /* ---------- traguardi ---------- */
  if (done) {
    view.appendChild(el('a', { class: 'tk-card block tg-row tg-row-link', href: '#/percorsi' },
      el('span', { class: 'tk-icon-disc' }, icon('trophy')),
      el('span', { class: 'tg-row-text' }, el('strong', { text: `${done} ${done === 1 ? 'esercizio completato' : 'esercizi completati'}` }),
        el('span', { class: 'tg-row-sub', text: 'I traguardi sono nella scheda Percorsi.' })),
      icon('next', 'ico chevron')));
  }
}
