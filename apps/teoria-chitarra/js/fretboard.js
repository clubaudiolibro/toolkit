/**
 * fretboard.js — manico interattivo in SVG (chitarra destrimano, accordatura standard E A D G B E).
 *
 *   const fb = createFretboard({ frets: [0, 15], marks, labels: 'note', onTap });
 *   box.appendChild(fb.el);   fb.update({ marks });   fb.flash(string, fret, 'ok');
 *
 * marks: [{ string, fret, note, code }]   note = nome (es. "Bb"), code = intervallo dalla tonica ("1", "b3"…)
 * labels: 'note' | 'interval' | 'degree' | 'none'      focusStrings: [n] corde da evidenziare (domande)
 * Orientamento: orizzontale (capotasto a sinistra, corda di Mi acuto in alto come nelle tablature);
 * su schermi stretti diventa verticale (capotasto in alto, Mi grave a sinistra) così le note restano grandi.
 * Toccando una casella si sente la nota; in modalità domanda (onTap) il tocco viene passato alla domanda.
 */
import { fretMidi, formatNote, nameAt, roleOf, degreeLabel, intervalLabel } from './theory.js';
import { FRET_COUNT } from './config.js';
import { playNote, unlock } from './audio.js';
import { getNotation } from './store.js';

const NS = 'http://www.w3.org/2000/svg';
const INLAYS = [3, 5, 7, 9, 15];
const DOUBLE = [12];
const VERTICAL_BELOW = 560;          // larghezza (px) sotto cui il manico diventa verticale

function svg(tag, attrs = {}, text) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (text != null) n.textContent = text;
  return n;
}

