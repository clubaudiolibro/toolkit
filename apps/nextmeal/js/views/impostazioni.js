/**
 * impostazioni.js — profilo, peso (condiviso con GymLog), obiettivo con i valori giornalieri,
 * collegamenti a frequenze settimanali e backup, informazioni sull'app.
 */
import { el, icon, toast, fmtNum, fmtDate, parseNum } from '../ui.js';
import { GOALS, ACTIVITY, LIMITS, APP_VERSION, goalOf } from '../config.js';
import { state, saveSettings, saveWeight, targets, profileComplete } from '../store.js';
import { segmented } from '../components.js';
import { backupStatusText, backupOverdue } from '../backup.js';
import { canPrompt, promptInstall, isStandalone, isIOS } from '../install.js';

export function render(ctx) {
  ctx.setTitle('Impostazioni');
  const s = state.settings || {};
  // finché il profilo non è completo lo metto in cima: serve per tutto il resto
  const cards = profileComplete()
    ? [goalCard(ctx, s), weightCard(ctx), profileCard(ctx, s)]
    : [profileCard(ctx, s), weightCard(ctx), goalCard(ctx, s)];
  ctx.view.append(...cards, linksCard(), aboutCard());
}

/* ---- Obiettivo e valori del giorno ---- */
function goalCard(ctx, s) {
  const t = targets();
  const goal = goalOf(s.goal);
  const rows = t ? el('dl', { class: 'targets' },
    tRow('Calorie', fmtNum(t.kcal, 0) + ' kcal'),
    tRow('Proteine', t.protein + ' g'),
    tRow('Carboidrati', t.carbs + ' g'),
    tRow('Grassi', t.fat + ' g')) : el('p', { class: 'hint flush', text: 'Completa profilo e peso qui sotto per vedere i valori del giorno.' });
  return el('section', { class: 'card pad' },
    el('h2', { class: 'card-title', text: 'Obiettivo' }),
    segmented(GOALS.map(g => ({ key: g.key, label: g.short })), goal.key, async v => {
      try { await saveSettings({ goal: v }); toast('Obiettivo: ' + goalOf(v).label.toLowerCase() + '.', 'ok'); ctx.rerender(); } catch (e) { /* avviso già mostrato */ }
    }, 'Obiettivo'),
    el('p', { class: 'hint flush', text: goal.label + ': ' + goal.text.charAt(0).toLowerCase() + goal.text.slice(1) + ', proteine ' + fmtNum(goal.proteinPerKg) + ' g per kg di peso, grassi intorno al 28% delle calorie, carboidrati il resto.' }),
    rows,
    t ? el('p', { class: 'hint flush', text: 'Fabbisogno stimato ' + fmtNum(t.tdee, 0) + ' kcal: metabolismo a riposo ' + fmtNum(t.bmr, 0) + ' kcal (formula di Mifflin-St Jeor) × ' + fmtNum(Number(s.activity) || 1.375, 3) + ' per l\'attività. Sono stime per orientarsi, non un piano nutrizionale.' }) : null);
}
const tRow = (k, v) => el('div', { class: 'target-row' }, el('dt', { text: k }), el('dd', { text: v }));

/* ---- Peso ---- */
function weightCard(ctx) {
  const w = state.weight;
  const input = el('input', { class: 'tk-input', type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: 'kg', 'aria-label': 'Peso di oggi (kg)',
    value: w ? String(w.kg).replace('.', ',') : '' });
  const btn = el('button', { type: 'button', class: 'tk-btn tk-btn--primary', on: { click: async () => {
    const v = parseNum(input.value);
    if (v == null || Number.isNaN(v) || v < LIMITS.weight[0] || v > LIMITS.weight[1]) { toast('Scrivi il peso in kg (es. 74,5).', 'error'); input.focus(); return; }
    btn.disabled = true;
    try { await saveWeight(Math.round(v * 10) / 10); toast('Peso salvato.', 'ok'); ctx.rerender(); } catch (e) { btn.disabled = false; }
  } } }, 'Salva');
  const where = state.gymlog ? 'Il peso è lo stesso di GymLog: quello che salvi qui compare anche lì (con la data di oggi).' : 'GymLog non è attivo su questo database: il peso resta salvato solo in NextMeal.';
  return el('section', { class: 'card pad' },
    el('h2', { class: 'card-title', text: 'Peso' }),
    el('p', { class: 'big-line', text: w ? fmtNum(w.kg) + ' kg' : 'Non ancora inserito' }),
    w && w.day ? el('p', { class: 'hint flush', text: 'Ultimo inserito il ' + fmtDate(w.day) + (w.source === 'gymlog' ? ' (da GymLog).' : '.') }) : null,
    el('div', { class: 'inline top-gap' }, input, btn),
    el('p', { class: 'hint flush', text: where }));
}

