/**
 * obiettivo.js — crea o modifica un macrobiettivo (#/obiettivi/nuovo, #/obiettivi/<id>).
 */
import { obiettivo, obiettivi, sottobiettiviOf, save, trash } from '../data.js';
import { el, toast, ready, attempt, field, textInput, textArea, toggle, confirmBox } from '../tg-ui.js';

export async function render(ctx) {
  const view = ctx.view;
  ctx.setBack('#/obiettivi');
  const isNew = ctx.params[0] === 'nuovo';
  ctx.setTitle(isNew ? 'Nuovo obiettivo' : 'Obiettivo');
  if (!(await ready(ctx))) return;
  const orig = isNew ? null : obiettivo(ctx.params[0]);
  if (!isNew && !orig) {
    view.appendChild(el('div', { class: 'tk-card block empty' }, el('strong', { text: 'Obiettivo non trovato' }), el('a', { class: 'tk-btn', href: '#/obiettivi', text: 'Torna agli obiettivi' })));
    return;
  }
  const o = orig ? { ...orig } : { nome: '', descrizione: '', attivo: true, ordine: obiettivi().length };

  const form = el('form', { class: 'tk-card block tg-form', novalidate: true });
  const nome = textInput(o.nome, { maxlength: 120, placeholder: 'Es. Improvvisare col sistema CAGED' });
  nome.addEventListener('input', () => { o.nome = nome.value; });
  const desc = textArea(o.descrizione, { maxlength: 2000, rows: 3, placeholder: 'Facoltativa: dove vuoi arrivare' });
  desc.addEventListener('input', () => { o.descrizione = desc.value; });
  form.append(field('Nome', nome), field('Descrizione', desc),
    toggle('Attivo: i suoi sottobiettivi entrano nella routine', o.attivo, (v) => { o.attivo = v; }));

  const saveBtn = el('button', { type: 'submit', class: 'tk-btn tk-btn--primary', text: isNew ? 'Crea obiettivo' : 'Salva' });
  const actions = el('div', { class: 'tg-actions' }, el('a', { class: 'tk-btn', href: '#/obiettivi', text: 'Annulla' }), saveBtn);
  if (!isNew) {
    actions.prepend(el('button', { type: 'button', class: 'tk-btn tk-btn--danger tg-push-left', text: 'Elimina', on: { click: async () => {
      const n = sottobiettiviOf(orig.id).length;
      if (!(await confirmBox({ title: 'Eliminare l\'obiettivo?', text: n ? `Spariscono anche i suoi ${n} sottobiettivi. Gli esercizi restano nel catalogo.` : 'Gli esercizi restano nel catalogo.', ok: 'Elimina', danger: true }))) return;
      const ok = await attempt(async () => {
        for (const s of sottobiettiviOf(orig.id)) await trash('sottobiettivi', s);
        await trash('obiettivi', orig);
      }, 'Obiettivo eliminato');
      if (ok) ctx.go('#/obiettivi');
    } } }));
  }
  form.appendChild(actions);
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    o.nome = (o.nome || '').trim();
    if (!o.nome) { toast('Scrivi un nome'); nome.focus(); return; }
    saveBtn.disabled = true;
    const r = await attempt(() => save('obiettivi', o), isNew ? 'Obiettivo creato' : 'Salvato');
    saveBtn.disabled = false;
    if (r) ctx.go(isNew ? '#/sotto/nuovo/' + r.id : '#/obiettivi');
  });
  view.appendChild(form);
}
