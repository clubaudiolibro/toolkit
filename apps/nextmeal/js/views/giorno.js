/**
 * giorno.js — una giornata (#/giorno/AAAA-MM-GG): totali rispetto agli obiettivi e pasti registrati.
 */
import { el, icon, fmtNum, dayName, longDay, todayIso } from '../ui.js';
import { slotLabel, sizeLabel, OIL } from '../config.js';
import { mealsOn, targets } from '../store.js';
import { sumMeals, mealTotals, itemTotals, addDays } from '../engine/nutrition.js';
import { dayTotalsCard, macrosText } from '../components.js';

export function render(ctx) {
  const day = ctx.params[0];
  const today = todayIso();
  ctx.setTitle(dayName(day));
  ctx.setBack('#/diario');
  const meals = mealsOn(day);

  const prev = addDays(day, -1), next = addDays(day, 1);
  ctx.view.appendChild(el('div', { class: 'week-nav' },
    el('a', { class: 'round-btn', href: '#/giorno/' + prev, 'aria-label': 'Giorno precedente' }, icon('back')),
    el('div', { class: 'week-title' }, el('strong', { text: longDay(day) })),
    next <= today ? el('a', { class: 'round-btn', href: '#/giorno/' + next, 'aria-label': 'Giorno successivo' }, icon('chevron'))
      : el('span', { class: 'round-btn ghost', 'aria-hidden': 'true' })));

  ctx.view.appendChild(dayTotalsCard(sumMeals(meals), targets()));

  if (!meals.length) ctx.view.appendChild(el('p', { class: 'empty', text: 'Nessun pasto registrato in questo giorno.' }));
  for (const m of meals) {
    const t = mealTotals(m);
    ctx.view.appendChild(el('section', { class: 'card meal-card' },
      el('a', { class: 'meal-head', href: '#/pasto/' + m.id },
        el('h2', { class: 'meal-title', text: slotLabel(m.slot) }),
        el('span', { class: 'row-num', text: fmtNum(t.kcal, 0) + ' kcal' }),
        el('span', { class: 'round-btn subtle', 'aria-hidden': 'true' }, icon('edit'))),
      el('ul', { class: 'meal-items' },
        (m.items || []).map(i => el('li', {},
          el('span', { class: 'meal-item-name', text: i.name }),
          el('span', { class: 'meal-item-val', text: (i.size !== 'normale' ? sizeLabel(i.size) + ' · ' : '') + fmtNum(itemTotals(i).kcal, 0) + ' kcal' }))),
        m.oil ? el('li', { class: 'muted' }, el('span', { class: 'meal-item-name', text: OIL.label }), el('span', { class: 'meal-item-val', text: OIL.kcal + ' kcal' })) : null),
      el('p', { class: 'plan-macros', text: macrosText(t) })));
  }
  if (day <= today) {
    ctx.view.appendChild(el('a', { class: 'tk-btn btn-block top-gap', href: '#/registra?day=' + day }, icon('plus'), 'Aggiungi un pasto a questo giorno'));
  }
}
