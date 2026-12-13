/**
 * fretboard.js — manico interattivo in SVG (chitarra destrimano, accordatura standard E A D G B E).
 *
 *   const fb = createFretboard({ frets: [0, 12], marks, labels: 'note', onTap });
 *   box.appendChild(fb.el);   fb.update({ marks });   fb.flash(string, fret, 'ok');   fb.setActive(i);
 *
 * marks: [{ string, fret, note, code, role, label, dim }]
 *   note = nome (es. "Bb"), code = intervallo dalla tonica ("1", "b3"…), role = 'root' | 'tone' | 'target' | 'answer'
 * labels: 'note' | 'degree' | 'none'          focusStrings: [n] corde da evidenziare
 * heat:   Map "corda-tasto" → 'good' | 'mid' | 'weak' | 'none' (mappa dei punti deboli: colora le caselle)
 * cells: Map "corda-tasto" → 'out' | 'zone' (zona di lavoro: 'out' attenua la casella, 'zone' la tinge); senza celle nessun effetto.
 * orientation: 'auto' (verticale sugli schermi stretti), 'horizontal' (scorre di lato), 'vertical'.
 * Orizzontale: capotasto a sinistra, Mi acuto in alto come nelle tablature.
 * Verticale: capotasto in alto, Mi grave a sinistra, così le note restano grandi sul telefono.
 * Non si scrivono i nomi delle corde a inizio riga: la corda in gioco si riconosce dalla linea evidenziata.
 */
import { formatNote, degreeLabel, STRINGS } from './engine/theory.js';
import { playNote, unlock } from './audio.js';
import { getNotation, settings } from './store.js';

const NS = 'http://www.w3.org/2000/svg';
const INLAYS = [3, 5, 7, 9, 15];
const DOUBLE = [12];
const VERTICAL_BELOW = 600;          // larghezza (px) sotto cui il manico diventa verticale (modalità auto)

function svg(tag, attrs = {}, text) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (text != null) n.textContent = text;
  return n;
}