/* ---- Profilo ---- */
function profileCard(ctx, s) {
  let sex = s.sex || null;
  const year = el('input', { class: 'tk-input', id: 'p-year', type: 'text', inputmode: 'numeric', autocomplete: 'off', placeholder: 'Es. 1990', value: s.birth_year ? String(s.birth_year) : '' });
  const height = el('input', { class: 'tk-input', id: 'p-height', type: 'text', inputmode: 'numeric', autocomplete: 'off', placeholder: 'cm', value: s.height_cm ? String(s.height_cm).replace('.', ',') : '' });
  const activity = el('select', { class: 'tk-input', id: 'p-act', title: 'Livello di attività (moltiplica il metabolismo a riposo)' },
    ACTIVITY.map(a => el('option', { value: String(a.value), text: a.label, selected: Number(s.activity || 1.375) === a.value })));
  const btn = el('button', { type: 'button', class: 'tk-btn btn-block', on: { click: async () => {
    const y = parseNum(year.value), h = parseNum(height.value);
    if (!sex) { toast('Scegli il sesso (serve alla formula del fabbisogno).', 'error'); return; }
    if (!y || Number.isNaN(y) || y < LIMITS.birthYear[0] || y > new Date().getFullYear() - 14) { toast('Scrivi l\'anno di nascita (es. 1990).', 'error'); year.focus(); return; }
    if (!h || Number.isNaN(h) || h < LIMITS.height[0] || h > LIMITS.height[1]) { toast('Scrivi l\'altezza in centimetri (es. 175).', 'error'); height.focus(); return; }
    btn.disabled = true;
    try {
      await saveSettings({ sex, birth_year: Math.round(y), height_cm: Math.round(h * 10) / 10, activity: Number(activity.value) });
      toast('Profilo salvato.', 'ok');
      ctx.rerender();
    } catch (e) { btn.disabled = false; }
  } } }, icon('check'), 'Salva il profilo');
  return el('section', { class: 'card pad form', id: 'profilo' },
    el('h2', { class: 'card-title', text: 'Profilo' }),
    !profileComplete() ? el('p', { class: 'hint flush warn-text', text: 'Servono per calcolare il fabbisogno: restano solo nel tuo database.' }) : null,
    el('div', { class: 'field' }, el('span', { class: 'field-label', text: 'Sesso' }),
      segmented([{ key: 'uomo', label: 'Uomo' }, { key: 'donna', label: 'Donna' }], sex, v => { sex = v; }, 'Sesso')),
    el('div', { class: 'grid-2' },
      el('div', { class: 'field' }, el('label', { class: 'field-label', for: 'p-year', text: 'Anno di nascita' }), year),
      el('div', { class: 'field' }, el('label', { class: 'field-label', for: 'p-height', text: 'Altezza (cm)' }), height)),
    el('div', { class: 'field' }, el('label', { class: 'field-label', for: 'p-act', text: 'Attività' }), activity),
    btn);
}

/* ---- Collegamenti ---- */
function linksCard() {
  const overdue = backupOverdue();
  const install = !isStandalone() && (canPrompt() || isIOS());
  return el('ul', { class: 'list top-gap' },
    el('li', {}, el('a', { class: 'row', href: '#/impostazioni/frequenze' },
      el('span', { class: 'row-icon' }, icon('stats')),
      el('div', { class: 'row-main' }, el('div', { class: 'row-title', text: 'Frequenze settimanali' }),
        el('div', { class: 'row-sub', text: 'Quante volte a settimana pesce, carne, legumi…' })),
      icon('chevron', 'ico chev'))),
    el('li', {}, el('a', { class: 'row', href: '#/impostazioni/backup' },
      el('span', { class: 'row-icon' + (overdue ? ' warn' : '') }, icon('backup')),
      el('div', { class: 'row-main' }, el('div', { class: 'row-title', text: 'Backup' }),
        el('div', { class: 'row-sub', text: backupStatusText() })),
      icon('chevron', 'ico chev'))),
    install ? el('li', {}, el('button', { type: 'button', class: 'row', on: { click: async () => {
      if (canPrompt()) { await promptInstall(); return; }
      toast('Su iPhone: tocca Condividi e poi «Aggiungi alla schermata Home».');
    } } },
      el('span', { class: 'row-icon' }, icon('install')),
      el('div', { class: 'row-main' }, el('div', { class: 'row-title', text: 'Installa sul telefono' }),
        el('div', { class: 'row-sub', text: 'Si apre come un\'app, dalla schermata Home' })))) : null);
}

function aboutCard() {
  return el('p', { class: 'about' },
    'NextMeal ' + APP_VERSION + ' · I valori nutrizionali sono stime: la tabella dei cibi comuni deriva dalle tabelle di composizione degli alimenti, i prodotti di marca da ',
    el('a', { href: 'https://world.openfoodfacts.org', target: '_blank', rel: 'noopener', text: 'Open Food Facts' }), ' (licenza ODbL).');
}
