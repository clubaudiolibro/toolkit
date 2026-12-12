/**
 * path.js — un Path (#/path/<id>) con i suoi esercizi; #/path/nuovo per crearne uno.
 * Aggiunta veloce: scrivi il titolo di un esercizio e premi Invio. Si può anche aggiungere un esercizio
 * che esiste già (sta in più Path).
 */
import { path, paths, membersOf, esercizi, pathsOf, tasksOf, save, trash, setPaths, reorderMembers, newExercise, loadLibrary, progressNow, pathProgressOf } from '../data.js';
import { el, icon, toast, ready, attempt, field, textInput, textArea, toggle, select, confirmBox, pesoDots } from '../tg-ui.js';
import { progressBar, svgIcon } from './sessione-ui.js';

export async function render(ctx) {
  const view = ctx.view;
  ctx.setBack('#/percorsi');
  const id = ctx.params[0];
  ctx.setTitle(id === 'nuovo' ? 'Nuovo Path' : 'Path');
  if (!(await ready(ctx))) return;
  await loadLibrary();
  if (id === 'nuovo') { view.appendChild(pathForm(ctx, null)); return; }
  const p = path(id);
  if (!p) {
    view.appendChild(el('div', { class: 'tk-card block empty' }, el('strong', { text: 'Path non trovato' }), el('a', { class: 'tk-btn', href: '#/percorsi', text: 'Torna ai percorsi' })));
    return;
  }
  ctx.setTitle(p.nome);
  const index = progressNow();

  /* ---------- testata ---------- */
  const head = el('section', { class: 'tk-card block tg-path-head' });
  const paintHead = () => {
    head.textContent = '';
    const prog = pathProgressOf(p.id, index);
    head.append(
      el('div', { class: 'block-head' },
        el('div', {}, el('h2', { text: p.nome }), p.descrizione ? el('p', { class: 'tg-sub tg-pre', text: p.descrizione }) : null,
          p.attivo ? null : el('span', { class: 'tk-badge tk-badge--neutral', text: 'In pausa: non entra nella routine' })),
        el('button', { type: 'button', class: 'tk-btn tk-btn--sm', text: 'Modifica', on: { click: () => { head.textContent = ''; head.appendChild(pathForm(ctx, p)); } } })),
      prog != null ? progressBar(prog) : null);
  };
  paintHead();
  view.appendChild(head);

  /* ---------- esercizi ---------- */
  const members = membersOf(p.id);
  const box = el('section', { class: 'tk-card block' }, el('h2', { text: 'Esercizi' }));
  const list = el('div', { class: 'tg-list' });
  members.forEach((e, i) => {
    const pr = index.of(e.id);
    const t = tasksOf(e.id);
    const links = e.collegamenti || [];
    const others = pathsOf(e.id).filter((x) => x.id !== p.id);
    const move = async (d) => {
      const ids = members.map((x) => x.id);
      const [x] = ids.splice(i, 1);
      ids.splice(i + d, 0, x);
      if (await attempt(() => reorderMembers(p.id, ids))) ctx.rerender();
    };
    list.appendChild(el('div', { class: 'tk-card tg-row tg-row--sub' + (e.stato === 'completato' ? ' is-off' : '') },
      el('span', { class: 'tg-order' },
        el('button', { type: 'button', class: 'tk-btn tk-btn--icon tk-btn--sm', 'aria-label': 'Sposta su', disabled: i === 0 ? true : null, on: { click: () => move(-1) } }, icon('next', 'ico tg-up')),
        el('button', { type: 'button', class: 'tk-btn tk-btn--icon tk-btn--sm', 'aria-label': 'Sposta giù', disabled: i === members.length - 1 ? true : null, on: { click: () => move(1) } }, icon('next', 'ico tg-down'))),
      el('a', { class: 'tg-row-text tg-row-link', href: '#/ex/' + e.id },
        el('strong', { text: e.titolo }),
        el('span', { class: 'tg-meta' },
          pesoDots(e.priorita),
          t.length ? el('span', { class: 'tg-meta-text' }, svgIcon('task', 'ico ico-xs'), el('span', { text: ` ${t.filter((x) => x.fatto).length}/${t.length}` })) : null,
          links.length ? el('span', { class: 'tg-meta-text' }, svgIcon('link', 'ico ico-xs'), el('span', { text: ' ' + links.length })) : null,
          e.stato === 'completato' ? el('span', { class: 'tk-badge tk-badge--fill', text: 'Completato' }) : null,
          others.length ? el('span', { class: 'tg-meta-text', text: 'anche in: ' + others.map((x) => x.nome).join(', ') }) : null),
        progressBar(pr.progress, { small: true })),
      icon('next', 'ico chevron')));
  });
  if (!members.length) list.appendChild(el('p', { class: 'tg-sub', text: 'Ancora nessun esercizio: scrivine uno qui sotto.' }));
  box.appendChild(list);

  /* ---------- aggiunta veloce ---------- */
  const quick = textInput('', { maxlength: 160, placeholder: 'Nuovo esercizio… (titolo, poi Invio)', 'aria-label': 'Titolo del nuovo esercizio' });
  const addBtn = el('button', { type: 'submit', class: 'tk-btn tk-btn--primary' }, icon('plus'), el('span', { text: 'Aggiungi' }));
  const quickForm = el('form', { class: 'tg-quick' }, quick, addBtn);
  quickForm.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const titolo = quick.value.trim();
    if (!titolo) { quick.focus(); return; }
    addBtn.disabled = true;
    const ok = await attempt(async () => {
      const es = await save('esercizi', newExercise({ titolo }));
      await setPaths(es.id, [p.id]);
    });
    addBtn.disabled = false;
    if (ok) { ctx.rerender(); setTimeout(() => document.querySelector('.tg-quick input')?.focus(), 50); }
  });
  box.appendChild(quickForm);

  const candidates = esercizi().filter((e) => !members.some((m) => m.id === e.id));
  if (candidates.length) {
    const sel = select([['', 'Aggiungi un esercizio che esiste già…'], ...candidates.map((e) => [e.id, e.titolo])], '', { 'aria-label': 'Esercizio esistente' });
    sel.addEventListener('change', async () => {
      if (!sel.value) return;
      const es = candidates.find((e) => e.id === sel.value);
      if (await attempt(() => setPaths(es.id, [...pathsOf(es.id).map((x) => x.id), p.id]), 'Aggiunto')) ctx.rerender();
    });
    box.appendChild(sel);
  }
  view.appendChild(box);
}

