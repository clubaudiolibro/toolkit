/**
 * feedback.js — feedback di risposta SENZA spostamenti di layout, uguale in tutti gli esercizi.
 *
 *   const fx = createFeedback(card);          // card = contenitore dell'esercizio (diventa position: relative)
 *   card.appendChild(fx.slot);                // spazio a altezza fissa, sempre riservato, per i messaggi
 *   fx.flash('ok' | 'wrong' | 'neutral');     // bordo colorato + ✓ / ✗ in sovrapposizione, ~700 ms
 *   fx.say('wrong', 'Risposta: ', nodo…);     // messaggio nello spazio riservato (soluzione, promemoria…)
 *   fx.clear();                               // svuota il messaggio e nasconde i segnali
 *   flashClass(elemento, 'is-ok', 700);       // colora un elemento per un attimo (poi torna com'era)
 *
 * Regole: nulla compare né scompare nel flusso del documento (solo opacità e colori di elementi già presenti,
 * oppure elementi in position: absolute). Con prefers-reduced-motion le transizioni sono tolte: i segnali
 * restano visibili per lo stesso tempo, ma senza dissolvenza. Per chi usa lo screen reader il risultato
 * viene letto da una regione nascosta.
 */
import { el, icon } from './ui.js';

export const FLASH_MS = { ok: 700, wrong: 800, neutral: 700 };
const ICON = { ok: 'check', wrong: 'close', neutral: 'order' };
const SR = { ok: 'Giusto', wrong: 'Sbagliato', neutral: 'Attenzione' };

export function createFeedback(host) {
  host.classList.add('fx-host');
  const ring = el('span', { class: 'fx-ring', 'aria-hidden': 'true' });
  const badge = el('span', { class: 'fx-badge', 'aria-hidden': 'true' });
  const live = el('span', { class: 'sr-only', role: 'status', 'aria-live': 'polite' });
  const slot = el('div', { class: 'fx-slot' });
  host.append(ring, badge, live);
  let timer = null;

  const api = {
    slot,
    flash(kind = 'ok', ms = FLASH_MS[kind] || 700) {
      clearTimeout(timer);
      ring.className = 'fx-ring is-' + kind;
      badge.className = 'fx-badge is-' + kind;
      badge.textContent = '';
      badge.appendChild(icon(ICON[kind] || 'check'));
      void ring.offsetWidth;                         // riparte anche se il segnale precedente è ancora acceso
      ring.classList.add('is-on'); badge.classList.add('is-on');
      live.textContent = '';
      live.textContent = SR[kind] || '';
      timer = setTimeout(api.hideFlash, ms);
    },
    hideFlash() { clearTimeout(timer); ring.classList.remove('is-on'); badge.classList.remove('is-on'); },
    /** Messaggio nello spazio riservato: lo spazio c'è sempre, cambia solo il contenuto. */
    say(kind, ...children) {
      slot.textContent = '';
      slot.className = 'fx-slot is-' + kind + ' has-text';
      slot.append(...children.flat().filter(c => c != null && c !== false).map(c => (typeof c === 'string' ? document.createTextNode(c) : c)));
    },
    /** Il messaggio resta, ma torna in evidenza per un attimo (es. promemoria dell'ordine). */
    pulse(kind = 'neutral', ms = FLASH_MS.neutral) {
      slot.classList.remove('is-pulse'); void slot.offsetWidth;
      slot.classList.add('is-pulse', 'is-' + kind);
      clearTimeout(slot._t);
      slot._t = setTimeout(() => slot.classList.remove('is-pulse'), ms);
    },
    clear() {
      api.hideFlash();
      clearTimeout(slot._t);
      slot.textContent = '';
      slot.className = 'fx-slot';
    },
    destroy() { clearTimeout(timer); clearTimeout(slot._t); },
  };
  return api;
}

/** Colora un elemento per un attimo con una classe (is-ok, is-wrong…) e poi la toglie. */
export function flashClass(node, cls, ms = 700) {
  if (!node) return;
  node.classList.add(cls);
  setTimeout(() => node.classList.remove(cls), ms);
}
