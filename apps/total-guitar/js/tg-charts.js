/**
 * tg-charts.js — grafici della scheda Progressi (SVG/HTML, una sola serie e un solo colore: quello della
 * categoria). Toccando o passando sopra una barra o un giorno, il valore compare nella riga sotto il grafico;
 * ogni grafico ha anche la tabella dei valori. Le linee nel tempo usano lineChart di Guitar Trainer.
 */
import { el } from '../../guitar-trainer/js/ui.js';
import { monthGrid, dayKey } from './stats.js';

const NS = 'http://www.w3.org/2000/svg';
const s = (tag, attrs = {}, text) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (text != null) n.textContent = text;
  return n;
};
export const fmtMin = (m) => {
  const r = Math.round(m);
  return r >= 60 ? `${Math.floor(r / 60)} h ${String(r % 60).padStart(2, '0')}` : `${r} min`;
};

/** Riga che mostra il valore toccato (con un testo di partenza). */
function readout(text) {
  return el('p', { class: 'tg-readout', 'aria-live': 'polite', text });
}

/** Tabella dei valori, chiusa sotto il grafico (per chi non vede il grafico). */
function table(rows, head) {
  const t = el('table', { class: 'tg-table' }, el('thead', {}, el('tr', {}, ...head.map((h) => el('th', { text: h })))));
  const tb = el('tbody');
  for (const r of rows) tb.appendChild(el('tr', {}, ...r.map((c) => el('td', { text: c }))));
  t.appendChild(tb);
  return el('details', { class: 'tg-details' }, el('summary', { text: 'Tabella' }), t);
}

/**
 * Barre verticali: items = [{ label, long, value }]. Etichetta sull'asse ogni `every` barre;
 * il valore più alto e l'ultimo sono scritti sopra la barra.
 */
export function barChart(items, { every = 2, format = fmtMin, label = 'Grafico', hint = '' } = {}) {
  const W = Math.round(Math.min(720, Math.max(300, (window.innerWidth || 640) - 72))), H = 210, L = 40, R = 8, T = 22, B = 26;
  const max = Math.max(10, ...items.map((i) => i.value));
  const top = Math.ceil(max / 10) * 10;
  const step = (W - L - R) / items.length;
  const bw = Math.max(6, step - 2);                          // 2 px di superficie tra le barre
  const y = (v) => T + (1 - v / top) * (H - T - B);
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart-svg', role: 'img', 'aria-label': label });
  for (let k = 0; k <= 2; k++) {
    const v = (top * k) / 2, yy = y(v);
    svg.appendChild(s('line', { x1: L, x2: W - R, y1: yy, y2: yy, class: 'chart-grid' }));
    svg.appendChild(s('text', { x: L - 6, y: yy + 4, 'text-anchor': 'end', class: 'chart-axis' }, String(Math.round(v))));
  }
  const out = readout(hint);
  const maxI = items.reduce((b, it, i) => (it.value > items[b].value ? i : b), 0);
  items.forEach((it, i) => {
    const x = L + i * step + 1;
    const h = Math.max(0, H - B - y(it.value));
    const g = s('g', { class: 'tg-bar', tabindex: 0, role: 'img', 'aria-label': `${it.long}: ${format(it.value)}` });
    g.appendChild(s('rect', { x: L + i * step, y: T, width: step, height: H - T - B, fill: 'transparent' }));   // area da toccare
    if (h > 0) {
      const r = Math.min(4, bw / 2, h);
      // estremo arrotondato in alto, base dritta sull'asse
      g.appendChild(s('path', { class: 'tg-bar-fill', d: `M${x},${H - B} V${H - B - h + r} Q${x},${H - B - h} ${x + r},${H - B - h} H${x + bw - r} Q${x + bw},${H - B - h} ${x + bw},${H - B - h + r} V${H - B} Z` }));
    }
    if (it.value > 0 && (i === maxI || i === items.length - 1)) {
      svg.appendChild(s('text', { x: x + bw / 2, y: H - B - h - 6, 'text-anchor': 'middle', class: 'chart-axis tg-bar-val' }, String(Math.round(it.value))));
    }
    if (i % every === (items.length - 1) % every) svg.appendChild(s('text', { x: x + bw / 2, y: H - 8, 'text-anchor': 'middle', class: 'chart-axis' }, it.label));
    const show = () => { out.textContent = `${it.long}: ${format(it.value)}`; svg.querySelectorAll('.tg-bar').forEach((b) => b.classList.toggle('is-on', b === g)); };
    g.addEventListener('pointerenter', show); g.addEventListener('focus', show); g.addEventListener('click', show);
    svg.appendChild(g);
  });
  return el('figure', { class: 'chart' }, svg, out, table(items.map((i) => [i.long, format(i.value)]), ['', 'Minuti']));
}

