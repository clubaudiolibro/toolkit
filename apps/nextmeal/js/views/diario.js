/**
 * diario.js — giornate passate: calendario (predefinito), elenco e vista settimanale.
 */
import { el, icon, fmtNum, todayIso, shortDay, MONTHS_CAP, longDay } from '../ui.js';
import { KEYS, categoryLabel } from '../config.js';
import { state, mealsOn, targets, freq, fruitRange } from '../store.js';
import { sumMeals, addDays } from '../engine/nutrition.js';
import { weeklyStats } from '../engine/stats.js';
import { segmented, notice } from '../components.js';
import { backupOverdue, backupStatusText } from '../backup.js';

let month = null;      // primo giorno del mese mostrato
let weekEnd = null;    // ultimo giorno della settimana mostrata

const pad = n => String(n).padStart(2, '0');
const iso = (y, m, d) => y + '-' + pad(m + 1) + '-' + pad(d);

function getMode() { try { const v = localStorage.getItem(KEYS.diaryView); return ['cal', 'list', 'week'].includes(v) ? v : 'cal'; } catch (e) { return 'cal'; } }
function setMode(m) { try { localStorage.setItem(KEYS.diaryView, m); } catch (e) { /* niente */ } }

export function render(ctx) {
  ctx.setTitle('Diario');
  if (backupOverdue()) ctx.view.appendChild(notice({ icon: 'backup', label: 'Backup da fare', title: backupStatusText(), href: '#/impostazioni/backup', action: 'Fai il backup', tone: 'warn' }));
  const mode = getMode();
  ctx.view.appendChild(el('div', { class: 'seg-wrap' },
    segmented([{ key: 'cal', label: 'Calendario' }, { key: 'list', label: 'Elenco' }, { key: 'week', label: 'Settimana' }], mode,
      v => { setMode(v); ctx.rerender(); }, 'Vista')));
  if (mode === 'cal') renderCalendar(ctx);
  else if (mode === 'list') renderList(ctx);
  else renderWeek(ctx);
}

/** Stato di una giornata rispetto all'obiettivo di calorie: 'ok', 'basso', 'alto' o null. */
function dayState(day, t) {
  const meals = mealsOn(day);
  if (!meals.length) return null;
  if (!t) return 'ok';
  const main = meals.filter(m => m.slot === 'pranzo' || m.slot === 'cena').length;
  const k = sumMeals(meals).kcal;
  if (k > t.kcal * 1.15) return 'alto';
  if (main >= 2 && k < t.kcal * 0.8) return 'basso';
  return 'ok';
}

/* ---------------------------------------------------------------------
   Calendario
   --------------------------------------------------------------------- */
function renderCalendar(ctx) {
  if (!month) { const n = new Date(); month = new Date(n.getFullYear(), n.getMonth(), 1); }
  const y = month.getFullYear(), m = month.getMonth();
  const today = todayIso();
  const t = targets();
  const shift = delta => { month = new Date(y, m + delta, 1); ctx.rerender(); };

  const grid = el('div', { class: 'cal-grid' });
  ['L', 'M', 'M', 'G', 'V', 'S', 'D'].forEach(x => grid.appendChild(el('div', { class: 'cal-dow', text: x, 'aria-hidden': 'true' })));
  const first = (new Date(y, m, 1).getDay() + 6) % 7;
  const days = new Date(y, m + 1, 0).getDate();
  for (let i = 0; i < first; i++) grid.appendChild(el('div'));
  for (let d = 1; d <= days; d++) {
    const day = iso(y, m, d);
    const meals = mealsOn(day);
    const st = dayState(day, t);
    const label = longDay(day) + (meals.length ? ': ' + meals.length + (meals.length === 1 ? ' pasto, ' : ' pasti, ') + fmtNum(sumMeals(meals).kcal, 0) + ' kcal' : ', nessun pasto');
    const cell = el(day > today ? 'div' : 'a', {
      class: 'cal-day' + (day === today ? ' today' : '') + (meals.length ? ' has' : '') + (day > today ? ' future' : ''),
      href: day > today ? null : '#/giorno/' + day, 'aria-label': label,
    },
    el('span', { class: 'cal-num', text: String(d) }),
    el('span', { class: 'cal-dots' }, meals.slice(0, 4).map(() => el('span', { class: 'dot' + (st ? ' ' + st : '') }))));
    grid.appendChild(cell);
  }

  ctx.view.append(
    el('section', { class: 'card cal' },
      el('div', { class: 'cal-head' },
        el('button', { type: 'button', class: 'round-btn subtle', 'aria-label': 'Mese precedente', on: { click: () => shift(-1) } }, icon('back')),
        el('button', { type: 'button', class: 'cal-title', title: 'Torna al mese corrente',
          on: { click: () => { const n = new Date(); month = new Date(n.getFullYear(), n.getMonth(), 1); ctx.rerender(); } } }, MONTHS_CAP[m] + ' ' + y),
        el('button', { type: 'button', class: 'round-btn subtle', 'aria-label': 'Mese successivo', on: { click: () => shift(1) } }, icon('chevron'))),
      grid,
      t ? el('div', { class: 'legend' },
        el('span', {}, el('span', { class: 'dot ok' }), 'In linea'),
        el('span', {}, el('span', { class: 'dot alto' }), 'Oltre l\'obiettivo'),
        el('span', {}, el('span', { class: 'dot basso' }), 'Sotto')) : null),
    el('p', { class: 'hint center', text: 'Un punto per ogni pasto registrato. Tocca un giorno per vederlo o aggiungere un pasto.' }));
}

