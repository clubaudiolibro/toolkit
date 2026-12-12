/**
 * esercizio.js — crea o modifica un esercizio del catalogo.
 *   #/catalogo/nuovo            nuovo esercizio
 *   #/catalogo/nuovo/<drill>    nuovo esercizio interattivo con le impostazioni attuali di quel drill
 *   #/catalogo/<id>             modifica
 */
import * as gtStore from '../../../guitar-trainer/js/store.js';
import { chips, seg, ctl } from '../../../guitar-trainer/js/ui.js';
import { DURATE, MISURE, BPM_OBIETTIVO_DEFAULT } from '../config.js';
import { data, esercizi, esercizio, obiettivi, sottobiettiviOf, members, save, trash, loadLibrary, tagGroups } from '../data.js';
import { DRILLS, describePreset, drillTitle } from '../presets.js';
import { el, icon, toast, ready, attempt, field, textInput, textArea, numberInput, select, toggle, confirmBox } from '../tg-ui.js';

const PCTS = [50, 60, 70, 80, 90, 100];

export async function render(ctx) {
  const view = ctx.view;
  ctx.setBack('#/catalogo');
  const [first, second] = ctx.params;
  const isNew = first === 'nuovo';
  ctx.setTitle(isNew ? 'Nuovo esercizio' : 'Esercizio');
  if (!(await ready(ctx))) return;
  const libOk = await loadLibrary();

  const orig = isNew ? null : esercizio(first);
  if (!isNew && !orig) {
    view.appendChild(el('div', { class: 'tk-card block empty' }, el('strong', { text: 'Esercizio non trovato' }),
      el('a', { class: 'tk-btn', href: '#/catalogo', text: 'Torna al catalogo' })));
    return;
  }

  const fromDrill = isNew && second && DRILLS.some((d) => d.id === second) ? second : null;
  const e = orig ? structuredClone(orig) : {
    titolo: fromDrill ? drillTitle(fromDrill) : '',
    variante: 'interattivo',
    drill: fromDrill || DRILLS[0].id,
    preset: fromDrill ? { ...(gtStore.getStato('ultimo:' + fromDrill) || {}) } : {},
    istruzioni: '', misura: 'auto', obiettivo_bpm: null, livelli: null,
    durata_min: DURATE.interattivo.min, durata_max: DURATE.interattivo.max,
    tag_ids: [], prerequisiti: [],
  };
  if (fromDrill) {
    const d = describePreset(fromDrill, e.preset);
    if (d) e.titolo = `${drillTitle(fromDrill)} · ${d}`.slice(0, 160);
  }
  // sottobiettivi in cui l'esercizio è aggiunto a mano (si possono cambiare da qui)
  const allSubs = obiettivi().flatMap((o) => sottobiettiviOf(o.id).map((s) => ({ ...s, obNome: o.nome })));
  const inExtra = new Set(allSubs.filter((s) => (s.extra || []).some((x) => x.tipo === 'esercizio' && x.id === e.id)).map((s) => s.id));
  const viaTags = new Set(orig ? allSubs.filter((s) => !inExtra.has(s.id) && members(s).esercizi.includes(e.id)).map((s) => s.id) : []);

  const form = el('form', { class: 'tk-card block tg-form', novalidate: true });
  view.appendChild(form);

  /* ---------- titolo e variante ---------- */
  const title = textInput(e.titolo, { maxlength: 160, placeholder: 'Es. Pentatonica minore di A · E shape', required: true });
  title.addEventListener('input', () => { e.titolo = title.value; });
  form.appendChild(field('Titolo', title));
  form.appendChild(ctl('Tipo', seg('Tipo', [['interattivo', 'Interattivo'], ['libero', 'Libero']], e.variante, (v) => {
    e.variante = v;
    e.preset = v === 'libero' ? { metronomo: false } : {};
    if (v === 'interattivo') e.misura = 'auto'; else if (e.misura === 'auto') e.misura = 'voto';
    const d = DURATE[v]; e.durata_min = d.min; e.durata_max = d.max; minIn.value = d.min; maxIn.value = d.max;
    paintVariant();
  }), 'Interattivo: un esercizio della scheda «Esercizi interattivi» con impostazioni fisse. Libero: istruzioni scritte, con timer e metronomo.'));

  const variantBox = el('div', { class: 'tg-form-group' });
  form.appendChild(variantBox);

  function paintVariant() {
    variantBox.textContent = '';
    if (e.variante === 'interattivo') paintInteractive(); else paintFree();
  }

  function paintInteractive() {
    const drillSel = select(DRILLS.map((d) => [d.id, d.title]), e.drill);
    const desc = el('p', { class: 'tg-preset' });
    const paintDesc = () => {
      const d = describePreset(e.drill, e.preset);
      desc.textContent = Object.keys(e.preset || {}).length ? 'Impostazioni: ' + (d || 'salvate') : 'Impostazioni: quelle con cui apri l\'esercizio (nessuna scelta salvata).';
    };
    drillSel.addEventListener('change', () => { e.drill = drillSel.value; e.preset = {}; paintDesc(); paintBpm(); });
    variantBox.appendChild(field('Esercizio', drillSel));
    const useLast = el('button', { type: 'button', class: 'tk-btn tk-btn--sm tk-btn--tint', on: { click: () => {
      e.preset = { ...(gtStore.getStato('ultimo:' + e.drill) || {}) };
      paintDesc();
      toast(Object.keys(e.preset).length ? 'Impostazioni copiate' : 'Questo esercizio non ha ancora impostazioni salvate: aprilo una volta.');
    } } }, icon('repeat'), el('span', { text: 'Usa le ultime impostazioni dell\'esercizio' }));
    variantBox.appendChild(el('div', { class: 'tg-field' }, desc, useLast,
      el('p', { class: 'ctl-hint', text: 'Per scegliere le impostazioni: apri l\'esercizio, impostalo come ti serve (scala, shape, gradi…) e tocca il segnalibro in alto, oppure torna qui e usa il pulsante sopra.' })));
    paintDesc();
    const bpmBox = el('div');
    variantBox.appendChild(bpmBox);
    function paintBpm() {
      bpmBox.textContent = '';
      if (e.drill !== 'scale') return;
      const n = numberInput(e.obiettivo_bpm || BPM_OBIETTIVO_DEFAULT, { min: 20, max: 400 });
      n.addEventListener('input', () => { e.obiettivo_bpm = Number(n.value) || null; });
      if (!e.obiettivo_bpm) e.obiettivo_bpm = BPM_OBIETTIVO_DEFAULT;
      bpmBox.appendChild(field('BPM obiettivo', n, 'Il progresso è il tuo record pulito diviso per questo valore.'));
    }
    paintBpm();
  }

  function paintFree() {
    const instr = textArea(e.istruzioni, { maxlength: 4000, rows: 5, placeholder: 'Cosa fare, come, su quale base…' });
    instr.addEventListener('input', () => { e.istruzioni = instr.value; });
    variantBox.appendChild(field('Istruzioni', instr));
    const p = e.preset || (e.preset = {});
    const bpmIn = numberInput(p.bpm || 70, { min: 20, max: 300 });
    bpmIn.addEventListener('input', () => { p.bpm = Number(bpmIn.value) || 70; });
    const bpmField = field('BPM di partenza del metronomo', bpmIn);
    bpmField.hidden = !p.metronomo;
    variantBox.appendChild(toggle('Metronomo durante l\'esercizio', !!p.metronomo, (v) => { p.metronomo = v; if (v && !p.bpm) p.bpm = 70; bpmField.hidden = !v; }));
    variantBox.appendChild(bpmField);
    const extra = el('div');
    variantBox.appendChild(ctl('Come misuri il progresso', seg('Misura', ['bpm', 'voto', 'livelli'].map((k) => [k, MISURE[k]]), e.misura, (v) => { e.misura = v; paintMeasure(); })));
    variantBox.appendChild(extra);
    function paintMeasure() {
      extra.textContent = '';
      if (e.misura === 'bpm') {
        const n = numberInput(e.obiettivo_bpm || BPM_OBIETTIVO_DEFAULT, { min: 20, max: 400 });
        if (!e.obiettivo_bpm) e.obiettivo_bpm = BPM_OBIETTIVO_DEFAULT;
        n.addEventListener('input', () => { e.obiettivo_bpm = Number(n.value) || null; });
        extra.appendChild(field('BPM obiettivo', n, 'A fine esercizio scrivi i BPM raggiunti: il progresso è BPM ÷ obiettivo.'));
      } else if (e.misura === 'livelli') {
        const n = numberInput(e.livelli || 5, { min: 2, max: 20 });
        if (!e.livelli) e.livelli = 5;
        n.addEventListener('input', () => { e.livelli = Number(n.value) || null; });
        extra.appendChild(field('Numero di livelli', n, 'A fine esercizio scegli il livello raggiunto.'));
      } else {
        extra.appendChild(el('p', { class: 'ctl-hint', text: 'A fine esercizio dai un voto da 1 a 5 a com\'è andata.' }));
      }
    }
    paintMeasure();
  }

  /* ---------- durata ---------- */
  const minIn = numberInput(e.durata_min, { min: 1, max: 120 });
  const maxIn = numberInput(e.durata_max, { min: 1, max: 180 });
  minIn.addEventListener('input', () => { e.durata_min = Math.round(Number(minIn.value)) || 1; });
  maxIn.addEventListener('input', () => { e.durata_max = Math.round(Number(maxIn.value)) || 1; });
  form.appendChild(el('div', { class: 'tg-two' }, field('Durata minima (min)', minIn), field('Durata massima (min)', maxIn)));

  /* ---------- tag ---------- */
  const groups = libOk ? tagGroups() : [];
  if (groups.length) {
    const tagBox = el('div', { class: 'tg-form-group' });
    const sel = new Set(e.tag_ids || []);
    for (const g of groups) {
      const box = el('div', { class: 'chips', role: 'group', 'aria-label': g.name });
      for (const t of g.tags) {
        const b = el('button', { type: 'button', class: 'tk-chip', 'aria-pressed': String(sel.has(t.id)), text: t.name });
        b.addEventListener('click', () => { if (sel.has(t.id)) sel.delete(t.id); else sel.add(t.id); b.setAttribute('aria-pressed', String(sel.has(t.id))); e.tag_ids = [...sel]; });
        box.appendChild(b);
      }
      tagBox.appendChild(ctl(g.name, box));
    }
    form.appendChild(el('div', { class: 'tg-section' }, el('h3', { text: 'Tag' }),
      el('p', { class: 'ctl-hint', text: 'Gli stessi tag della Libreria: un sottobiettivo che filtra per questi tag prende anche questo esercizio.' }), tagBox));
  }

  /* ---------- sottobiettivi ---------- */
  const subSel = new Set(inExtra);
  if (allSubs.length) {
    const list = el('div', { class: 'tg-checks' });
    for (const s of allSubs) {
      const viaTag = viaTags.has(s.id);
      const cb = el('input', { type: 'checkbox', checked: subSel.has(s.id) || viaTag ? true : null, disabled: viaTag ? true : null });
      cb.addEventListener('change', () => { if (cb.checked) subSel.add(s.id); else subSel.delete(s.id); });
      list.appendChild(el('label', { class: 'tg-check' }, cb,
        el('span', {}, el('strong', { text: s.nome }), el('span', { class: 'tg-row-sub', text: s.obNome + (viaTag ? ' · già incluso dai tag' : '') + (s.stato === 'raggiunto' ? ' · raggiunto' : '') }))));
    }
    form.appendChild(el('div', { class: 'tg-section' }, el('h3', { text: 'Sottobiettivi' }), list));
  }

  /* ---------- prerequisiti ---------- */
  const others = esercizi().filter((x) => x.id !== e.id);
  if (others.length) {
    const preBox = el('div', { class: 'tg-pre-list' });
    const paintPre = () => {
      preBox.textContent = '';
      (e.prerequisiti || []).forEach((p, i) => {
        const s = select(others.map((x) => [x.id, x.titolo]), p.id);
        s.addEventListener('change', () => { p.id = s.value; });
        const pc = select(PCTS.map((n) => [n, n + '%']), p.pct);
        pc.addEventListener('change', () => { p.pct = Number(pc.value); });
        preBox.appendChild(el('div', { class: 'tg-pre' }, s, el('span', { class: 'tg-pre-at', text: 'almeno al' }), pc,
          el('button', { type: 'button', class: 'tk-btn tk-btn--icon', 'aria-label': 'Togli', on: { click: () => { e.prerequisiti.splice(i, 1); paintPre(); } } }, icon('close'))));
      });
    };
    paintPre();
    form.appendChild(el('div', { class: 'tg-section' }, el('h3', { text: 'Prerequisiti' }),
      el('p', { class: 'ctl-hint', text: 'Facoltativi: l\'esercizio entra nella routine solo quando questi arrivano alla percentuale scelta.' }),
      preBox,
      el('button', { type: 'button', class: 'tk-btn tk-btn--sm', on: { click: () => { (e.prerequisiti = e.prerequisiti || []).push({ id: others[0].id, pct: 80 }); paintPre(); } } }, icon('plus'), el('span', { text: 'Aggiungi prerequisito' }))));
  }

  /* ---------- azioni ---------- */
  const saveBtn = el('button', { type: 'submit', class: 'tk-btn tk-btn--primary', text: isNew ? 'Crea esercizio' : 'Salva' });
  const actions = el('div', { class: 'tg-actions' }, el('a', { class: 'tk-btn', href: '#/catalogo', text: 'Annulla' }), saveBtn);
  if (!isNew) {
    actions.prepend(el('button', { type: 'button', class: 'tk-btn tk-btn--danger tg-push-left', text: 'Elimina', on: { click: async () => {
      if (!(await confirmBox({ title: 'Eliminare l\'esercizio?', text: 'Esce dal catalogo e dai sottobiettivi. Lo storico già registrato resta.', ok: 'Elimina', danger: true }))) return;
      if (await attempt(() => trash('esercizi', orig), 'Esercizio eliminato')) ctx.go('#/catalogo');
    } } }));
  }
  form.appendChild(actions);

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    e.titolo = (e.titolo || '').trim();
    if (!e.titolo) { toast('Scrivi un titolo'); title.focus(); return; }
    if (e.durata_max < e.durata_min) { toast('La durata massima deve essere almeno quella minima'); maxIn.focus(); return; }
    if (e.variante === 'libero') e.drill = null;
    else { e.istruzioni = ''; e.misura = 'auto'; if (e.drill !== 'scale') e.obiettivo_bpm = null; e.livelli = null; }
    if (e.misura !== 'bpm' && e.variante === 'libero') e.obiettivo_bpm = null;
    if (e.misura !== 'livelli') e.livelli = null;
    e.prerequisiti = (e.prerequisiti || []).filter((p, i, a) => p.id && a.findIndex((q) => q.id === p.id) === i);
    saveBtn.disabled = true;
    const saved = await attempt(async () => {
      const row = await save('esercizi', e);
      for (const s of allSubs) {
        const has = inExtra.has(s.id), want = subSel.has(s.id);
        if (has === want) continue;
        const orig = data.sottobiettivi.find((x) => x.id === s.id);
        const extra = (orig.extra || []).filter((x) => !(x.tipo === 'esercizio' && x.id === row.id));
        if (want) extra.push({ tipo: 'esercizio', id: row.id });
        await save('sottobiettivi', { ...orig, extra });
      }
      return row;
    }, isNew ? 'Esercizio creato' : 'Salvato');
    saveBtn.disabled = false;
    if (saved) ctx.go('#/catalogo');
  });

  paintVariant();
}
