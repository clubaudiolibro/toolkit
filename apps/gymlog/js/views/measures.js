/**
 * measures.js — Altro → Peso corporeo: inserimento del peso, un grafico (media settimanale), storico.
 * Le circonferenze sono state tolte: eventuali valori vecchi restano nel database ma non si vedono.
 */
import { el, icon, toast, confirmDialog, fmtDate, todayIso } from '../ui.js';
import { WEIGHT, MEASURE_REMIND } from '../config.js';
import {
  measurementOn, measurementsSorted, saveMeasurement, deleteMeasurement, measureStatus,
} from '../store.js';
import { lineChart } from '../chart.js';

const fmt = v => (v == null ? '' : (Math.round(v * 10) / 10).toLocaleString('it-IT', { minimumFractionDigits: 0, maximumFractionDigits: 1 }));
const toInput = v => (v == null ? '' : String(v).replace('.', ','));
const dayMs = day => new Date(day + 'T12:00:00').getTime();

/** Valore scritto a mano → numero con un decimale, null se vuoto, undefined se non valido. */
function parseValue(raw) {
  const s = raw.trim().replace(',', '.');
  if (!s) return null;
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(s)) return undefined;
  const n = Math.round(Number(s) * 10) / 10;
  return n >= WEIGHT.min && n <= WEIGHT.max ? n : undefined;
}

/* ---------------------------------------------------------------------
   Promemoria (usato anche nel Diario)
   --------------------------------------------------------------------- */

/** Riquadro «Peso da inserire» se manca da più di 15 giorni; altrimenti null. */
export function measureBanner({ link = true } = {}) {
  const s = measureStatus();
  if (!s.due) return null;
  const line = s.days == null ? 'Nessun peso inserito finora'
    : 'Ultimo inserito ' + (s.days === 1 ? 'ieri' : s.days + ' giorni fa');
  const text = el('div', { class: 'row-main' },
    el('div', { class: 'backup-label', text: 'Peso da inserire' }),
    el('div', { class: 'row-title', text: line }),
    el('div', { class: 'row-sub', text: 'Promemoria dopo ' + MEASURE_REMIND + ' giorni.' }));
  const cls = 'backup-banner overdue';
  if (!link) return el('div', { class: cls }, el('span', { class: 'row-icon' }, icon('scale')), text);
  return el('a', { class: cls, href: '#/altro/peso' },
    el('span', { class: 'row-icon' }, icon('scale')), text,
    el('span', { class: 'btn btn-sm', text: 'Inserisci' }));
}

/** Testo per la riga «Peso corporeo» in Altro. */
export function measureSubtitle() {
  const s = measureStatus();
  if (s.days == null) return 'Nessun peso inserito';
  if (s.due) return 'Da aggiornare';
  return 'Ultimo: ' + fmt(measurementsSorted()[0].weight) + ' kg, con il grafico';
}

/* ---------------------------------------------------------------------
   Form
   --------------------------------------------------------------------- */

function buildForm(ctx) {
  const dateInput = el('input', { type: 'date', class: 'input', id: 'meas-date', value: todayIso(), max: todayIso(), 'aria-label': 'Data della pesata' });
  const note = el('p', { class: 'hint', style: 'margin:4px 0 0' });
  const input = el('input', {
    class: 'input', type: 'text', inputmode: 'decimal', autocomplete: 'off', enterkeyhint: 'done',
    id: 'meas-weight', placeholder: 'kg', 'aria-label': 'Peso (kg)',
  });

  function fillFrom(day) {
    const rec = measurementOn(day);
    input.value = rec ? toInput(rec.weight) : '';
    input.classList.remove('invalid');
    note.textContent = rec ? 'Per questo giorno c’è già un peso: stai modificando quello.' : '';
  }
  dateInput.addEventListener('change', () => { if (dateInput.value) fillFrom(dateInput.value); });

  const saveBtn = el('button', { type: 'button', class: 'btn btn-primary btn-block', on: { click: onSave } }, icon('check'), el('span', { text: 'Salva peso' }));

  async function onSave() {
    const day = dateInput.value;
    if (!day) { toast('Scegli la data.', 'error'); dateInput.focus(); return; }
    if (day > todayIso()) { toast('La data non può essere nel futuro.', 'error'); dateInput.focus(); return; }
    const v = parseValue(input.value);
    if (v == null) {
      input.classList.add('invalid');
      input.focus();
      toast('Peso: scrivi un numero tra ' + WEIGHT.min + ' e ' + WEIGHT.max + ' (kg).', 'error');
      return;
    }
    input.classList.remove('invalid');
    saveBtn.disabled = true;
    try {
      await saveMeasurement(day, v);
      toast('Peso salvato.', 'ok');
      ctx.rerender();
    } catch (e) { /* avviso già mostrato */ }
    saveBtn.disabled = false;
  }

  const card = el('section', { class: 'card pad', id: 'meas-form' },
    el('h2', { class: 'card-title' }, icon('plus'), 'Nuova pesata'),
    el('div', { class: 'field' }, el('label', { class: 'field-label', for: 'meas-date', text: 'Data' }), dateInput),
    note,
    el('div', { class: 'field', style: 'margin-top:12px' },
      el('label', { class: 'field-label', for: 'meas-weight', text: 'Peso (kg)' }), input),
    el('p', { class: 'hint', style: 'margin:6px 0 0', text: 'Pesati sempre nelle stesse condizioni (per esempio al mattino, a digiuno, dopo il bagno): conta la tendenza, non il singolo valore.' }),
    el('div', { class: 'stack' }, saveBtn));

  const edit = rec => {
    dateInput.value = rec.day;
    fillFrom(rec.day);
    card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    toast('Modifica il peso del ' + fmtDate(rec.day) + '.');
  };

  fillFrom(dateInput.value);
  return { card, edit };
}

