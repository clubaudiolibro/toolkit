/**
 * ui.js — piccoli aiuti per costruire l'interfaccia, icone e testo delle lezioni.
 *
 * Testo delle lezioni (vedi docs/music-theory-formato-lezioni.md):
 *   {C} {F#} {Bb}   nome di nota: si scrive nella notazione scelta (C / Do)
 *   **parola**      grassetto
 *   riga vuota      nuovo paragrafo;  righe che iniziano con "- " = elenco
 */
import { formatNote, parseNote } from './theory.js';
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

/** Testo a blocchi: paragrafi ed elenchi. */
export function rich(str) {
  const box = document.createDocumentFragment();
  for (const block of String(str || '').split(/\n\s*\n/)) {
    const lines = block.split('\n').map(l => l.trim()).filter(Boolean);
    if (!lines.length) continue;
    if (lines.every(l => l.startsWith('- '))) {
      box.appendChild(el('ul', {}, lines.map(l => el('li', {}, inline(l.slice(2))))));
    } else {
      box.appendChild(el('p', {}, inline(lines.join(' '))));
    }
  }
  return box;
}

const ICONS = {
  back: '<path d="m15 18-6-6 6-6"/>',
  today: '<path d="M8 2v4M16 2v4"/><rect x="3" y="4" width="18" height="18" rx="3"/><path d="M3 10h18"/><path d="m9 15 2 2 4-4"/>',
  paths: '<path d="M4 6h16M4 12h16M4 18h10"/>',
  neck: '<rect x="2" y="7" width="20" height="10" rx="2"/><path d="M7 7v10M12 7v10M17 7v10M2 10.3h20M2 13.7h20"/>',
  progress: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  play: '<path d="M7 4.5v15l12-7.5Z"/>',
  sound: '<path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>',
  next: '<path d="m9 18 6-6-6-6"/>',
  repeat: '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  cloud: '<path d="M17.5 19a4.5 4.5 0 1 0-1.4-8.8A6 6 0 0 0 4.5 12.5 3.5 3.5 0 0 0 6 19Z"/>',
  close: '<path d="M18 6 6 18M6 6l12 12"/>',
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
export function toast(msg) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 3200);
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
