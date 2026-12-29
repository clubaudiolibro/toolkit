/**
 * ui.js — piccoli aiuti per costruire l'interfaccia: elementi, icone, avvisi, formati.
 *
 * Nei testi delle domande i nomi di nota stanno tra graffe ({C} {F#} {Bb}) e si scrivono
 * nella notazione scelta (C / Do); **parola** = grassetto.
 */
import { formatNote, parseNote } from './engine/theory.js';
import { getNotation } from './store.js';

export function el(tag, attrs = {}, ...children) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else if (k === 'html') n.innerHTML = v;
    else if (k === 'on') for (const [ev, fn] of Object.entries(v)) n.addEventListener(ev, fn);
    else if (k === 'dataset') Object.assign(n.dataset, v);
    else if (k === 'style') n.setAttribute('style', v);
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return n;
}

/** Sostituisce i segnaposto {C} con il nome nella notazione scelta (testo semplice). */
export function notes(str, notation = getNotation()) {
  return String(str || '').replace(/\{([A-G](?:##|#|bb|b)?)\}/g, (m, n) => parseNote(n) ? formatNote(n, notation) : m);
}

/** Testo inline: segnaposto + **grassetto**. */
export function inline(str) {
  const frag = document.createDocumentFragment();
  const parts = notes(str).split(/(\*\*[^*]+\*\*)/g);
  for (const p of parts) {
    if (!p) continue;
    if (p.startsWith('**') && p.endsWith('**')) frag.appendChild(el('strong', { text: p.slice(2, -2) }));
    else frag.appendChild(document.createTextNode(p));
  }
  return frag;
}

const ICONS = {
  back: '<path d="m15 18-6-6 6-6"/>',
  home: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/>',
  progress: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
  neck: '<rect x="2" y="7" width="20" height="10" rx="2"/><path d="M7 7v10M12 7v10M17 7v10M2 10.3h20M2 13.7h20"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/>',
  metronome: '<path d="M8 3h8l4 18H4Z"/><path d="m12 16 5-9"/><path d="M7 16h10"/>',
  interval: '<path d="M5 18V8M19 18V5"/><circle cx="5" cy="18" r="2"/><circle cx="19" cy="18" r="2"/><path d="M8 11c3-3 6-4 8-4"/>',
  ear: '<path d="M6 9a6 6 0 1 1 12 0c0 3-2 4.5-3 5.5S13.5 17 13.5 19a3 3 0 0 1-6 0"/><path d="M10 9a2 2 0 1 1 4 0c0 1.5-1.5 2-1.5 3.5"/>',
  cards: '<rect x="3" y="6" width="13" height="15" rx="2"/><path d="M8 3h11a2 2 0 0 1 2 2v13"/>',
  chord: '<circle cx="6" cy="17" r="2.5"/><circle cx="12" cy="12" r="2.5"/><circle cx="18" cy="7" r="2.5"/><path d="M8.5 17H20M14.5 12H20M4 7h11.5"/>',
  degrees: '<path d="M5 6v12M9 6v12M13 6l3 12 3-12"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  play: '<path d="M7 4.5v15l12-7.5Z"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  sound: '<path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>',
  repeat: '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>',
  next: '<path d="m9 18 6-6-6-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  close: '<path d="M18 6 6 18M6 6l12 12"/>',
  trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0Z"/><path d="M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4"/>',
  dots: '<rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="7" cy="9" r="1.3" fill="currentColor"/><circle cx="12" cy="15" r="1.3" fill="currentColor"/><circle cx="17" cy="9" r="1.3" fill="currentColor"/>',
  order: '<path d="M8 4v16M4 16l4 4 4-4M16 20V4M12 8l4-4 4 4"/>',
  song: '<circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/><path d="M9 18V6l11-2v12"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
};

export function icon(name, cls = 'ico') {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('fill', 'none');
  s.setAttribute('stroke', 'currentColor');
  s.setAttribute('stroke-width', '2');
  s.setAttribute('stroke-linecap', 'round');
  s.setAttribute('stroke-linejoin', 'round');
  s.setAttribute('aria-hidden', 'true');
  s.setAttribute('class', cls);
  s.innerHTML = ICONS[name] || '';
  return s;
}

let toastTimer = null;
export function toast(msg, ms = 3200) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

/** Controllo segmentato .tk-seg: options = [[valore, etichetta]]. */
export function seg(label, options, value, onChange) {
  const box = el('div', { class: 'tk-seg', role: 'group', 'aria-label': label });
  for (const [v, text] of options) {
    const b = el('button', { type: 'button', 'aria-pressed': String(v === value), text });
    b.addEventListener('click', () => {
      box.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      onChange(v);
    });
    box.appendChild(b);
  }
  return box;
}

/** Nome della corda (1 = Mi cantino … 6 = Mi grave) nella notazione scelta. */
export function stringName(n) {
  const base = { 1: 'E', 2: 'B', 3: 'G', 4: 'D', 5: 'A', 6: 'E' }[n];
  const name = formatNote(base, getNotation());
  if (n === 6) return name + ' grave';
  if (n === 1) return name + ' acuto';
  return name;
}

/** Fila di chip a scelta singola o multipla: options = [[valore, etichetta]]. */
export function chips(label, options, selected, onChange, multi = false) {
  const box = el('div', { class: 'chips', role: 'group', 'aria-label': label });
  let cur = multi ? new Set(selected) : selected;
  for (const [v, text] of options) {
    const b = el('button', { type: 'button', class: 'tk-chip', 'aria-pressed': String(multi ? cur.has(v) : v === cur), text });
    b.addEventListener('click', () => {
      if (multi) {
        if (cur.has(v)) { if (cur.size > 1) cur.delete(v); } else cur.add(v);
        b.setAttribute('aria-pressed', String(cur.has(v)));
        onChange([...cur]);
      } else {
        cur = v;
        box.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
        onChange(v);
      }
    });
    box.appendChild(b);
  }
  return box;
}

/** Numero di domande: due preset (25, 50) e un valore a scelta. s.count resta sempre un numero intero valido. */
export const COUNT_PRESETS = [25, 50];
export const MAX_COUNT = 500;
export function countControl(label, s, save, unit = 'domande') {
  let custom = !COUNT_PRESETS.includes(s.count);
  const input = el('input', {
    type: 'number', inputmode: 'numeric', class: 'tk-input count-input', min: 1, max: MAX_COUNT, step: 1,
    value: s.count, 'aria-label': `Numero di ${unit}`, hidden: !custom,
  });
  input.addEventListener('input', () => {
    const n = Math.floor(Number(input.value));
    if (n >= 1) { s.count = Math.min(n, MAX_COUNT); save(); }
  });
  input.addEventListener('blur', () => { input.value = s.count; });
  const pick = chips(label, [...COUNT_PRESETS.map(n => [n, String(n)]), ['custom', 'Altro']], custom ? 'custom' : s.count, v => {
    if (v === 'custom') { custom = true; input.hidden = false; input.value = s.count; input.focus(); input.select(); }
    else { custom = false; input.hidden = true; s.count = v; save(); }
  });
  return el('div', { class: 'count-ctl' }, pick, input);
}

/** Riga di impostazione: etichetta sopra, controllo sotto. */
export function ctl(label, control, hint) {
  return el('div', { class: 'ctl' }, el('span', { class: 'ctl-label', text: label }), control, hint ? el('p', { class: 'ctl-hint', text: hint }) : null);
}

/* ---------- Formati ---------- */

export const pct = x => (x == null ? '–' : Math.round(x * 100) + '%');
export const secs = ms => (ms ? (ms / 1000).toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' s' : '–');
export const shortDate = iso => new Date(iso).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });
export const ordString = n => n + 'ª corda';