/* ---------------------------------------------------------------------
   Grafico: media di ogni settimana
   --------------------------------------------------------------------- */

/** Lunedì della settimana di un giorno. */
function mondayOf(day) {
  const d = new Date(day + 'T12:00:00');
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return todayIso(d);
}

function weeklySeries() {
  const rows = measurementsSorted().slice().reverse();
  const weeks = new Map();
  for (const m of rows) {
    const wk = mondayOf(m.day);
    if (!weeks.has(wk)) weeks.set(wk, []);
    weeks.get(wk).push(m.weight);
  }
  return [...weeks].map(([wk, list]) => {
    const avg = list.reduce((s, v) => s + v, 0) / list.length;
    return {
      t: dayMs(wk), v: avg, day: wk, title: 'Settimana dal ' + fmtDate(wk),
      detail: fmt(avg) + ' kg · media di ' + list.length + (list.length === 1 ? ' pesata' : ' pesate'),
    };
  });
}

function buildChart() {
  let selected = null;
  const card = el('section', { class: 'card pad' });
  const body = el('div');
  card.append(el('h2', { class: 'card-title' }, icon('stats'), 'Andamento'), body);

  const draw = () => {
    body.textContent = '';
    const pts = weeklySeries();
    if (pts.length < 2) {
      body.appendChild(el('p', { class: 'hint', text: pts.length
        ? 'Servono pesate in almeno due settimane diverse per vedere l’andamento.'
        : 'Nessun peso inserito.' }));
      if (pts.length) body.appendChild(el('p', { class: 'chart-readout', text: pts[0].title + ' · ' + pts[0].detail }));
      return;
    }
    if (selected == null || selected >= pts.length) selected = pts.length - 1;
    body.append(
      lineChart({ points: pts, selected, label: 'Andamento del peso', onSelect: i => { selected = i; draw(); } }),
      el('p', { class: 'chart-readout', text: pts[selected].title + ' · ' + pts[selected].detail }));
    const a = pts[0], b = pts[pts.length - 1];
    const diff = Math.round((b.v - a.v) * 10) / 10;
    const sign = diff > 0 ? '+' : diff < 0 ? '−' : '';
    body.appendChild(el('p', { class: 'chart-sub',
      text: 'Da ' + fmt(a.v) + ' kg (' + fmtDate(a.day) + ') a ' + fmt(b.v) + ' kg (' + fmtDate(b.day) + '): '
        + sign + fmt(Math.abs(diff)) + ' kg. Il grafico mostra la media di ogni settimana.' }));
  };
  draw();
  return card;
}

/* ---------------------------------------------------------------------
   Storico
   --------------------------------------------------------------------- */

function buildHistory(ctx, onEdit) {
  const all = measurementsSorted();
  if (!all.length) return null;
  const LIMIT = 15;
  let showAll = false;
  const box = el('div');
  const draw = () => {
    box.textContent = '';
    const shown = showAll ? all : all.slice(0, LIMIT);
    box.appendChild(el('ul', { class: 'list' }, shown.map(rec => el('li', {},
      el('div', { class: 'row' },
        el('button', { type: 'button', class: 'row-main hist-main', 'aria-label': 'Modifica il peso del ' + fmtDate(rec.day), on: { click: () => onEdit(rec) } },
          el('div', { class: 'row-title', text: fmtDate(rec.day) }),
          el('div', { class: 'row-sub', text: fmt(rec.weight) + ' kg' })),
        el('button', { type: 'button', class: 'icon-btn muted', 'aria-label': 'Elimina il peso del ' + fmtDate(rec.day), on: { click: async () => {
          const ok = await confirmDialog({ title: 'Eliminare questo peso?', text: fmtDate(rec.day) + ': ' + fmt(rec.weight) + ' kg.', ok: 'Elimina', danger: true });
          if (!ok) return;
          try { await deleteMeasurement(rec.id); toast('Peso eliminato.', 'ok'); ctx.rerender(); } catch (e) { /* avviso già mostrato */ }
        } } }, icon('trash')))))));
    if (all.length > LIMIT && !showAll) {
      box.appendChild(el('button', { type: 'button', class: 'btn btn-block', style: 'margin-top:10px', text: 'Mostra tutte (' + all.length + ')', on: { click: () => { showAll = true; draw(); } } }));
    }
  };
  draw();
  return box;
}

export function render(ctx) {
  ctx.setTitle('Peso corporeo');
  ctx.setBack('#/altro');
  const banner = measureBanner({ link: false });
  const form = buildForm(ctx);
  const history = buildHistory(ctx, form.edit);
  ctx.view.append(...[
    banner,
    form.card,
    buildChart(),
    history ? el('h2', { class: 'section-title', text: 'Storico' }) : null,
    history,
  ].filter(Boolean));
}
