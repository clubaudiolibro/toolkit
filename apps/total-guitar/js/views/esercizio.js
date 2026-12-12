/**
 * esercizio.js — scheda di un esercizio: titolo, Path, collegamenti, task, routine, progresso, note, stato.
 *   #/ex/<id>               modifica
 *   #/ex/nuovo              nuovo
 *   #/ex/nuovo/<drill>      nuovo, collegato a un esercizio del tool con le sue impostazioni attuali
 *   #/ex/nuovo/p-<pathId>   nuovo, già dentro quel Path
 * Le modifiche (anche ai task) si salvano tutte insieme con «Salva».
 */
import * as gtStore from '../../../guitar-trainer/js/store.js';
import { seg, ctl } from '../../../guitar-trainer/js/ui.js';
import { BPM_OBIETTIVO_DEFAULT } from '../config.js';
import { esercizio, paths, pathsOf, tasksOf, save, trash, setPaths, removeTask, newExercise, loadLibrary, libraryTabs, documentById, progressNow } from '../data.js';
import { hasAutoProgress } from '../progress.js';
import { DRILLS, describePreset, drillTitle } from '../presets.js';
import { docTitle } from '../../../tabshelf/js/filter.js';
import { el, icon, toast, ready, attempt, field, textInput, textArea, numberInput, select, toggle, confirmBox } from '../tg-ui.js';
import { svgIcon, hostOf, pctText } from './sessione-ui.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export async function render(ctx) {
  const view = ctx.view;
  const [first, second] = ctx.params;
  const isNew = first === 'nuovo';
  ctx.setTitle(isNew ? 'Nuovo esercizio' : 'Esercizio');
  if (!(await ready(ctx))) return;
  const libOk = await loadLibrary();

  const orig = isNew ? null : esercizio(first);
  if (!isNew && !orig) {
    view.appendChild(el('div', { class: 'tk-card block empty' }, el('strong', { text: 'Esercizio non trovato' }), el('a', { class: 'tk-btn', href: '#/percorsi', text: 'Torna ai percorsi' })));
    return;
  }
  const fromDrill = isNew && second && DRILLS.some((d) => d.id === second) ? second : null;
  const fromPath = isNew && second && second.startsWith('p-') && UUID_RE.test(second.slice(2)) ? second.slice(2) : null;
  const back = fromPath ? '#/path/' + fromPath : orig && pathsOf(orig.id).length === 1 ? '#/path/' + pathsOf(orig.id)[0].id : '#/percorsi';
  ctx.setBack(back);

  const e = orig ? structuredClone(orig) : newExercise();
  e.collegamenti = Array.isArray(e.collegamenti) ? e.collegamenti : [];
  if (fromDrill) {
    const preset = { ...(gtStore.getStato('ultimo:' + fromDrill) || {}) };
    e.collegamenti.push({ tipo: 'drill', drill: fromDrill, preset, obiettivo_bpm: fromDrill === 'scale' ? BPM_OBIETTIVO_DEFAULT : undefined });
    const d = describePreset(fromDrill, preset);
    e.titolo = (drillTitle(fromDrill) + (d ? ' · ' + d : '')).slice(0, 160);
  }
  const selPaths = new Set(orig ? pathsOf(orig.id).map((p) => p.id) : fromPath ? [fromPath] : []);
  const tasks = (orig ? tasksOf(orig.id) : []).map((t) => ({ ...t }));
  const removedTasks = [];

  const form = el('form', { class: 'tk-card block tg-form', novalidate: true });
  view.appendChild(form);

  /* ---------- titolo ---------- */
  const title = textInput(e.titolo, { maxlength: 160, placeholder: 'Es. Studio delle forme CAGED' });
  title.addEventListener('input', () => { e.titolo = title.value; });
  form.appendChild(field('Titolo', title));

  /* ---------- Path ---------- */
  const allPaths = paths();
  if (allPaths.length) {
    const box = el('div', { class: 'chips', role: 'group', 'aria-label': 'Path' });
    for (const p of allPaths) {
      const b = el('button', { type: 'button', class: 'tk-chip', 'aria-pressed': String(selPaths.has(p.id)), text: p.nome });
      b.addEventListener('click', () => { if (selPaths.has(p.id)) selPaths.delete(p.id); else selPaths.add(p.id); b.setAttribute('aria-pressed', String(selPaths.has(p.id))); });
      box.appendChild(b);
    }
    form.appendChild(ctl('Path', box, 'Tocca per mettere o togliere l\'esercizio da un Path. Senza Path non entra nella routine.'));
  }

  /* ---------- collegamenti ---------- */
  const linkSec = el('div', { class: 'tg-section' }, el('h3', { text: 'Collegamenti' }));
  const linkList = el('div', { class: 'tg-links' });
  const linkForm = el('div', { class: 'tg-link-form' });
  const paintLinks = () => {
    linkList.textContent = '';
    e.collegamenti.forEach((l, i) => {
      let ic, main, sub;
      if (l.tipo === 'drill') {
        ic = icon((DRILLS.find((d) => d.id === l.drill) || {}).icon || 'target');
        main = drillTitle(l.drill);
        sub = [describePreset(l.drill, l.preset) || 'impostazioni di base', l.drill === 'scale' ? `obiettivo ${l.obiettivo_bpm || BPM_OBIETTIVO_DEFAULT} BPM` : null].filter(Boolean).join(' · ');
      } else if (l.tipo === 'tab') {
        const d = documentById(l.id);
        ic = svgIcon('lib');
        main = d ? docTitle(d) : 'Tablatura non più nella Libreria';
        sub = 'Tablatura della Libreria';
      } else {
        ic = svgIcon('link');
        main = l.etichetta || hostOf(l.url);
        sub = l.url;
      }
      linkList.appendChild(el('div', { class: 'tg-link-row' },
        el('span', { class: 'tk-icon-disc' }, ic),
        el('span', { class: 'tg-row-text' }, el('strong', { text: main }), el('span', { class: 'tg-row-sub tg-ellipsis', text: sub })),
        el('button', { type: 'button', class: 'tk-btn tk-btn--icon tk-btn--sm', 'aria-label': 'Togli il collegamento', on: { click: () => { e.collegamenti.splice(i, 1); paintLinks(); paintProgress(); } } }, icon('close'))));
    });
    if (!e.collegamenti.length) linkList.appendChild(el('p', { class: 'tg-sub', text: 'Nessun collegamento.' }));
  };
  const addLink = (l) => { e.collegamenti.push(l); linkForm.textContent = ''; paintLinks(); paintProgress(); };
  const openForm = (kind) => {
    linkForm.textContent = '';
    if (kind === 'drill') {
      const s = select(DRILLS.map((d) => [d.id, d.title]), DRILLS[0].id);
      const bpm = numberInput(BPM_OBIETTIVO_DEFAULT, { min: 20, max: 400 });
      const bpmF = field('BPM obiettivo', bpm);
      const paintBpm = () => { bpmF.hidden = s.value !== 'scale'; };
      s.addEventListener('change', paintBpm); paintBpm();
      linkForm.append(field('Esercizio del tool', s), bpmF,
        el('p', { class: 'ctl-hint', text: 'Prende le ultime impostazioni usate in quell\'esercizio (scala, shape, gradi…). Per sceglierle: apri l\'esercizio, impostalo e tocca il segnalibro in alto, oppure impostalo e poi torna qui.' }),
        el('div', { class: 'tg-actions tg-actions--start' },
          el('button', { type: 'button', class: 'tk-btn tk-btn--primary', text: 'Aggiungi', on: { click: () => addLink({
            tipo: 'drill', drill: s.value, preset: { ...(gtStore.getStato('ultimo:' + s.value) || {}) },
            ...(s.value === 'scale' ? { obiettivo_bpm: Number(bpm.value) || BPM_OBIETTIVO_DEFAULT } : {}),
          }) } }),
          el('button', { type: 'button', class: 'tk-btn', text: 'Annulla', on: { click: () => { linkForm.textContent = ''; } } })));
    } else if (kind === 'tab') {
      const tabs = libOk ? libraryTabs() : [];
      if (!tabs.length) { toast(libOk ? 'La Libreria è vuota' : 'Libreria non disponibile'); return; }
      const search = textInput('', { placeholder: 'Cerca per titolo…', 'aria-label': 'Cerca tablatura' });
      const s = select(tabs.map((t) => [t.id, t.title]), tabs[0].id, { size: Math.min(8, tabs.length) });
      search.addEventListener('input', () => {
        const q = search.value.trim().toLowerCase();
        for (const o of s.options) o.hidden = q && !o.textContent.toLowerCase().includes(q);
      });
      linkForm.append(field('Tablatura della Libreria', search), s,
        el('div', { class: 'tg-actions tg-actions--start' },
          el('button', { type: 'button', class: 'tk-btn tk-btn--primary', text: 'Aggiungi', on: { click: () => {
            if (!s.value) return;
            if (e.collegamenti.some((l) => l.tipo === 'tab' && l.id === s.value)) { toast('Già collegata'); return; }
            addLink({ tipo: 'tab', id: s.value });
          } } }),
          el('button', { type: 'button', class: 'tk-btn', text: 'Annulla', on: { click: () => { linkForm.textContent = ''; } } })));
    } else {
      const url = textInput('', { type: 'url', inputmode: 'url', placeholder: 'https://…' });
      const lab = textInput('', { maxlength: 80, placeholder: 'Es. Video lezione (facoltativa)' });
      linkForm.append(field('Indirizzo (YouTube, pagina web…)', url), field('Etichetta', lab),
        el('div', { class: 'tg-actions tg-actions--start' },
          el('button', { type: 'button', class: 'tk-btn tk-btn--primary', text: 'Aggiungi', on: { click: () => {
            const u = url.value.trim();
            if (!/^https?:\/\/\S+$/i.test(u)) { toast('Scrivi un indirizzo che inizia con https://'); url.focus(); return; }
            addLink({ tipo: 'url', url: u, etichetta: lab.value.trim() });
          } } }),
          el('button', { type: 'button', class: 'tk-btn', text: 'Annulla', on: { click: () => { linkForm.textContent = ''; } } })));
      url.focus();
    }
  };
  linkSec.append(linkList,
    el('div', { class: 'tg-chiplinks' },
      el('button', { type: 'button', class: 'tk-btn tk-btn--sm', on: { click: () => openForm('drill') } }, icon('plus'), el('span', { text: 'Esercizio del tool' })),
      el('button', { type: 'button', class: 'tk-btn tk-btn--sm', on: { click: () => openForm('tab') } }, icon('plus'), el('span', { text: 'Tablatura' })),
      el('button', { type: 'button', class: 'tk-btn tk-btn--sm', on: { click: () => openForm('url') } }, icon('plus'), el('span', { text: 'Link' }))),
    linkForm);
  form.appendChild(linkSec);
  paintLinks();

  /* ---------- task ---------- */
  const taskSec = el('div', { class: 'tg-section' }, el('h3', { text: 'Task' }));
  const taskList = el('div', { class: 'tg-checks' });
  const paintTasks = () => {
    taskList.textContent = '';
    tasks.forEach((t, i) => {
      const cb = el('input', { type: 'checkbox', checked: t.fatto ? true : null, 'aria-label': 'Fatto' });
      cb.addEventListener('change', () => { t.fatto = cb.checked; t.fatto_il = cb.checked ? new Date().toISOString() : null; paintProgress(); });
      const name = textInput(t.titolo, { maxlength: 200, class: 'tk-input tg-task-input', 'aria-label': 'Task' });
      name.addEventListener('input', () => { t.titolo = name.value; });
      const mv = (d) => { const [x] = tasks.splice(i, 1); tasks.splice(i + d, 0, x); paintTasks(); };
      taskList.appendChild(el('div', { class: 'tg-check tg-task' }, cb, name,
        el('button', { type: 'button', class: 'tk-btn tk-btn--icon tk-btn--sm', 'aria-label': 'Sposta su', disabled: i === 0 ? true : null, on: { click: () => mv(-1) } }, icon('next', 'ico tg-up')),
        el('button', { type: 'button', class: 'tk-btn tk-btn--icon tk-btn--sm', 'aria-label': 'Togli', on: { click: () => { const [x] = tasks.splice(i, 1); if (x.id) removedTasks.push(x.id); paintTasks(); paintProgress(); } } }, icon('close'))));
    });
  };
  const newTask = textInput('', { maxlength: 200, placeholder: 'Nuovo task… (poi Invio)', 'aria-label': 'Nuovo task' });
  const addTask = () => {
    const titolo = newTask.value.trim();
    if (!titolo) return;
    tasks.push({ titolo, fatto: false, fatto_il: null });
    newTask.value = '';
    paintTasks(); paintProgress();
    newTask.focus();
  };
  newTask.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); addTask(); } });
  taskSec.append(el('p', { class: 'ctl-hint', text: 'Facoltativi: i passi dell\'esercizio (es. impara la canzone → registrati → carica su YouTube). Si spuntano anche durante la sessione.' }),
    taskList, el('div', { class: 'tg-quick' }, newTask, el('button', { type: 'button', class: 'tk-btn', on: { click: addTask } }, icon('plus'), el('span', { text: 'Aggiungi' }))));
  form.appendChild(taskSec);
  paintTasks();

  /* ---------- progresso ---------- */
  const progSec = el('div', { class: 'tg-section' }, el('h3', { text: 'Progresso' }));
  const progBody = el('div');
  progSec.appendChild(progBody);
  form.appendChild(progSec);
  function paintProgress() {
    progBody.textContent = '';
    if (hasAutoProgress(e, tasks)) {
      const parts = [];
      if (orig) {
        const p = progressNow().of(orig.id);
        if (p.parts.drill != null) parts.push('esercizi del tool ' + pctText(p.parts.drill));
        if (p.parts.task != null) parts.push('task ' + pctText(p.parts.task));
        if (p.parts.tab != null) parts.push('tablature ' + pctText(p.parts.tab));
        progBody.appendChild(el('p', { class: 'tg-preset', text: 'Calcolato in automatico: ' + pctText(p.progress) }));
      }
      progBody.appendChild(el('p', { class: 'ctl-hint', text: (parts.length ? parts.join(' · ') + '. ' : '') + 'È la media di esercizi del tool collegati, task fatti e voto delle tablature collegate (si aggiorna quando salvi).' }));
    } else {
      const v = e.progresso_manuale ?? 0;
      const out = el('strong', { class: 'tg-range-val', text: v + '%' });
      const r = el('input', { type: 'range', class: 'tg-range', min: 0, max: 100, step: 5, value: v, 'aria-label': 'Progresso' });
      r.addEventListener('input', () => { e.progresso_manuale = Number(r.value); out.textContent = r.value + '%'; });
      progBody.append(el('div', { class: 'tg-range-row' }, r, out),
        el('p', { class: 'ctl-hint', text: 'Questo esercizio non ha una misura automatica: imposta tu a che punto sei (te lo chiede anche a fine esercizio).' }));
    }
  }
  paintProgress();

  /* ---------- routine ---------- */
  const minIn = numberInput(e.durata_min, { min: 1, max: 120 });
  const maxIn = numberInput(e.durata_max, { min: 1, max: 180 });
  minIn.addEventListener('input', () => { e.durata_min = Math.round(Number(minIn.value)) || 1; });
  maxIn.addEventListener('input', () => { e.durata_max = Math.round(Number(maxIn.value)) || 1; });
  const metroBpm = numberInput(e.metronomo_bpm || 70, { min: 20, max: 300 });
  metroBpm.addEventListener('input', () => { e.metronomo_bpm = Number(metroBpm.value) || 70; });
  const metroF = field('BPM di partenza', metroBpm);
  metroF.hidden = !e.metronomo_bpm;
  form.appendChild(el('div', { class: 'tg-section' }, el('h3', { text: 'Nella routine' }),
    ctl('Priorità', seg('Priorità', [1, 2, 3, 4, 5].map((n) => [n, String(n)]), e.priorita, (v) => { e.priorita = v; }), '5 = esce più spesso.'),
    el('div', { class: 'tg-two' }, field('Durata minima (min)', minIn), field('Durata massima (min)', maxIn)),
    toggle('Metronomo durante l\'esercizio', !!e.metronomo_bpm, (v) => { e.metronomo_bpm = v ? (Number(metroBpm.value) || 70) : null; metroF.hidden = !v; }),
    metroF));

  /* ---------- note e stato ---------- */
  const note = textArea(e.note, { maxlength: 4000, rows: 3, placeholder: 'Istruzioni, consigli, cosa ricordare…' });
  note.addEventListener('input', () => { e.note = note.value; });
  form.appendChild(el('div', { class: 'tg-section' }, field('Note', note),
    toggle('Completato: esce dalla routine e va tra i traguardi', e.stato === 'completato', (v) => {
      e.stato = v ? 'completato' : 'attivo';
      e.completato_il = v ? (orig && orig.completato_il) || new Date().toISOString() : null;
    })));

  /* ---------- azioni ---------- */
  const saveBtn = el('button', { type: 'submit', class: 'tk-btn tk-btn--primary', text: isNew ? 'Crea esercizio' : 'Salva' });
  const actions = el('div', { class: 'tg-actions tg-actions--sticky' }, el('a', { class: 'tk-btn', href: back, text: 'Annulla' }), saveBtn);
  if (!isNew) {
    actions.prepend(el('button', { type: 'button', class: 'tk-btn tk-btn--danger tg-push-left', text: 'Elimina', on: { click: async () => {
      if (!(await confirmBox({ title: 'Eliminare l\'esercizio?', text: 'Esce da tutti i Path. Lo storico già registrato resta.', ok: 'Elimina', danger: true }))) return;
      if (await attempt(() => trash('esercizi', orig), 'Esercizio eliminato')) ctx.go(back);
    } } }));
  }
  form.appendChild(actions);

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    e.titolo = (e.titolo || '').trim();
    if (!e.titolo) { toast('Scrivi un titolo'); title.focus(); return; }
    if (e.durata_max < e.durata_min) { toast('La durata massima deve essere almeno quella minima'); maxIn.focus(); return; }
    const pending = newTask.value.trim();
    if (pending) addTask();
    saveBtn.disabled = true;
    const ok = await attempt(async () => {
      const row = await save('esercizi', e);
      await setPaths(row.id, [...selPaths]);
      for (const id of removedTasks) await removeTask(id);
      for (let i = 0; i < tasks.length; i++) {
        const t = tasks[i];
        t.titolo = (t.titolo || '').trim();
        if (!t.titolo) { if (t.id) await removeTask(t.id); continue; }
        const o = t.id ? tasksOf(row.id).find((x) => x.id === t.id) : null;
        if (o && o.titolo === t.titolo && o.fatto === t.fatto && o.ordine === i) continue;
        await save('task', { ...t, esercizio_id: row.id, ordine: i });
      }
      return row;
    }, isNew ? 'Esercizio creato' : 'Salvato');
    saveBtn.disabled = false;
    if (ok) ctx.go(back);
  });
}
