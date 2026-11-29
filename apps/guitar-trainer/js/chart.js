/**
 * chart.js — grafico a linea semplice dello storico (SVG, una sola serie).
 *
 *   box.appendChild(lineChart(points, { format: v => v + '%', min: 0, max: 100, label: 'Precisione' }));
 * points: [{ t: data ISO, v: numero }] in ordine cronologico.
 * Linea da 2 px nel colore della categoria, punti da 8 px, griglia leggera; toccando un punto
 * compare data e valore. Il testo resta nei colori del testo; sotto c'è anche la tabella (per chi non vede il grafico).
 */
import { el, shortDate } from './ui.js';

const NS = 'http://www.w3.org/2000/svg';
const s = (tag, attrs = {}, text) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (text != null) n.textContent = text;
  return n;
};

export function lineChart(points, opts = {}) {
  const fmt = opts.format || (v => String(v));
  const box = el('figure', { class: 'chart' });
  if (!points.length) { box.appendChild(el('p', { class: 'muted chart-empty', text: 'Ancora nessuna sessione.' })); return box; }
  const pts = points.slice(-40);                       // le ultime 40 sessioni
  // larghezza «vera» dello schermo: così sul telefono le scritte restano leggibili (non rimpicciolite)
  const W = Math.round(Math.min(640, Math.max(300, (window.innerWidth || 640) - 72))), H = 220, L = 46, R = 16, T = 14, B = 30;
  const vals = pts.map(p => p.v);
  let min = opts.min != null ? opts.min : Math.min(...vals);
  let max = opts.max != null ? opts.max : Math.max(...vals);
  if (opts.min == null) min = Math.floor(min - (max - min) * 0.15 || min - 5);
  if (opts.max == null) max = Math.ceil(max + (max - min) * 0.15 || max + 5);
  if (max === min) max = min + 1;
  const x = i => L + (pts.length === 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (pts.length - 1));
  const y = v => T + (1 - (v - min) / (max - min)) * (H - T - B);

  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart-svg', role: 'img', 'aria-label': (opts.label || 'Storico') + ': ' + pts.length + ' sessioni, ultima ' + fmt(vals[vals.length - 1]) });
  // griglia orizzontale: 3 linee con i valori
  for (let k = 0; k <= 2; k++) {
    const v = min + ((max - min) * k) / 2;
    const yy = y(v);
    svg.appendChild(s('line', { x1: L, x2: W - R, y1: yy, y2: yy, class: 'chart-grid' }));
    svg.appendChild(s('text', { x: L - 8, y: yy, class: 'chart-axis', 'text-anchor': 'end', 'dominant-baseline': 'central' }, fmt(max - min <= 6 ? Math.round(v * 10) / 10 : Math.round(v))));
  }
  // date: prima e ultima
  svg.appendChild(s('text', { x: x(0), y: H - 8, class: 'chart-axis', 'text-anchor': pts.length === 1 ? 'middle' : 'start' }, shortDate(pts[0].t)));
  if (pts.length > 1) svg.appendChild(s('text', { x: x(pts.length - 1), y: H - 8, class: 'chart-axis', 'text-anchor': 'end' }, shortDate(pts[pts.length - 1].t)));
  if (pts.length > 1) svg.appendChild(s('polyline', { points: pts.map((p, i) => `${x(i)},${y(p.v)}`).join(' '), class: 'chart-line' }));
  const tip = s('g', { class: 'chart-tip', visibility: 'hidden' });
  const tipBg = s('rect', { rx: 8, height: 26, class: 'chart-tip-bg' });
  const tipText = s('text', { class: 'chart-tip-text', 'dominant-baseline': 'central' });
  tip.append(tipBg, tipText);
  pts.forEach((p, i) => {
    const dot = s('circle', { cx: x(i), cy: y(p.v), r: 4.5, class: 'chart-dot' + (i === pts.length - 1 ? ' is-last' : '') });
    svg.appendChild(dot);
    const hit = s('circle', { cx: x(i), cy: y(p.v), r: 16, class: 'chart-hit', tabindex: 0 });
    const show = () => {
      const text = shortDate(p.t) + ' · ' + fmt(p.v);
      tipText.textContent = text;
      const w = 16 + text.length * 7.6;
      let tx = Math.min(W - R - w, Math.max(L, x(i) - w / 2));
      const ty = y(p.v) - 38 < 0 ? y(p.v) + 12 : y(p.v) - 38;
      tipBg.setAttribute('x', tx); tipBg.setAttribute('y', ty); tipBg.setAttribute('width', w);
      tipText.setAttribute('x', tx + 8); tipText.setAttribute('y', ty + 13);
      tip.setAttribute('visibility', 'visible');
    };
    hit.addEventListener('pointerenter', show);
    hit.addEventListener('pointerdown', show);
    hit.addEventListener('focus', show);
    hit.addEventListener('blur', () => tip.setAttribute('visibility', 'hidden'));
    svg.appendChild(hit);
  });
  svg.addEventListener('pointerleave', () => tip.setAttribute('visibility', 'hidden'));
  svg.appendChild(tip);
  box.appendChild(svg);
  // tabella (ultime 10), chiusa di default
  const det = el('details', { class: 'chart-table' }, el('summary', { text: 'Vedi i valori' }));
  const tb = el('table', {}, el('thead', {}, el('tr', {}, el('th', { text: 'Data' }), el('th', { text: opts.label || 'Valore' }))));
  const body = el('tbody');
  for (const p of pts.slice(-10).reverse()) body.appendChild(el('tr', {}, el('td', { text: new Date(p.t).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) }), el('td', { text: fmt(p.v) })));
  tb.appendChild(body);
  det.appendChild(tb);
  box.appendChild(det);
  return box;
}
