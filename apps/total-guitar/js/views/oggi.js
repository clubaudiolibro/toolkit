/**
 * oggi.js — scheda Oggi: quanto tempo hai → routine proposta (con «Cambia» e «Togli») → «Inizia».
 */
import { chips } from '../../../guitar-trainer/js/ui.js';
import { loadLibrary, progressNow, candidatesNow, sottobiettivo, obiettivi, subgoalProgress, sottobiettiviOf } from '../data.js';
import { plan, swap, remove, totalMinutes } from '../engine.js';
import * as session from '../session.js';
import { el, icon, toast, ready, attempt, numberInput } from '../tg-ui.js';
import { kindIcon, kindLabel, pctText } from './sessione-ui.js';

const MINUTES = [10, 15, 20, 30, 45, 60];
const PREF = 'totalguitar.minuti';

/** Routine in preparazione: resta finché non si avvia (anche cambiando scheda). */
let draft = null;      // { minutes, routine }

function savedMinutes() {
  try { return Number(localStorage.getItem(PREF)) || 30; } catch (e) { return 30; }
}

export async function render(ctx) {
  const view = ctx.view;
  ctx.setTitle('Oggi');
  if (!(await ready(ctx))) return;
  await loadLibrary();

  /* ---------- sessione già in corso ---------- */
  const act = session.get();
  if (act) {
    const done = act.items.filter((it) => it.status !== 'todo').length;
    view.appendChild(el('section', { class: 'tk-card block tg-resume' },
      el('h2', { text: 'Sessione in corso' }),
      el('p', { class: 'tg-sub', text: `${done} di ${act.items.length} esercizi fatti · iniziata ${new Date(act.startedAt).toLocaleString('it-IT', { weekday: 'long', hour: '2-digit', minute: '2-digit' })}` }),
      el('div', { class: 'tg-actions tg-actions--start' },
        el('a', { class: 'tk-btn tk-btn--primary', href: '#/sessione' }, icon('play'), el('span', { text: 'Riprendi' })),
        el('button', { type: 'button', class: 'tk-btn', text: 'Chiudi la sessione', on: { click: async () => {
          const s = await attempt(() => session.end());
          if (s) { toast(`Sessione chiusa: ${Math.round(s.minutes)} minuti`); ctx.rerender(); }
        } } }))));
    return;
  }

  const index = progressNow();
  const cands = candidatesNow(index);
  if (!cands.length) { view.appendChild(emptyState()); return; }

  /* ---------- quanto tempo hai ---------- */
  if (!draft) draft = { minutes: savedMinutes(), routine: null };
  const custom = !MINUTES.includes(draft.minutes);
  const input = numberInput(draft.minutes, { min: 3, max: 240, 'aria-label': 'Minuti a scelta', hidden: !custom });
  const setMinutes = (m) => {
    draft = { minutes: m, routine: plan(cands, m) };
    try { localStorage.setItem(PREF, String(m)); } catch (e) { /* niente */ }
    paintRoutine();
  };
  input.addEventListener('change', () => { const n = Math.round(Number(input.value)); if (n >= 3) setMinutes(Math.min(240, n)); });
  const pickMin = chips('Minuti', [...MINUTES.map((m) => [m, m + ' min']), ['altro', 'Altro']], custom ? 'altro' : draft.minutes, (v) => {
    if (v === 'altro') { input.hidden = false; input.focus(); input.select(); return; }
    input.hidden = true;
    setMinutes(v);
  });
  view.appendChild(el('section', { class: 'tk-card block' },
    el('h2', { class: 'tg-q', text: 'Quanto tempo hai oggi?' }),
    el('div', { class: 'tg-minutes' }, pickMin, input)));

  /* ---------- routine ---------- */
  const box = el('section', { class: 'tk-card block tg-routine' });
  view.appendChild(box);
  if (!draft.routine) draft.routine = plan(cands, draft.minutes);

  function paintRoutine() {
    box.textContent = '';
    const r = draft.routine;
    if (!r.length) {
      box.appendChild(el('p', { class: 'tg-sub', text: 'Nessun esercizio disponibile: forse sono tutti bloccati dai prerequisiti.' }));
      return;
    }
    const tot = totalMinutes(r);
    box.appendChild(el('div', { class: 'block-head' },
      el('h2', { text: `La tua routine · ${tot} min` }),
      el('button', { type: 'button', class: 'tk-btn tk-btn--sm', title: 'Proponi un\'altra routine', on: { click: () => { draft.routine = plan(cands, draft.minutes); paintRoutine(); } } },
        icon('repeat'), el('span', { text: 'Rimescola' }))));
    const list = el('ol', { class: 'tg-plan' });
    r.forEach((c, i) => {
      const sotto = sottobiettivo(c.sottoId);
      list.appendChild(el('li', { class: 'tg-plan-item' },
        el('span', { class: 'tk-icon-disc' }, kindIcon(c)),
        el('span', { class: 'tg-row-text' },
          el('strong', { text: c.title }),
          el('span', { class: 'tg-row-sub', text: [kindLabel(c), sotto ? sotto.nome : null].filter(Boolean).join(' · ') }),
          el('span', { class: 'tg-meta' },
            c.isNew ? el('span', { class: 'tk-badge tk-badge--fill', text: 'Nuovo' }) : el('span', { class: 'tg-meta-text', text: 'Progresso ' + pctText(c.progress) }))),
        el('span', { class: 'tg-plan-min', text: c.minutes + '′' }),
        el('span', { class: 'tg-row-actions' },
          el('button', { type: 'button', class: 'tk-btn tk-btn--sm', text: 'Cambia', on: { click: () => {
            const out = swap(draft.routine, i, cands);
            if (out) { draft.routine = out; paintRoutine(); } else toast('Non ci sono altri esercizi da proporre');
          } } }),
          el('button', { type: 'button', class: 'tk-btn tk-btn--sm', text: 'Togli', on: { click: () => { draft.routine = remove(draft.routine, i); paintRoutine(); } } }))));
    });
    box.appendChild(list);
    if (tot < draft.minutes) box.appendChild(el('p', { class: 'tg-sub', text: `Restano ${draft.minutes - tot} minuti liberi: gli esercizi hanno già la durata massima. Aggiungi esercizi agli obiettivi o allunga le durate.` }));
    const startBtn = el('button', { type: 'button', class: 'tk-btn tk-btn--primary start-btn btn-block' }, icon('play'), el('span', { text: 'Inizia' }));
    startBtn.addEventListener('click', async () => {
      startBtn.disabled = true;
      const ok = await attempt(() => session.start(draft.routine, draft.minutes));
      startBtn.disabled = false;
      if (ok) { draft = null; ctx.go('#/sessione'); }
    });
    box.appendChild(startBtn);
  }
  paintRoutine();

  /* ---------- traguardi a portata di mano ---------- */
  const ready2 = [];
  for (const o of obiettivi().filter((x) => x.attivo)) {
    for (const s of sottobiettiviOf(o.id)) {
      if (s.stato === 'raggiunto') continue;
      const p = subgoalProgress(s, index);
      if (p != null && p * 100 >= s.soglia) ready2.push(s);
    }
  }
  if (ready2.length) {
    view.appendChild(el('section', { class: 'tk-card block tg-ready' },
      el('h2', {}, icon('trophy'), el('span', { text: ' Traguardi raggiunti?' })),
      el('p', { class: 'tg-sub', text: 'Questi sottobiettivi hanno superato la soglia. Se ti senti a posto, segnali come raggiunti: usciranno dalla routine.' }),
      el('div', { class: 'tg-actions tg-actions--start' }, ...ready2.map((s) => el('a', { class: 'tk-btn tk-btn--sm tk-btn--tint', href: '#/sotto/' + s.id, text: s.nome })))));
  }
}

function emptyState() {
  const hasGoals = obiettivi().length > 0;
  return el('div', { class: 'tk-card block' },
    el('h2', { text: hasGoals ? 'Niente da proporre' : 'Benvenuto in Total Guitar' }),
    el('p', { text: hasGoals
      ? 'Gli obiettivi attivi non hanno esercizi o tablature da allenare (oppure i sottobiettivi sono tutti raggiunti). Aggiungi esercizi ai sottobiettivi o tagga qualche tablatura.'
      : 'Per proporti una routine servono un obiettivo e qualche sottobiettivo con i loro esercizi. Puoi partire dall\'obiettivo CAGED proposto.' }),
    el('div', { class: 'tg-actions tg-actions--start' },
      el('a', { class: 'tk-btn tk-btn--primary', href: '#/obiettivi', text: hasGoals ? 'Vai agli obiettivi' : 'Crea il primo obiettivo' })));
}