/* ---------------------------------------------------------------------
   Elenco delle giornate
   --------------------------------------------------------------------- */
function renderList(ctx) {
  const days = [...new Set(state.meals.map(m => m.day))].sort().reverse();
  if (!days.length) {
    ctx.view.appendChild(el('div', { class: 'placeholder' }, icon('diary'), el('strong', { text: 'Diario vuoto' }),
      el('p', { text: 'I pasti che registri compaiono qui, giorno per giorno.' })));
    return;
  }
  const t = targets();
  let cur = null, ul = null;
  for (const day of days.slice(0, 120)) {
    const key = day.slice(0, 7);
    if (key !== cur) {
      cur = key;
      ctx.view.appendChild(el('h2', { class: 'section-title', text: MONTHS_CAP[Number(key.slice(5)) - 1] + ' ' + key.slice(0, 4) }));
      ul = el('ul', { class: 'list' });
      ctx.view.appendChild(ul);
    }
    const meals = mealsOn(day);
    const tot = sumMeals(meals);
    const st = dayState(day, t);
    ul.appendChild(el('li', {}, el('a', { class: 'row', href: '#/giorno/' + day },
      el('span', { class: 'dot ' + (st || '') }),
      el('div', { class: 'row-main' },
        el('div', { class: 'row-title', text: longDay(day) }),
        el('div', { class: 'row-sub', text: meals.length + (meals.length === 1 ? ' pasto' : ' pasti') + ' · P ' + fmtNum(tot.protein, 0) + ' g' })),
      el('span', { class: 'row-num', text: fmtNum(tot.kcal, 0) + ' kcal' }),
      icon('chevron', 'ico chev'))));
  }
}

/* ---------------------------------------------------------------------
   Settimana: frequenze, verdura, frutta e medie
   --------------------------------------------------------------------- */
const STATE_TEXT = { basso: 'Poco', ok: 'In linea', alto: 'Troppo' };

function renderWeek(ctx) {
  const today = todayIso();
  if (!weekEnd || weekEnd > today) weekEnd = today;
  const t = targets();
  const s = weeklyStats({ meals: state.meals, endDay: weekEnd, freq: freq(), fruit: fruitRange(), targets: t });
  const move = n => { weekEnd = addDays(weekEnd, n); if (weekEnd > today) weekEnd = today; ctx.rerender(); };

  ctx.view.appendChild(el('div', { class: 'week-nav' },
    el('button', { type: 'button', class: 'round-btn', 'aria-label': 'Settimana precedente', on: { click: () => move(-7) } }, icon('back')),
    el('div', { class: 'week-title' }, el('strong', { text: shortDay(s.from) + ' – ' + shortDay(s.to) }),
      el('span', { text: weekEnd === today ? 'Ultimi 7 giorni' : s.mainMeals + ' pranzi e cene' })),
    el('button', { type: 'button', class: 'round-btn', 'aria-label': 'Settimana successiva', disabled: weekEnd >= today, on: { click: () => move(7) } }, icon('chevron'))));

  if (!s.mainMeals) {
    ctx.view.appendChild(el('p', { class: 'empty', text: 'Nessun pranzo o cena registrato in questi 7 giorni.' }));
    return;
  }

  ctx.view.appendChild(el('section', { class: 'card pad' },
    el('h2', { class: 'card-title', text: 'Fonti proteiche' }),
    el('p', { class: 'hint flush', text: 'Pranzi e cene in cui compare ogni categoria, confrontati con le frequenze settimanali.' }),
    el('ul', { class: 'freq-list' }, s.categories.map(c => el('li', { class: 'freq-row ' + c.state },
      el('span', { class: 'freq-name', text: categoryLabel(c.key) }),
      el('span', { class: 'freq-count' }, el('strong', { text: String(c.count) }), ' su ' + (c.min === c.max ? c.min : c.min + '–' + c.max)),
      el('span', { class: 'freq-state', text: STATE_TEXT[c.state] }))))));

  const fruitAvg = s.fruit.avg;
  ctx.view.appendChild(el('section', { class: 'stats' },
    stat('Verdura', s.veg.meals + ' su ' + s.veg.of, 'pranzi e cene con la verdura'),
    stat('Frutta', fruitAvg == null ? '–' : fmtNum(fruitAvg), 'frutti al giorno (obiettivo ' + s.fruit.min + '–' + s.fruit.max + ')'),
    stat('Calorie', s.kcal.avg == null ? '–' : fmtNum(s.kcal.avg, 0), 'media al giorno' + (s.kcal.target ? ' (obiettivo ' + fmtNum(s.kcal.target, 0) + ')' : '')),
    stat('Proteine', s.protein.avg == null ? '–' : fmtNum(s.protein.avg, 0) + ' g', 'media al giorno' + (s.protein.target ? ' (obiettivo ' + s.protein.target + ' g)' : ''))));
  ctx.view.appendChild(el('p', { class: 'hint center', text: s.fullDays
    ? 'Le medie contano solo i giorni con pranzo e cena registrati (' + s.fullDays + ' su 7).'
    : 'Per le medie servono giorni con pranzo e cena registrati.' }));
}

const stat = (label, value, sub) => el('div', { class: 'stat' },
  el('div', { class: 'stat-label', text: label }),
  el('div', { class: 'stat-value', text: value }),
  el('div', { class: 'stat-sub', text: sub }));
