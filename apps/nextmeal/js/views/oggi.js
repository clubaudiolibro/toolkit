/**
 * oggi.js — schermata iniziale: totali della giornata, pasti registrati oggi e piano dei prossimi 3 pasti.
 */
import { el, icon, toast, fmtNum, dayName, longDay, todayIso, customSheet, sheetHead, actionMenu } from '../ui.js';
import { slotLabel, categoryLabel, sizeLabel } from '../config.js';
import {
  state, activeFoods, mealsOn, targets, freq, fruitRange, profileComplete, getOverrides, setOverride, createFood,
} from '../store.js';
import { buildPlan, alternatives, newIdeas, planToItems } from '../engine/planner.js';
import { sumMeals, mealTotals } from '../engine/nutrition.js';
import { GENERIC_FOODS } from '../data/generic-foods.js';
import { dayTotalsCard, macrosText, foodSub, notice, sizeSeg } from '../components.js';
import { backupOverdue, backupStatusText } from '../backup.js';
import { setPlanDraft } from './registra.js';

const ROLE_LABEL = { protein: 'Proteine', carb: 'Carboidrati', veg: 'Verdura', fruit: 'Frutta' };
const MISSING_TEXT = { protein: 'una fonte proteica (carne, pesce, uova, legumi o formaggi)', carb: 'un carboidrato', veg: 'una verdura', fruit: 'un frutto' };

export function render(ctx) {
  const today = todayIso();
  ctx.setTitle('Oggi');
  const t = targets();
  const todayMeals = mealsOn(today);
  const totals = sumMeals(todayMeals);

  ctx.view.appendChild(el('p', { class: 'page-date', text: longDay(today) }));

  // Avvisi
  if (!profileComplete()) {
    ctx.view.appendChild(notice({ icon: 'settings', label: 'Da completare', title: 'Profilo', text: 'Sesso, anno di nascita e altezza servono per calcolare il fabbisogno.', href: '#/impostazioni', action: 'Completa', tone: 'warn' }));
  } else if (!state.weight) {
    ctx.view.appendChild(notice({ icon: 'scale', label: 'Da completare', title: 'Peso', text: 'Senza peso non posso calcolare calorie e proteine.', href: '#/impostazioni', action: 'Inserisci', tone: 'warn' }));
  }
  if (backupOverdue()) {
    ctx.view.appendChild(notice({ icon: 'backup', label: 'Backup da fare', title: backupStatusText(), href: '#/impostazioni/backup', action: 'Fai il backup', tone: 'warn' }));
  }

  ctx.view.appendChild(dayTotalsCard(totals, t));
  ctx.view.appendChild(el('a', { class: 'tk-btn tk-btn--primary btn-block btn-big', href: '#/registra' }, icon('plus'), 'Registra un pasto'));

  // Pasti di oggi
  if (todayMeals.length) {
    ctx.view.appendChild(el('h2', { class: 'section-title', text: 'Mangiato oggi' }));
    ctx.view.appendChild(el('ul', { class: 'list' }, todayMeals.map(m => el('li', {},
      el('a', { class: 'row', href: '#/pasto/' + m.id },
        el('div', { class: 'row-main' },
          el('div', { class: 'row-title', text: slotLabel(m.slot) }),
          el('div', { class: 'row-sub', text: (m.items || []).map(i => i.name).join(', ') || 'Nessun cibo' })),
        el('span', { class: 'row-num', text: fmtNum(mealTotals(m).kcal, 0) + ' kcal' }),
        icon('chevron', 'ico chev'))))));
  }

  // Piano
  const foods = activeFoods();
  const plan = buildPlan({ foods, meals: state.meals, targets: t, freq: freq(), fruit: fruitRange(), now: new Date(), overrides: getOverrides() });
  ctx.view.appendChild(el('h2', { class: 'section-title', text: 'Prossimi pasti' }));
  const essentials = plan.missing.filter(r => r !== 'fruit');
  if (!foods.some(f => f.category !== 'fuori')) {
    ctx.view.appendChild(el('div', { class: 'placeholder' }, icon('book'),
      el('strong', { text: 'Il catalogo è vuoto' }),
      el('p', { text: 'Aggiungi i cibi che mangi di solito: ti proporrò i prossimi pasti scegliendo solo tra quelli.' }),
      el('a', { class: 'tk-btn tk-btn--primary', href: '#/catalogo' }, icon('plus'), 'Vai al catalogo')));
    return;
  }
  if (essentials.length) {
    ctx.view.appendChild(notice({ icon: 'info', title: 'Per un piano completo aggiungi al catalogo ' + essentials.map(r => MISSING_TEXT[r]).join(', ') + '.', href: '#/catalogo', action: 'Catalogo' }));
  }
  plan.meals.forEach((p, i) => ctx.view.appendChild(planCard(ctx, p, i === 0, foods)));
  ctx.view.appendChild(el('p', { class: 'hint center', text: 'Il piano si aggiorna a ogni pasto registrato. Tocca un cibo per cambiarlo.' }));
}