/** Modulo nome/descrizione/attivo (nuovo o modifica). */
function pathForm(ctx, orig) {
  const p = orig ? { ...orig } : { nome: '', descrizione: '', attivo: true, ordine: paths().length };
  const form = el('form', { class: 'tg-form', novalidate: true });
  const nome = textInput(p.nome, { maxlength: 120, placeholder: 'Es. Improvvisare con il CAGED' });
  nome.addEventListener('input', () => { p.nome = nome.value; });
  const desc = textArea(p.descrizione, { maxlength: 2000, rows: 3, placeholder: 'Facoltativa: dove vuoi arrivare' });
  desc.addEventListener('input', () => { p.descrizione = desc.value; });
  form.append(field('Nome', nome), field('Descrizione', desc),
    toggle('Attivo: i suoi esercizi entrano nella routine', p.attivo, (v) => { p.attivo = v; }));
  const saveBtn = el('button', { type: 'submit', class: 'tk-btn tk-btn--primary', text: orig ? 'Salva' : 'Crea Path' });
  const actions = el('div', { class: 'tg-actions' },
    orig ? el('button', { type: 'button', class: 'tk-btn', text: 'Annulla', on: { click: () => ctx.rerender() } }) : el('a', { class: 'tk-btn', href: '#/percorsi', text: 'Annulla' }),
    saveBtn);
  if (orig) {
    actions.prepend(el('button', { type: 'button', class: 'tk-btn tk-btn--danger tg-push-left', text: 'Elimina', on: { click: async () => {
      if (!(await confirmBox({ title: 'Eliminare il Path?', text: 'Gli esercizi restano (anche negli altri Path); quelli che stavano solo qui finiscono tra gli «esercizi senza Path».', ok: 'Elimina', danger: true }))) return;
      if (await attempt(() => trash('path', orig), 'Path eliminato')) ctx.go('#/percorsi');
    } } }));
  }
  form.appendChild(actions);
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    p.nome = (p.nome || '').trim();
    if (!p.nome) { toast('Scrivi un nome'); nome.focus(); return; }
    saveBtn.disabled = true;
    const r = await attempt(() => save('path', p), orig ? 'Salvato' : 'Path creato');
    saveBtn.disabled = false;
    if (r) { if (orig) ctx.rerender(); else ctx.go('#/path/' + r.id); }
  });
  return orig ? form : el('section', { class: 'tk-card block' }, form);
}
