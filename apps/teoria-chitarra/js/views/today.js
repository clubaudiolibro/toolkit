/**
 * Oggi — lezioni nuove della settimana (quota "X di 3") e ripassi in scadenza.
 * Nessun contatore di giorni consecutivi: le quote non usate non si accumulano e non vengono segnalate.
 */
import { el, icon } from '../ui.js';
import { content } from '../content.js';
import * as store from '../store.js';
import { statuses, weekQuota, due, lessonRow } from './common.js';
import { REVIEW_SESSION } from '../config.js';
import { localDay } from '../progress.js';

export function render(ctx) {
  const st = statuses();
  const q = weekQuota();
  const view = ctx.view;

  // lezioni nuove: la prossima di ogni percorso aperto
  const next = [];
  for (const p of content.manifest.paths) {
    const id = p.lessons.find(x => st[x].status !== 'done');
    if (id && st[id].status === 'available') next.push(id);
  }

  const lessonsCard = el('section', { class: 'tk-card block' },
    el('div', { class: 'block-head' },
      el('h2', { text: 'Lezioni nuove' }),
      el('span', { class: 'tk-badge', text: `Questa settimana ${q.used} di ${q.total}` })));

  if (q.left === 0) {
    lessonsCard.appendChild(el('p', { class: 'muted', text: 'Le lezioni di questa settimana sono fatte. Le prossime si aprono lunedì: intanto puoi ripassare o esplorare il Manico.' }));
  } else if (next.length) {
    const list = el('div', { class: 'rows' });
    next.forEach(id => list.appendChild(lessonRow(id, st[id], { showPath: true })));
    lessonsCard.appendChild(list);
  } else {
    lessonsCard.appendChild(el('p', { class: 'muted', text: 'Per ora non ci sono altre lezioni disponibili: ne arriveranno di nuove. Intanto puoi ripassare.' }));
  }
  view.appendChild(lessonsCard);

  // ripassi
  const cards = due();
  const reviewCard = el('section', { class: 'tk-card block' },
    el('div', { class: 'block-head' },
      el('h2', { text: 'Ripassi' }),
      cards.length ? el('span', { class: 'tk-badge', text: cards.length === 1 ? '1 in scadenza' : `${cards.length} in scadenza` }) : null));
  if (cards.length) {
    const n = Math.min(REVIEW_SESSION, cards.length);
    reviewCard.appendChild(el('p', { class: 'muted', text: cards.length > n
      ? `Una sessione ne contiene ${n}; gli altri restano in attesa, senza fretta.`
      : 'Qualche minuto per fissare quello che hai studiato.' }));
    reviewCard.appendChild(el('a', { class: 'tk-btn tk-btn--primary btn-block', href: '#/ripasso' }, icon('repeat'), el('span', { text: `Ripassa ${n === 1 ? '1 scheda' : n + ' schede'}` })));
  } else {
    const all = Object.values(store.getState().cards);
    const upcoming = all.map(c => c.due).filter(d => d > localDay()).sort()[0];
    reviewCard.appendChild(el('p', { class: 'muted', text: all.length
      ? 'Nessun ripasso in scadenza oggi.' + (upcoming ? ` Il prossimo: ${formatDay(upcoming)}.` : '')
      : 'Le domande delle lezioni completate diventano schede di ripasso.' }));
  }
  view.appendChild(reviewCard);

  view.appendChild(syncLine());
}

export function formatDay(day) {
  const [y, m, d] = day.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const diff = Math.round((dt - new Date(new Date().setHours(0, 0, 0, 0))) / 86400000);
  if (diff === 1) return 'domani';
  return dt.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
}

export function syncLine() {
  const s = store.sync;
  let text = 'Progressi salvati sul cloud: li ritrovi su tablet, telefono e PC.';
  if (store.isLocalOnly()) text = 'Prova locale: progressi salvati solo in questo browser.';
  else if (s.dbMissing) text = 'Progressi salvati su questo dispositivo (database da preparare).';
  else if (s.pending) text = 'Progressi salvati su questo dispositivo: verranno inviati al cloud appena possibile.';
  else if (s.status === 'local' || s.status === 'offline') text = 'Progressi salvati su questo dispositivo.';
  return el('p', { class: 'sync-line' }, icon('cloud'), el('span', { text }));
}
