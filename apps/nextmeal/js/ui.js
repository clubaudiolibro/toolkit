/**
 * ui.js — piccoli strumenti di interfaccia: creazione elementi, icone, avvisi, fogli dal basso, date.
 */

/**
 * Crea un elemento. attrs: class, text, html, on (oggetto eventi), dataset, style, e attributi normali.
 * I figli possono essere nodi, stringhe o array (null/false vengono ignorati).
 */
export function el(tag, attrs = {}, ...children) {
  const n = document.createElement(tag);
  let value;
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'value') value = v;
    else if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else if (k === 'html') n.innerHTML = v;
    else if (k === 'on') for (const [ev, fn] of Object.entries(v)) n.addEventListener(ev, fn);
    else if (k === 'dataset') Object.assign(n.dataset, v);
    else if (k === 'style') n.style.cssText = v;
    else if (k in n && typeof v !== 'string') n[k] = v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  append(n, children);
  if (value !== undefined) n.value = value;   // dopo i figli: vale anche per <select> e <textarea>
  return n;
}

export function append(n, children) {
  for (const c of children) {
    if (c == null || c === false) continue;
    if (Array.isArray(c)) append(n, c);
    else n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return n;
}

/* ---------- Icone (SVG a tratto, 24x24) ---------- */
const P = {
  back: '<path d="m15 18-6-6 6-6"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m14 6 4 4"/>',
  trash: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  plate: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/>',
  diary: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M7 14h2M11 14h2M15 14h2M7 17h2M11 17h2"/>',
  book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/><path d="M8.5 7.5h7M8.5 11h5"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  swap: '<path d="M4 8h13l-3.5-3.5M20 16H7l3.5 3.5"/>',
  sparkle: '<path d="M12 3c.6 4 2 5.4 6 6-4 .6-5.4 2-6 6-.6-4-2-5.4-6-6 4-.6 5.4-2 6-6z"/><path d="M18.5 15.5c.3 1.6.9 2.2 2.5 2.5-1.6.3-2.2.9-2.5 2.5-.3-1.6-.9-2.2-2.5-2.5 1.6-.3 2.2-.9 2.5-2.5z"/>',
  barcode: '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 8v8M10 8v8M13.5 8v8M17 8v8"/>',
  archive: '<rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8M10 12h4"/>',
  restore: '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.6v.1"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
  utensils: '<path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M17 21V3c-2.2 1.2-3.5 4-3.5 7.5H17"/>',
  stats: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  backup: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>',
  scale: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M8 9a5 5 0 0 1 8 0"/><path d="m12 9 1.5-1.5"/>',
  warn: '<path d="M12 3.5 2.5 20h19z"/><path d="M12 10v4.5M12 17.3v.1"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/>',
  install: '<rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M12 7v7M9 11l3 3 3-3M10.5 18.5h3"/>',
  more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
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
  s.innerHTML = P[name] || '';
  return s;
}

/* ---------- Avvisi (toast) ---------- */
let toastTimer = null;
export function toast(message, type = 'info') {
  const box = document.getElementById('toast');
  if (!box) { alert(message); return; }
  box.textContent = '';
  box.className = 'toast show ' + type;
  box.setAttribute('role', type === 'error' ? 'alert' : 'status');
  box.appendChild(el('span', { class: 'toast-text', text: message }));
  box.appendChild(el('button', {
    class: 'toast-close', type: 'button', 'aria-label': 'Chiudi avviso',
    on: { click: () => { box.className = 'toast'; } },
  }, icon('close')));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { box.className = 'toast'; }, type === 'error' ? 8000 : 2800);
}

/* ---------- Fogli dal basso (finestre) ---------- */
function openSheet(build, { tall = false } = {}) {
  return new Promise(resolve => {
    const prevFocus = document.activeElement;
    const backdrop = el('div', { class: 'sheet-backdrop' });
    const sheet = el('div', { class: 'sheet' + (tall ? ' sheet-tall' : ''), role: 'dialog', 'aria-modal': 'true' });
    backdrop.appendChild(sheet);
    let done = false;
    const close = value => {
      if (done) return;
      done = true;
      document.removeEventListener('keydown', onKey);
      backdrop.classList.remove('open');
      setTimeout(() => backdrop.remove(), 180);
      if (prevFocus && prevFocus.focus) prevFocus.focus();
      resolve(value);
    };
    const onKey = e => { if (e.key === 'Escape') close(undefined); };
    backdrop.addEventListener('click', e => { if (e.target === backdrop) close(undefined); });
    document.addEventListener('keydown', onKey);
    sheet.add = (...nodes) => append(sheet, nodes);
    build(sheet, close);
    document.body.appendChild(backdrop);
    requestAnimationFrame(() => backdrop.classList.add('open'));
    const f = sheet.querySelector('[autofocus]');
    if (f) setTimeout(() => f.focus(), 80);
  });
}

/** Intestazione di un foglio con il pulsante di chiusura. */
export function sheetHead(title, close, sub) {
  return el('div', { class: 'sheet-head' },
    el('div', { class: 'sheet-head-text' },
      el('h2', { class: 'sheet-title', text: title }),
      sub ? el('p', { class: 'sheet-sub', text: sub }) : null),
    el('button', { type: 'button', class: 'round-btn', 'aria-label': 'Chiudi', on: { click: () => close(undefined) } }, icon('close')));
}