/** Livello di colore (0–4) per i minuti di un giorno. */
export const level = (m) => (m <= 0 ? 0 : m < 15 ? 1 : m < 30 ? 2 : m < 60 ? 3 : 4);

/** Calendario di un mese con i minuti per giorno (più scuro = più minuti). */
export function calendar(year, month, byDay, { onNav } = {}) {
  const name = new Date(year, month, 1).toLocaleDateString('it-IT', { month: 'long', year: 'numeric' });
  const out = readout('Tocca un giorno per vedere i minuti.');
  const grid = el('div', { class: 'tg-cal', role: 'grid', 'aria-label': 'Minuti per giorno, ' + name });
  for (const d of ['L', 'M', 'M', 'G', 'V', 'S', 'D']) grid.appendChild(el('span', { class: 'tg-cal-h', text: d, 'aria-hidden': 'true' }));
  const today = dayKey(new Date());
  let total = 0, days = 0;
  for (const week of monthGrid(year, month)) {
    for (const d of week) {
      if (!d) { grid.appendChild(el('span', { class: 'tg-cal-c is-empty' })); continue; }
      const k = dayKey(d);
      const m = byDay.get(k) || 0;
      if (m > 0) { total += m; days++; }
      const long = d.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
      const c = el('button', { type: 'button', class: `tg-cal-c lv${level(m)}` + (k === today ? ' is-today' : ''), 'aria-label': `${long}: ${m ? fmtMin(m) : 'nessuna sessione'}` },
        el('span', { class: 'tg-cal-d', text: String(d.getDate()) }), m ? el('span', { class: 'tg-cal-m', text: String(Math.round(m)) }) : null);
      c.addEventListener('click', () => { out.textContent = `${long}: ${m ? fmtMin(m) : 'nessuna sessione'}`; });
      grid.appendChild(c);
    }
  }
  const nav = el('div', { class: 'tg-cal-nav' },
    el('button', { type: 'button', class: 'tk-btn tk-btn--icon tk-btn--sm', 'aria-label': 'Mese precedente', text: '‹', on: { click: () => onNav(-1) } }),
    el('strong', { class: 'tg-cal-title', text: name }),
    el('button', { type: 'button', class: 'tk-btn tk-btn--icon tk-btn--sm', 'aria-label': 'Mese successivo', text: '›', on: { click: () => onNav(1) } }));
  const legend = el('div', { class: 'tg-cal-legend', 'aria-hidden': 'true' }, el('span', { text: 'meno' }),
    ...[0, 1, 2, 3, 4].map((l) => el('span', { class: 'tg-cal-sw lv' + l })), el('span', { text: 'più' }));
  return el('div', { class: 'tg-cal-box' }, nav, grid, out,
    el('p', { class: 'tg-sub', text: days ? `${fmtMin(total)} in ${days} ${days === 1 ? 'giorno' : 'giorni'}` : 'Nessuna sessione in questo mese.' }), legend);
}

/** Barre orizzontali con nome e valore scritti (una sola serie). items = [{ label, value }]. */
export function hBars(items, { format = fmtMin } = {}) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return el('div', { class: 'tg-hbars' }, ...items.map((i) =>
    el('div', { class: 'tg-hbar', role: 'img', 'aria-label': `${i.label}: ${format(i.value)}` },
      el('span', { class: 'tg-hbar-label', text: i.label }),
      el('span', { class: 'tg-hbar-track' }, el('span', { class: 'tg-hbar-fill', style: `width:${Math.max(1, (i.value / max) * 100)}%` })),
      el('span', { class: 'tg-hbar-val', text: format(i.value) }))));
}