export function createFretboard(opts = {}) {
  const o = {
    frets: [0, FRET_COUNT], marks: [], labels: 'note', onTap: null, sound: true, context: null,
    orientation: 'auto', ...opts,
  };
  const wrap = document.createElement('div');
  wrap.className = 'fb';
  const scroller = document.createElement('div');
  scroller.className = 'fb-scroll';
  wrap.appendChild(scroller);
  let vertical = false;
  let flashes = [];

  function decideOrientation() {
    if (o.orientation !== 'auto') return o.orientation === 'vertical';
    const w = wrap.clientWidth || window.innerWidth;
    const cols = o.frets[1] - o.frets[0] + 1;
    return w < VERTICAL_BELOW && cols > 6;
  }

  function label(m) {
    if (o.labels === 'none') return '';
    if (o.labels === 'interval') return m.code ? intervalLabel(m.code) : '';
    if (o.labels === 'degree') return m.code ? degreeLabel(m.code) : '';
    return formatNote(m.note || nameAt(m.string, m.fret, o.context), getNotation());
  }

  function render() {
    vertical = decideOrientation();
    wrap.classList.toggle('fb--vertical', vertical);
    const [f0, f1] = o.frets;
    const showOpen = f0 === 0;
    const first = showOpen ? 1 : f0;              // primo tasto "vero" disegnato dopo il capotasto
    const cols = f1 - first + 1;                  // caselle-tasto
    const CELL = vertical ? 50 : 62;              // lunghezza di un tasto
    const GAP = vertical ? 58 : 52;               // distanza tra le corde
    const OPEN = showOpen ? (vertical ? 50 : 56) : 0;
    const LAB = vertical ? 30 : 36;               // spazio per i nomi delle corde
    const NUM = 28;                               // spazio per i numeri dei tasti
    const neckLen = OPEN + cols * CELL;
    const neckW = GAP * 5;
    const pad = 26;
    const W = vertical ? LAB + pad * 2 + neckW + NUM : LAB + neckLen + pad;
    const H = vertical ? LAB + neckLen + pad : pad * 2 + neckW + NUM;

    // coordinate: a = lungo il manico, b = attraverso le corde (corda 1 … 6)
    const along0 = vertical ? LAB : LAB;
    const across0 = vertical ? LAB + pad : pad;
    const pt = (a, b) => (vertical ? { x: across0 + b, y: along0 + a } : { x: along0 + a, y: across0 + b });
    // posizione della corda: orizzontale Mi acuto in alto (corda 1 → b = 0); verticale Mi grave a sinistra (corda 6 → b = 0)
    const stringB = s => (vertical ? (6 - s) * GAP : (s - 1) * GAP);
    const fretA = f => (f === 0 ? OPEN / 2 : OPEN + (f - first + 0.5) * CELL);

    const root = svg('svg', {
      viewBox: `0 0 ${W} ${H}`, class: 'fb-svg', role: o.onTap ? 'group' : 'img',
      'aria-label': o.onTap ? 'Manico: tocca una nota' : 'Manico della chitarra',
      width: W, height: H,
    });

    // legno
    const p0 = pt(OPEN, 0), p1 = pt(neckLen, neckW);
    root.appendChild(svg('rect', {
      x: Math.min(p0.x, p1.x), y: Math.min(p0.y, p1.y) - (vertical ? 0 : 0),
      width: Math.abs(p1.x - p0.x) || 1, height: Math.abs(p1.y - p0.y) || 1, rx: 6, class: 'fb-wood',
    }));
    // segnatasti
    for (let f = first; f <= f1; f++) {
      const a = fretA(f);
      if (INLAYS.includes(f)) { const c = pt(a, neckW / 2); root.appendChild(svg('circle', { cx: c.x, cy: c.y, r: 5, class: 'fb-inlay' })); }
      if (DOUBLE.includes(f)) {
        for (const b of [GAP * 1.5, GAP * 3.5]) { const c = pt(a, b); root.appendChild(svg('circle', { cx: c.x, cy: c.y, r: 5, class: 'fb-inlay' })); }
      }
    }
    // barrette
    for (let i = 0; i <= cols; i++) {
      const a = OPEN + i * CELL;
      const s = pt(a, 0), e = pt(a, neckW);
      const isNut = i === 0 && showOpen;
      root.appendChild(svg('line', { x1: s.x, y1: s.y, x2: e.x, y2: e.y, class: isNut ? 'fb-nut' : 'fb-fret' }));
    }
    // corde
    for (let st = 1; st <= 6; st++) {
      const b = stringB(st);
      const s = pt(showOpen ? 0 : OPEN, b), e = pt(neckLen, b);
      const focus = o.focusStrings && o.focusStrings.includes(st);
      root.appendChild(svg('line', { x1: s.x, y1: s.y, x2: e.x, y2: e.y, class: 'fb-string' + (focus ? ' is-focus' : ''), 'stroke-width': (focus ? 2.5 : 1) + (st - 1) * 0.45 }));
      const lp = vertical ? { x: across0 + b, y: LAB / 2 + 2 } : { x: LAB / 2, y: across0 + b };
      root.appendChild(svg('text', { x: lp.x, y: lp.y, class: 'fb-sname' + (focus ? ' is-focus' : '') }, formatNote({ 1: 'E', 2: 'B', 3: 'G', 4: 'D', 5: 'A', 6: 'E' }[st], getNotation())));
    }
    // numeri dei tasti
    for (let f = first; f <= f1; f++) {
      if (!(INLAYS.includes(f) || DOUBLE.includes(f) || f === first)) continue;
      const a = fretA(f);
      const c = vertical ? { x: across0 + neckW + pad + NUM / 2 - 8, y: along0 + a } : { x: along0 + a, y: across0 + neckW + pad + 4 };
      root.appendChild(svg('text', { x: c.x, y: c.y, class: 'fb-fnum' }, String(f)));
    }
    // note evidenziate
    const marks = o.marks || [];
    for (const m of marks) {
      if (m.fret < f0 || m.fret > f1) continue;
      const c = pt(fretA(m.fret), stringB(m.string));
      const role = m.role || roleOf(m.code);
      const g = svg('g', { class: `fb-mark role-${role}` + (m.dim ? ' is-dim' : '') });
      const R = vertical ? 19 : 21;
      if (role === 'root') g.appendChild(svg('rect', { x: c.x - R, y: c.y - R, width: 2 * R, height: 2 * R, rx: 10 }));
      else g.appendChild(svg('circle', { cx: c.x, cy: c.y, r: R }));
      const t = m.label != null
        ? String(m.label).replace(/\{([A-G](?:##|#|bb|b)?)\}/g, (x, n) => formatNote(n, getNotation()))
        : label(m);
      if (t) g.appendChild(svg('text', { x: c.x, y: c.y + 1, class: t.length > 3 ? 'fb-small' : '' }, t));
      root.appendChild(g);
    }
    // esiti delle domande (giusto / sbagliato)
    for (const fl of flashes) {
      const c = pt(fretA(fl.fret), stringB(fl.string));
      const g = svg('g', { class: 'fb-flash is-' + fl.kind });
      g.appendChild(svg('circle', { cx: c.x, cy: c.y, r: vertical ? 22 : 24 }));
      if (fl.text) g.appendChild(svg('text', { x: c.x, y: c.y + 1 }, fl.text));
      root.appendChild(g);
    }
    // caselle da toccare (sopra a tutto)
    for (let st = 1; st <= 6; st++) {
      for (let f = f0; f <= f1; f++) {
        const aStart = f === 0 ? 0 : OPEN + (f - first) * CELL;
        const aLen = f === 0 ? OPEN : CELL;
        const b = stringB(st) - GAP / 2;
        const s = pt(aStart, b);
        const r = svg('rect', {
          x: s.x, y: s.y, width: vertical ? GAP : aLen, height: vertical ? aLen : GAP, class: 'fb-hit',
          'data-s': st, 'data-f': f,
        });
        root.appendChild(r);
      }
    }
    root.addEventListener('pointerdown', onPointer);
    scroller.textContent = '';
    scroller.appendChild(root);
  }

  function onPointer(e) {
    const t = e.target;
    if (!t.classList || !t.classList.contains('fb-hit')) return;
    e.preventDefault();
    unlock();
    const s = Number(t.dataset.s), f = Number(t.dataset.f);
    if (o.sound) playNote(fretMidi(s, f));
    if (o.onTap) o.onTap(s, f);
  }

  let lastVertical = null;
  const ro = new ResizeObserver(() => {
    const v = decideOrientation();
    if (v !== lastVertical) { lastVertical = v; render(); }
  });
  ro.observe(wrap);
  render();

  return {
    el: wrap,
    update(next) { Object.assign(o, next); if (!next.keepFlashes) flashes = []; render(); },
    flash(string, fret, kind, text) { flashes.push({ string, fret, kind, text }); render(); },
    clearFlashes() { flashes = []; render(); },
    destroy() { ro.disconnect(); },
  };
}