/** Chiede conferma. Restituisce true/false. */
export function confirmDialog({ title, text, ok = 'Conferma', cancel = 'Annulla', danger = false }) {
  return openSheet((sheet, close) => {
    sheet.add(
      el('h2', { class: 'sheet-title', text: title }),
      text ? el('p', { class: 'sheet-text', text }) : null,
      el('div', { class: 'sheet-actions' },
        el('button', { type: 'button', class: 'tk-btn', text: cancel, on: { click: () => close(false) } }),
        el('button', { type: 'button', class: 'tk-btn ' + (danger ? 'tk-btn--danger' : 'tk-btn--primary'), text: ok, on: { click: () => close(true) } })));
  }).then(v => v === true);
}

/** Chiede un testo. Restituisce la stringa (senza spazi ai lati) oppure null se annullato. */
export function promptDialog({ title, label, value = '', placeholder = '', ok = 'Salva', inputmode }) {
  return openSheet((sheet, close) => {
    const input = el('input', { type: 'text', class: 'tk-input', value, placeholder, autocomplete: 'off', autofocus: true, inputmode, 'aria-label': label || title });
    sheet.add(el('form', { on: { submit: e => { e.preventDefault(); const v = input.value.trim(); if (v) close(v); else input.focus(); } } },
      el('h2', { class: 'sheet-title', text: title }),
      label ? el('label', { class: 'field-label', text: label }) : null,
      input,
      el('div', { class: 'sheet-actions' },
        el('button', { type: 'button', class: 'tk-btn', text: 'Annulla', on: { click: () => close(null) } }),
        el('button', { type: 'submit', class: 'tk-btn tk-btn--primary', text: ok }))));
  }).then(v => (typeof v === 'string' ? v : null));
}

/** Foglio libero: build(sheet, close) costruisce il contenuto (sheet.add(...nodi)). */
export const customSheet = (build, opts) => openSheet(build, opts);

/** Menu di azioni: actions = [{ label, sub, icon, danger, run }]. */
export function actionMenu(title, actions, sub) {
  return openSheet((sheet, close) => {
    sheet.add(sheetHead(title, close, sub),
      el('ul', { class: 'list' }, actions.filter(Boolean).map(a => el('li', {},
        el('button', { type: 'button', class: 'row' + (a.danger ? ' danger' : ''), on: { click: () => close(a) } },
          el('span', { class: 'row-icon' + (a.danger ? ' danger' : '') }, icon(a.icon)),
          el('div', { class: 'row-main' }, el('div', { class: 'row-title', text: a.label }),
            a.sub ? el('div', { class: 'row-sub', text: a.sub }) : null))))));
  }).then(a => (a && a.run ? a.run() : undefined));
}

/* ---------- Testi e numeri ---------- */

/** Confronto alfabetico italiano, senza distinguere maiuscole/accenti. */
export const byName = (a, b) => a.name.localeCompare(b.name, 'it', { sensitivity: 'base' });

/** Normalizza un testo per la ricerca. */
export const norm = s => String(s || '').toLocaleLowerCase('it').normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Numero all'italiana con al massimo `dec` decimali (12,5). */
export const fmtNum = (v, dec = 1) => (v == null || isNaN(v) ? '–'
  : Number(v).toLocaleString('it-IT', { minimumFractionDigits: 0, maximumFractionDigits: dec }));

/** Grammi interi: "12 g". */
export const fmtG = v => fmtNum(Math.round(Number(v) || 0), 0) + ' g';

/** Numero scritto a mano (accetta la virgola). null se vuoto, NaN se non valido. */
export function parseNum(raw) {
  const s = String(raw == null ? '' : raw).trim().replace(',', '.');
  if (!s) return null;
  return /^\d{1,5}(\.\d{1,2})?$/.test(s) ? Number(s) : NaN;
}

/* ---------- Date ---------- */
const pad = n => String(n).padStart(2, '0');
const MONTHS = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
export const MONTHS_CAP = MONTHS.map(m => m[0].toUpperCase() + m.slice(1));
const DAYS = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];

const toDate = v => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(v + 'T12:00:00') : new Date(v));

/** Data in formato gg.mm.aa (accetta Date, ISO o "AAAA-MM-GG"). */
export function fmtDate(v) {
  if (!v) return '';
  const d = toDate(v);
  if (isNaN(d)) return '';
  return pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + '.' + String(d.getFullYear()).slice(-2);
}

/** «Oggi», «Domani», «Ieri» oppure «sabato 5 dicembre». */
export function dayName(day, today = todayIso()) {
  const diff = Math.round((toDate(day) - toDate(today)) / 86400000);
  if (diff === 0) return 'Oggi';
  if (diff === 1) return 'Domani';
  if (diff === -1) return 'Ieri';
  return longDay(day);
}
/** «sabato 5 dicembre». */
export function longDay(day) {
  const d = toDate(day);
  return DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()];
}
/** «5 dic». */
export const shortDay = day => { const d = toDate(day); return d.getDate() + ' ' + MONTHS[d.getMonth()].slice(0, 3); };

/** Data di oggi come "AAAA-MM-GG" (ora locale). */
export function todayIso(d = new Date()) {
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}