/* ---------------------------------------------------------------------
   Scheda di un pasto del piano
   --------------------------------------------------------------------- */
function planCard(ctx, p, first, foods) {
  const rows = p.items.map(it => el('li', {},
    el('button', { type: 'button', class: 'row plan-row', on: { click: () => itemMenu(ctx, p, it, foods) } },
      el('div', { class: 'row-main' },
        el('div', { class: 'row-kicker', text: categoryLabel(it.food.category) }),
        el('div', { class: 'row-title', text: it.food.name })),
      it.size !== 'normale' ? el('span', { class: 'tk-badge', text: sizeLabel(it.size) }) : null,
      icon('swap', 'ico chev'))));

  const targetLine = p.target
    ? 'Obiettivo del pasto ≈ ' + fmtNum(p.target.kcal, 0) + ' kcal e ' + fmtNum(p.target.protein, 0) + ' g di proteine'
      + (p.target.adjust < 0 ? '. Ieri hai superato l\'obiettivo: oggi un po\' meno.' : p.target.adjust > 0 ? '. Ieri hai mangiato poco: oggi un po\' di più.' : '.')
    : null;

  return el('section', { class: 'card plan-card' + (first ? ' next' : '') },
    el('div', { class: 'plan-head' },
      el('div', {},
        el('div', { class: 'plan-when', text: dayName(p.day) }),
        el('h3', { class: 'plan-slot', text: slotLabel(p.slot) })),
      p.items.length ? el('div', { class: 'plan-kcal' }, el('strong', { text: fmtNum(p.totals.kcal, 0) }), ' kcal') : null),
    p.items.length
      ? el('ul', { class: 'list inner' }, rows)
      : el('p', { class: 'hint', text: 'Nessun cibo adatto nel catalogo.' }),
    p.items.length ? el('p', { class: 'plan-macros', text: macrosText(p.totals) + ' · olio compreso' }) : null,
    targetLine ? el('p', { class: 'plan-target', text: targetLine }) : null,
    el('div', { class: 'plan-actions' },
      first && p.items.length ? el('button', { type: 'button', class: 'tk-btn tk-btn--tint', on: { click: () => eaten(ctx, p) } }, icon('check'), 'Mangiato') : null,
      el('button', { type: 'button', class: 'tk-btn', on: { click: () => mealMenu(ctx, p) } }, icon('swap'), 'Cambia')));
}

/** «Mangiato»: apre la registrazione già compilata con il pasto proposto (si può correggere). */
function eaten(ctx, p) {
  setPlanDraft({ day: p.day, slot: p.slot, items: planToItems(p), oil: true, fromPlan: true });
  ctx.go('#/registra?piano=1');
}

/** Menu del pasto intero. */
function mealMenu(ctx, p) {
  const prot = p.items.find(i => i.role === 'protein');
  const hasFruit = p.items.some(i => i.role === 'fruit');
  return actionMenu(slotLabel(p.slot) + ' · ' + dayName(p.day), [
    prot ? { label: 'Proponi un\'altra fonte proteica', sub: 'Niente ' + categoryLabel(prot.food.category).toLowerCase() + ' in questo pasto', icon: 'swap', run: () => {
      setOverride(p.key, o => { o.skipCats = [...new Set([...(o.skipCats || []), prot.food.category])]; if (o.pick) delete o.pick.protein; return o; });
      ctx.rerender();
    } } : null,
    { label: 'Rifai tutto il pasto', sub: 'Cambia tutti i cibi proposti', icon: 'restore', run: () => {
      setOverride(p.key, () => ({
        skip: Object.fromEntries(p.items.map(i => [i.role, [i.food.id]])),
        skipCats: prot ? [prot.food.category] : [],
      }));
      ctx.rerender();
    } },
    hasFruit ? { label: 'Togli la frutta', icon: 'close', run: () => { setOverride(p.key, o => ({ ...o, fruit: false })); ctx.rerender(); } }
      : { label: 'Aggiungi la frutta', icon: 'plus', run: () => { setOverride(p.key, o => ({ ...o, fruit: true })); ctx.rerender(); } },
    { label: 'Torna alla proposta iniziale', icon: 'restore', run: () => { setOverride(p.key, () => null); ctx.rerender(); } },
  ]);
}

