/**
 * tg-ui.js — piccoli pezzi di interfaccia delle schermate proprie di Total Guitar (Catalogo, Obiettivi).
 * Gli elementi base (el, icon, chips, seg, ctl, toast) sono quelli di Guitar Trainer.
 */
import { el, icon, toast } from '../../guitar-trainer/js/ui.js';
import { data, load } from './data.js';

export { el, icon, toast };

/** Messaggio d'errore leggibile. */
export function errText(e) {
  const m = (e && (e.message || e.error_description)) || String(e || '');
  if (/failed to fetch|network/i.test(m)) return 'Supabase non risponde: controlla la connessione e riprova.';
  return m || 'Operazione non riuscita.';
}

/** Esegue un salvataggio con avviso in caso di errore; restituisce il risultato o null. */
export async function attempt(fn, okMsg) {
  try {
    const r = await fn();
    if (okMsg) toast(okMsg);
    return r ?? true;
  } catch (e) {
    console.error(e);
    toast(errText(e), 5000);
    return null;
  }
}

/**
 * Carica i dati di Total Guitar; se il database non è pronto disegna l'avviso e restituisce false.
 */
export async function ready(ctx) {
  const view = ctx.view;
  const wait = el('p', { class: 'loading', text: 'Caricamento…' });
  view.appendChild(wait);
  try {
    await load();
  } catch (e) {
    wait.remove();
    view.appendChild(el('div', { class: 'tk-card block empty' },
      el('strong', { text: 'Dati non disponibili' }), el('p', { text: errText(e) }),
      el('button', { type: 'button', class: 'tk-btn tk-btn--primary', text: 'Riprova', on: { click: () => ctx.rerender() } })));
    return false;
  }
  wait.remove();
  if (data.dbMissing) {
    view.appendChild(el('div', { class: 'tk-card block' },
      el('h2', { text: 'Database da preparare' }),
      el('p', { text: 'Percorsi, esercizi e task hanno bisogno delle tabelle di Total Guitar su Supabase (versione 2). Si prepara una volta sola, dal PC.' }),
      el('a', { class: 'tk-btn tk-btn--primary', href: '#/tg-database', text: 'Come prepararlo' })));
    return false;
  }
  return true;
}

/** Campo con etichetta sopra. */
export function field(label, control, hint) {
  const id = control.id || ('f-' + Math.random().toString(36).slice(2, 8));
  if (!control.id && /^(INPUT|TEXTAREA|SELECT)$/.test(control.tagName)) control.id = id;
  return el('div', { class: 'tk-field tg-field' },
    el('label', { class: 'tk-field-label', for: id, text: label }), control,
    hint ? el('p', { class: 'ctl-hint', text: hint }) : null);
}

export function textInput(value = '', attrs = {}) {
  return el('input', { type: 'text', class: 'tk-input', value: value ?? '', ...attrs });
}

export function textArea(value = '', attrs = {}) {
  const t = el('textarea', { class: 'tk-input tg-textarea', rows: 4, ...attrs });
  t.value = value ?? '';
  return t;
}

export function numberInput(value, { min, max, step = 1, ...attrs } = {}) {
  return el('input', { type: 'number', inputmode: 'numeric', class: 'tk-input tg-num', min, max, step, value: value ?? '', ...attrs });
}

export function select(options, value, attrs = {}) {
  const s = el('select', { class: 'tk-input', ...attrs });
  for (const [v, t] of options) s.appendChild(el('option', { value: v, text: t, selected: String(v) === String(value) ? true : null }));
  return s;
}

/** Interruttore sì/no. */
export function toggle(label, checked, onChange) {
  const input = el('input', { type: 'checkbox', class: 'tg-switch-input', checked: checked ? true : null });
  input.addEventListener('change', () => onChange(input.checked));
  return el('label', { class: 'tg-switch' }, input, el('span', { class: 'tg-switch-track', 'aria-hidden': 'true' }), el('span', { text: label }));
}

/** Peso da 1 a 5 come pallini. */
export function pesoDots(peso) {
  const box = el('span', { class: 'tg-dots', title: `Peso ${peso} su 5`, 'aria-label': `Peso ${peso} su 5` });
  for (let i = 1; i <= 5; i++) box.appendChild(el('span', { class: 'tg-dot' + (i <= peso ? ' is-on' : '') }));
  return box;
}

/** Finestra di conferma (al posto di window.confirm). Restituisce true/false. */
export function confirmBox({ title, text, ok = 'Conferma', danger = false }) {
  return new Promise((resolve) => {
    const dlg = el('dialog', { class: 'tg-dialog tk-card' },
      el('h2', { text: title }), text ? el('p', { text }) : null);
    const close = (v) => { window.removeEventListener('hashchange', onNav); if (dlg.open) dlg.close(); dlg.remove(); resolve(v); };
    const onNav = () => close(false);              // cambiando schermata la domanda sparisce
    window.addEventListener('hashchange', onNav);
    dlg.appendChild(el('div', { class: 'tg-actions' },
      el('button', { type: 'button', class: 'tk-btn', text: 'Annulla', on: { click: () => close(false) } }),
      el('button', { type: 'button', class: 'tk-btn ' + (danger ? 'tk-btn--danger' : 'tk-btn--primary'), text: ok, on: { click: () => close(true) } })));
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(false); });
    document.body.appendChild(dlg);
    dlg.showModal();
  });
}

/** Intestazione di schermata: titolo (facoltativo: di solito basta quello in alto), testo e azioni a destra. */
export function pageHead(title, sub, ...actions) {
  return el('div', { class: 'tg-head' },
    el('div', { class: 'tg-head-text' }, title ? el('h2', { class: 'tg-title', text: title }) : null, sub ? el('p', { class: 'tg-sub', text: sub }) : null),
    actions.length ? el('div', { class: 'tg-head-actions' }, ...actions) : null);
}

/** Scheda Esercizi: interattivi (Guitar Trainer) o tutti i miei esercizi. */
export function exerciseSwitch(current) {
  return el('nav', { class: 'tk-seg tg-switch-nav', 'aria-label': 'Esercizi' },
    el('a', { href: '#/', class: 'tg-seg-link', 'aria-current': current === 'drill' ? 'page' : null, text: 'Esercizi interattivi' }),
    el('a', { href: '#/catalogo', class: 'tg-seg-link', 'aria-current': current === 'catalogo' ? 'page' : null, text: 'I miei esercizi' }));
}
