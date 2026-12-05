/** stats.js — scheda «Statistiche»: tre numeri sulle voci scelte (allenamenti e/o attività del diario). */
import { el, todayIso } from '../ui.js';
import { diarySorted, isActivityEntry } from '../store.js';

const MONTHS = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const fmt1 = n => (Math.round(n * 10) / 10).toLocaleString('it-IT', { minimumFractionDigits: 0, maximumFractionDigits: 1 });
const KINDS_KEY = 'gymlog.statsKinds';

/** Scelta ricordata sul telefono: { w: allenamenti, a: attività }, mai tutti e due spenti. */
function getKinds() {
  try {
    const k = JSON.parse(localStorage.getItem(KINDS_KEY));
    if (k && (k.w || k.a)) return { w: !!k.w, a: !!k.a };
  } catch (e) { /* niente */ }
  return { w: true, a: false };
}
function setKinds(k) { try { localStorage.setItem(KINDS_KEY, JSON.stringify(k)); } catch (e) { /* niente */ } }

/** Data "AAAA-MM-GG" di n giorni fa (ora locale). */
function daysAgo(n) { const d = new Date(); d.setDate(d.getDate() - n); return todayIso(d); }

export function computeStats(kinds = { w: true, a: false }) {
  const today = todayIso();
  const entries = diarySorted().filter(d => d.day <= today && (isActivityEntry(d) ? kinds.a : kinds.w));
  const month = today.slice(0, 7);
  const inMonth = entries.filter(d => d.day.startsWith(month)).length;
  const from28 = daysAgo(27);
  const last4w = entries.filter(d => d.day >= from28).length;
  const from30 = daysAgo(29);
  const rated = entries.filter(d => d.day >= from30 && d.stars);
  const avgStars = rated.length ? rated.reduce((s, d) => s + d.stars, 0) / rated.length : null;
  return { inMonth, perWeek: last4w / 4, last4w, avgStars, rated: rated.length };
}

export function render(ctx) {
  ctx.setTitle('Statistiche');
  const kinds = getKinds();
  const s = computeStats(kinds);
  const now = new Date();
  const both = kinds.w && kinds.a;
  const noun = both ? 'sessioni' : kinds.a ? 'attività' : 'allenamenti';
  const Noun = noun[0].toUpperCase() + noun.slice(1);

  const toggle = (key, label) => el('button', { type: 'button', class: 'chip', 'aria-pressed': String(kinds[key]), text: label,
    on: { click: () => {
      const next = { ...kinds, [key]: !kinds[key] };
      if (!next.w && !next.a) return;           // almeno uno sempre acceso
      setKinds(next); ctx.rerender();
    } } });

  const tile = (value, label, sub) => el('div', { class: 'stat' },
    el('div', { class: 'stat-value', text: value }),
    el('div', { class: 'stat-label', text: label }),
    sub ? el('div', { class: 'stat-sub', text: sub }) : null);
  ctx.view.append(
    el('div', { class: 'segmented switch' }, toggle('w', 'Allenamenti'), toggle('a', 'Attività')),
    el('div', { class: 'stats' },
      tile(String(s.inMonth), Noun + ' a ' + MONTHS[now.getMonth()], both ? 'nel mese' : 'completati nel mese'),
      tile(fmt1(s.perWeek), 'Media a settimana', 'ultime 4 settimane (' + s.last4w + ' ' + noun + ')'),
      tile(s.avgStars == null ? '–' : fmt1(s.avgStars) + ' ★', 'Media stelline', s.rated ? 'ultimi 30 giorni (' + s.rated + ' con stelline)' : 'nessuna stellina negli ultimi 30 giorni')),
    el('p', { class: 'hint', text: 'Contano le voci del diario scelte qui sopra; deve restarne acceso almeno un tipo.' }));
}