export function createFretboard(opts = {}) {
  const o = {
    frets: [0, 12], marks: [], labels: 'note', onTap: null, sound: true, heat: null, cells: null, focusStrings: null,
    orientation: null, ...opts,
  };
  const wrap = document.createElement('div');
  wrap.className = 'fb';
  const scroller = document.createElement('div');
  scroller.className = 'fb-scroll';
  wrap.appendChild(scroller);
  let vertical = false;
  let flashes = [];
  let markEls = [];
  let active = -1;

  const orientation = () => o.orientation || settings().neck || 'auto';

  function decideOrientation() {
    const or = orientation();
    if (or === 'vertical') return true;
    if (or === 'horizontal') return false;
    const w = wrap.clientWidth || window.innerWidth;
    return w < VERTICAL_BELOW && o.frets[1] - o.frets[0] + 1 > 6;
  }

  function label(m) {
    if (m.label != null) return String(m.label);
    if (o.labels === 'none') return '';
    if (o.labels === 'degree') return m.code ? degreeLabel(m.code) : '';
    return m.note ? formatNote(m.note, getNotation()) : '';
  }

  function render() {
    vertical = decideOrientation();
    wrap.classList.toggle('fb--vertical', vertical);
    const [f0, f1] = o.frets;
    const showOpen = f0 === 0;
    const first = showOpen ? 1 : f0;              // primo tasto «vero» disegnato dopo il capotasto
    const cols = f1 - first + 1;
    const CELL = vertical ? 48 : 62;              // lunghezza di un tasto
    const GAP = vertical ? 56 : 50;               // distanza tra le corde
    const OPEN = showOpen ? (vertical ? 48 : 54) : 0;
    const LAB = 10;                               // piccolo margine prima del capotasto (niente nomi delle corde a inizio riga)
    const NUM = 28;                               // spazio per i numeri dei tasti
    const neckLen = OPEN + cols * CELL;
    const neckW = GAP * 5;
    const pad = 26;
    const W = vertical ? LAB + pad * 2 + neckW + NUM : LAB + neckLen + pad;
    const H = vertical ? LAB + neckLen + pad : pad * 2 + neckW + NUM;

    // coordinate: a = lungo il manico, b = attraverso le corde
    const across0 = vertical ? LAB + pad : pad;
    const pt = (a, b) => (vertical ? { x: across0 + b, y: LAB + a } : { x: LAB + a, y: across0 + b });
    const stringB = s => (vertical ? (6 - s) * GAP : (s - 1) * GAP);
    const fretA = f => (f === 0 ? OPEN / 2 : OPEN + (f - first + 0.5) * CELL);
    const cell = (s, f) => {                     // rettangolo della casella (corda s, tasto f)
      const aStart = f === 0 ? 0 : OPEN + (f - first) * CELL;
      const aLen = f === 0 ? OPEN : CELL;
      const p = pt(aStart, stringB(s) - GAP / 2);
      return { x: p.x, y: p.y, width: vertical ? GAP : aLen, height: vertical ? aLen : GAP };
    };

    const root = svg('svg', {
      viewBox: `0 0 ${W} ${H}`, class: 'fb-svg', role: o.onTap ? 'group' : 'img',
      'aria-label': o.onTap ? 'Manico: tocca una casella' : 'Manico della chitarra',
      width: W, height: H,
    });
    // in orizzontale su schermi stretti il manico non si rimpicciolisce troppo: scorre di lato
    root.style.minWidth = vertical ? '' : Math.round(W * 0.72) + 'px';

    const p0 = pt(OPEN, 0), p1 = pt(neckLen, neckW);
    root.appendChild(svg('rect', {
      x: Math.min(p0.x, p1.x), y: Math.min(p0.y, p1.y), width: Math.abs(p1.x - p0.x) || 1, height: Math.abs(p1.y - p0.y) || 1,
      rx: 6, class: 'fb-wood',
    }));
    // mappa dei punti deboli: caselle colorate
    if (o.heat) {
      for (let st = 1; st <= 6; st++) for (let f = f0; f <= f1; f++) {
        const h = o.heat.get(st + '-' + f);
        if (!h) continue;
        const c = cell(st, f);
        root.appendChild(svg('rect', { ...c, x: c.x + 2, y: c.y + 2, width: c.width - 4, height: c.height - 4, rx: 8, class: 'fb-heat heat-' + h }));
      }
    }
    for (let f = first; f <= f1; f++) {
      const a = fretA(f);
      if (INLAYS.includes(f)) { const c = pt(a, neckW / 2); root.appendChild(svg('circle', { cx: c.x, cy: c.y, r: 5, class: 'fb-inlay' })); }
      if (DOUBLE.includes(f)) for (const b of [GAP * 1.5, GAP * 3.5]) { const c = pt(a, b); root.appendChild(svg('circle', { cx: c.x, cy: c.y, r: 5, class: 'fb-inlay' })); }
    }
    for (let i = 0; i <= cols; i++) {
      const a = OPEN + i * CELL;
      const s = pt(a, 0), e = pt(a, neckW);
      root.appendChild(svg('line', { x1: s.x, y1: s.y, x2: e.x, y2: e.y, class: i === 0 && showOpen ? 'fb-nut' : 'fb-fret' }));
    }
    for (let st = 1; st <= 6; st++) {
      const b = stringB(st);
      const s = pt(showOpen ? 0 : OPEN, b), e = pt(neckLen, b);
      const focus = o.focusStrings && o.focusStrings.includes(st);
      root.appendChild(svg('line', { x1: s.x, y1: s.y, x2: e.x, y2: e.y, class: 'fb-string' + (focus ? ' is-focus' : ''), 'stroke-width': (focus ? 5 : 1) + (st - 1) * 0.45 }));
    }
    for (let f = first; f <= f1; f++) {
      if (!(INLAYS.includes(f) || DOUBLE.includes(f) || f === first)) continue;
      const a = fretA(f);
      const c = vertical ? { x: across0 + neckW + pad + NUM / 2 - 8, y: LAB + a } : { x: LAB + a, y: across0 + neckW + pad + 4 };
      root.appendChild(svg('text', { x: c.x, y: c.y, class: 'fb-fnum' }, String(f)));
    }
    // zona di lavoro: fuori dalla zona le caselle sono attenuate, dentro hanno una velatura (le righe restano visibili)
    if (o.cells) {
      for (let st = 1; st <= 6; st++) for (let f = f0; f <= f1; f++) {
        const k = o.cells.get(st + '-' + f);
        if (!k) continue;
        const c = cell(st, f);
        root.appendChild(svg('rect', { ...c, x: c.x + 1, y: c.y + 1, width: c.width - 2, height: c.height - 2, rx: k === 'zone' ? 10 : 0, class: 'fb-cell cell-' + k }));
      }
    }
    markEls = [];
    for (const m of o.marks || []) {
      if (m.fret < f0 || m.fret > f1) { markEls.push(null); continue; }
      const c = pt(fretA(m.fret), stringB(m.string));
      const role = m.role || (m.code === '1' || m.code === '8' ? 'root' : 'tone');
      const g = svg('g', { class: `fb-mark role-${role}` + (m.dim ? ' is-dim' : '') });
      const R = vertical ? 19 : 21;
      if (role === 'root') g.appendChild(svg('rect', { x: c.x - R, y: c.y - R, width: 2 * R, height: 2 * R, rx: 10 }));
      else g.appendChild(svg('circle', { cx: c.x, cy: c.y, r: R }));
      const t = label(m);
      if (t) g.appendChild(svg('text', { x: c.x, y: c.y + 1, class: t.length > 3 ? 'fb-small' : '' }, t));
      root.appendChild(g);
      markEls.push(g);
    }
    if (active >= 0 && markEls[active]) markEls[active].classList.add('is-active');
    for (const fl of flashes) {
      const c = pt(fretA(fl.fret), stringB(fl.string));
      const g = svg('g', { class: 'fb-flash is-' + fl.kind });
      g.appendChild(svg('circle', { cx: c.x, cy: c.y, r: vertical ? 22 : 24 }));
      if (fl.text) g.appendChild(svg('text', { x: c.x, y: c.y + 1 }, fl.text));
      root.appendChild(g);
    }
    if (o.onTap || o.sound) {
      for (let st = 1; st <= 6; st++) for (let f = f0; f <= f1; f++) {
        root.appendChild(svg('rect', { ...cell(st, f), class: 'fb-hit', 'data-s': st, 'data-f': f }));
      }
      root.addEventListener('pointerdown', onPointer);
    }
    scroller.textContent = '';
    scroller.appendChild(root);
  }

  function onPointer(e) {
    const t = e.target;
    if (!t.classList || !t.classList.contains('fb-hit')) return;
    e.preventDefault();
    unlock();
    const s = Number(t.dataset.s), f = Number(t.dataset.f);
    if (o.sound) playNote(STRINGS[s] + f);
    if (o.onTap) o.onTap(s, f);
  }

  let lastVertical = null;
  const ro = new ResizeObserver(() => {
    const v = decideOrientation();
    if (v !== lastVertical) { lastVertical = v; render(); }
  });
  ro.observe(wrap);
  render();
  lastVertical = vertical;

  return {
    el: wrap,
    update(next) { Object.assign(o, next); if (!next.keepFlashes) flashes = []; if (!('active' in next)) active = -1; render(); },
    flash(string, fret, kind, text) { flashes.push({ string, fret, kind, text }); render(); },
    clearFlashes() { flashes = []; render(); },
    /** Evidenzia una nota (indice in marks) senza ridisegnare: serve a tempo col metronomo. */
    setActive(i) {
      if (markEls[active]) markEls[active].classList.remove('is-active');
      active = i;
      if (markEls[i]) markEls[i].classList.add('is-active');
    },
    destroy() { ro.disconnect(); },
  };
}