/** Menu di una voce del piano: un'altra proposta, scelta dall'elenco, idea nuova, porzione. */
function itemMenu(ctx, p, it, foods) {
  const others = alternatives({ foods, meals: state.meals, role: it.role, current: it.food });
  return customSheet((sheet, close) => {
    const done = () => { close(true); ctx.rerender(); };
    const sizeBox = el('div', { class: 'sheet-block' },
      el('div', { class: 'field-label', text: 'Porzione' }),
      sizeSeg(it.size, size => { setOverride(p.key, o => { o.sizes = { ...(o.sizes || {}), [it.role]: size }; o.pick = { ...(o.pick || {}), [it.role]: it.food.id }; return o; }); done(); }, { compact: false }));
    sheet.add(
      sheetHead(it.food.name, close, ROLE_LABEL[it.role] + ' · ' + foodSub(it.food)),
      el('ul', { class: 'list' },
        el('li', {}, el('button', { type: 'button', class: 'row', disabled: !others.length, on: { click: () => {
          setOverride(p.key, o => {
            o.skip = o.skip || {};
            o.skip[it.role] = [...new Set([...(o.skip[it.role] || []), it.food.id])];
            if (o.pick) delete o.pick[it.role];
            return o;
          });
          done();
        } } }, el('span', { class: 'row-icon' }, icon('swap')),
          el('div', { class: 'row-main' }, el('div', { class: 'row-title', text: 'Proponi un altro' }),
            el('div', { class: 'row-sub', text: others.length ? 'Il prossimo tra i tuoi cibi' : 'Non ci sono altri cibi di questo tipo nel catalogo' })))),
        el('li', {}, el('button', { type: 'button', class: 'row', disabled: !others.length, on: { click: async () => {
          close(true);
          const f = await chooseFrom(others, 'Scegli ' + ROLE_LABEL[it.role].toLowerCase());
          if (f) { setOverride(p.key, o => { o.pick = { ...(o.pick || {}), [it.role]: f.id }; return o; }); ctx.rerender(); }
        } } }, el('span', { class: 'row-icon' }, icon('book')),
          el('div', { class: 'row-main' }, el('div', { class: 'row-title', text: 'Scegli dal catalogo' }),
            el('div', { class: 'row-sub', text: others.length + (others.length === 1 ? ' alternativa' : ' alternative') })))),
        el('li', {}, el('button', { type: 'button', class: 'row', on: { click: async () => {
          close(true);
          await tryNew(ctx, p, it, foods);
        } } }, el('span', { class: 'row-icon' }, icon('sparkle')),
          el('div', { class: 'row-main' }, el('div', { class: 'row-title', text: 'Prova qualcosa di nuovo' }),
            el('div', { class: 'row-sub', text: categoryLabel(it.food.category) + ' che non hai ancora nel catalogo' }))))),
      sizeBox);
  });
}

/** Elenco di alternative già ordinate (prima la stessa categoria, poi le meno recenti). */
function chooseFrom(list, title) {
  return customSheet((sheet, close) => {
    sheet.add(sheetHead(title, close),
      el('ul', { class: 'list pick-list' }, list.map(f => el('li', {},
        el('button', { type: 'button', class: 'row', on: { click: () => close(f) } },
          el('div', { class: 'row-main' },
            el('div', { class: 'row-title', text: f.name }),
            el('div', { class: 'row-sub', text: categoryLabel(f.category) + ' · ' + foodSub(f) })))))));
  }, { tall: true }).then(v => v || null);
}

/** «Prova qualcosa di nuovo»: idee dalla tabella generica, aggiunte al catalogo con un tocco. */
async function tryNew(ctx, p, it, foods) {
  const ideas = newIdeas({ generic: GENERIC_FOODS, foods: state.foods, category: it.food.category, seed: todayIso() + p.key });
  if (!ideas.length) { toast('Hai già nel catalogo tutti i cibi di questa categoria della tabella.'); return; }
  let index = 0;
  const choice = await customSheet((sheet, close) => {
    const box = el('div', { class: 'idea' });
    const draw = () => {
      const g = ideas[index];
      box.textContent = '';
      box.append(
        el('div', { class: 'idea-kicker', text: 'Prova qualcosa di nuovo · ' + categoryLabel(g.category) }),
        el('div', { class: 'idea-name', text: g.name }),
        el('p', { class: 'idea-sub', text: g.portion_label + ' · ' + g.portion_grams + ' g · ' + macrosText(g) }));
    };
    draw();
    sheet.add(sheetHead('Un\'idea', close), box,
      el('p', { class: 'hint', text: 'Se ti va, lo aggiungo al catalogo e lo metto in questo pasto.' }),
      el('div', { class: 'sheet-actions' },
        el('button', { type: 'button', class: 'tk-btn', on: { click: () => { index = (index + 1) % ideas.length; draw(); } } }, icon('swap'), 'Un\'altra'),
        el('button', { type: 'button', class: 'tk-btn tk-btn--primary', on: { click: () => close(ideas[index]) } }, icon('plus'), 'Aggiungi')));
  });
  if (!choice) return;
  try {
    const f = await createFood({
      name: choice.name, category: choice.category, portion_label: choice.portion_label, portion_grams: choice.portion_grams,
      kcal: choice.kcal, protein: choice.protein, carbs: choice.carbs, fat: choice.fat, per100: choice.per100,
      source: 'generico', source_ref: choice.id,
    });
    setOverride(p.key, o => { o.pick = { ...(o.pick || {}), [it.role]: f.id }; return o; });
    toast('Aggiunto al catalogo: ' + f.name + '.', 'ok');
    ctx.rerender();
  } catch (e) { /* avviso già mostrato */ }
}

