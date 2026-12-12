/**
 * sottobiettivo.js — crea o modifica un sottobiettivo.
 *   #/sotto/nuovo/<obiettivoId>   nuovo
 *   #/sotto/<id>                  modifica
 * Contenuto: esercizi del catalogo aggiunti a mano + esercizi e tablature presi dal filtro di tag.
 */
import { seg, ctl } from '../../../guitar-trainer/js/ui.js';
import { SOGLIA_DEFAULT, VARIANTI } from '../config.js';
import { obiettivo, sottobiettivo, sottobiettiviOf, esercizi, members, save, trash, loadLibrary, tagGroups, tabs } from '../data.js';
import { cycleTag, tagState } from '../match.js';
import { docTitle } from '../../../tabshelf/js/filter.js';
import { el, icon, toast, ready, attempt, field, textInput, textArea, select, confirmBox } from '../tg-ui.js';

const SOGLIE = [50, 60, 70, 80, 90, 100];
const STATE_LABEL = { include: 'incluso', exclude: 'escluso', none: '' };

export async function render(ctx) {
  const view = ctx.view;
  const [first, second] = ctx.params;
  const isNew = first === 'nuovo';
  ctx.setBack('#/obiettivi');
  ctx.setTitle(isNew ? 'Nuovo sottobiettivo' : 'Sottobiettivo');
  if (!(await ready(ctx))) return;
  const libOk = await loadLibrary();

  const orig = isNew ? null : sottobiettivo(first);
  const ob = obiettivo(isNew ? second : orig && orig.obiettivo_id);
  if ((!isNew && !orig) || !ob) {
    view.appendChild(el('div', { class: 'tk-card block empty' }, el('strong', { text: 'Sottobiettivo non trovato' }), el('a', { class: 'tk-btn', href: '#/obiettivi', text: 'Torna agli obiettivi' })));
    return;
  }
  const s = orig ? structuredClone(orig) : {
    obiettivo_id: ob.id, nome: '', descrizione: '', peso: 3, filtro: { include: [], exclude: [] }, extra: [],
    soglia: SOGLIA_DEFAULT, stato: 'attivo', raggiunto_il: null, ordine: sottobiettiviOf(ob.id).length,
  };
  s.filtro = { include: [], exclude: [], ...(s.filtro || {}) };
  s.extra = Array.isArray(s.extra) ? s.extra : [];

  const form = el('form', { class: 'tk-card block tg-form', novalidate: true });
  view.appendChild(form);
  form.appendChild(el('p', { class: 'tg-sub', text: 'Obiettivo: ' + ob.nome }));

  const nome = textInput(s.nome, { maxlength: 120, placeholder: 'Es. Le 5 forme (box)' });
  nome.addEventListener('input', () => { s.nome = nome.value; });
  const desc = textArea(s.descrizione, { maxlength: 2000, rows: 2, placeholder: 'Facoltativa' });
  desc.addEventListener('input', () => { s.descrizione = desc.value; });
  form.append(field('Nome', nome), field('Descrizione', desc));

  form.appendChild(ctl('Peso nella routine', seg('Peso', [1, 2, 3, 4, 5].map((n) => [n, String(n)]), s.peso, (v) => { s.peso = v; }),
    '5 = esce più spesso. Un peso alto per ciò che conta di più adesso.'));
  const sog = select(SOGLIE.map((n) => [n, n + '%']), s.soglia);
  sog.addEventListener('change', () => { s.soglia = Number(sog.value); });
  form.appendChild(field('Raggiunto quando il progresso supera', sog, 'Quando ci arrivi, l\'app ti propone di segnarlo come raggiunto (decidi tu).'));

  /* ---------- contenuto: riepilogo che si aggiorna ---------- */
  const summary = el('div', { class: 'tg-summary' });
  const paintSummary = () => {
    const m = members(s);
    summary.textContent = '';
    summary.appendChild(el('strong', { text: `Contenuto: ${m.esercizi.length} ${m.esercizi.length === 1 ? 'esercizio' : 'esercizi'}, ${m.tabs.length} ${m.tabs.length === 1 ? 'tablatura' : 'tablature'}` }));
    if (m.tabs.length) {
      const all = new Map(tabs().map((t) => [t.id, t.doc]));
      const names = m.tabs.slice(0, 8).map((id) => docTitle(all.get(id)));
      summary.appendChild(el('p', { class: 'tg-row-sub', text: 'Tablature: ' + names.join(', ') + (m.tabs.length > 8 ? ` e altre ${m.tabs.length - 8}` : '') }));
    }
  };

  /* ---------- esercizi del catalogo ---------- */
  const cat = esercizi();
  const exBox = el('div', { class: 'tg-checks' });
  const extraE = new Set(s.extra.filter((x) => x.tipo === 'esercizio').map((x) => x.id));
  for (const e of cat) {
    const cb = el('input', { type: 'checkbox', checked: extraE.has(e.id) ? true : null });
    cb.addEventListener('change', () => {
      s.extra = s.extra.filter((x) => !(x.tipo === 'esercizio' && x.id === e.id));
      if (cb.checked) s.extra.push({ tipo: 'esercizio', id: e.id });
      paintSummary();
    });
    exBox.appendChild(el('label', { class: 'tg-check' }, cb,
      el('span', {}, el('strong', { text: e.titolo }), el('span', { class: 'tg-row-sub', text: VARIANTI[e.variante] }))));
  }
  form.appendChild(el('div', { class: 'tg-section' }, el('h3', { text: 'Esercizi del catalogo' }),
    cat.length ? exBox : el('p', { class: 'ctl-hint' }, el('span', { text: 'Il catalogo è vuoto. ' }), el('a', { href: '#/catalogo/nuovo', text: 'Crea un esercizio' }))));

  /* ---------- filtro di tag ---------- */
  const groups = libOk ? tagGroups() : [];
  const tagSec = el('div', { class: 'tg-section' }, el('h3', { text: 'Tablature ed esercizi per tag' }),
    el('p', { class: 'ctl-hint', text: 'Tocca un tag: 1 volta = includi, 2 volte = escludi, 3 volte = neutro. Più tag della stessa categoria: basta uno; categorie diverse: servono tutte. Senza tag inclusi il filtro non prende nulla.' }));
  if (!libOk) tagSec.appendChild(el('p', { class: 'tg-sub', text: 'La Libreria non è disponibile in questo momento: i tag non si possono scegliere.' }));
  else if (!groups.length) tagSec.appendChild(el('p', { class: 'tg-sub' }, el('span', { text: 'Nella Libreria non ci sono ancora tag. ' }), el('a', { href: '#/tag', text: 'Crea i tag' })));
  for (const g of groups) {
    const box = el('div', { class: 'chips', role: 'group', 'aria-label': g.name });
    for (const t of g.tags) {
      const b = el('button', { type: 'button', class: 'tk-chip tg-tri' });
      const paint = () => {
        const st = tagState(s.filtro, t.id);
        b.dataset.state = st;
        b.setAttribute('aria-pressed', String(st !== 'none'));
        b.textContent = (st === 'exclude' ? '− ' : st === 'include' ? '+ ' : '') + t.name;
        b.setAttribute('aria-label', t.name + (STATE_LABEL[st] ? ': ' + STATE_LABEL[st] : ''));
      };
      b.addEventListener('click', () => { s.filtro = cycleTag(s.filtro, t.id); paint(); paintSummary(); });
      paint();
      box.appendChild(b);
    }
    tagSec.appendChild(ctl(g.name, box));
  }
  form.appendChild(tagSec);
  form.appendChild(summary);
  paintSummary();

  /* ---------- stato ---------- */
  if (!isNew) {
    const stBox = el('div', { class: 'tg-section' }, el('h3', { text: 'Stato' }));
    if (s.stato === 'raggiunto') {
      stBox.append(el('p', { class: 'tg-sub', text: 'Raggiunto: non entra nella routine.' }),
        el('button', { type: 'button', class: 'tk-btn tk-btn--sm', text: 'Riapri', on: { click: async () => {
          if (await attempt(() => save('sottobiettivi', { ...orig, stato: 'attivo', raggiunto_il: null }), 'Sottobiettivo riaperto')) ctx.go('#/obiettivi');
        } } }));
    } else {
      stBox.append(el('p', { class: 'tg-sub', text: 'Attivo: entra nella routine.' }),
        el('button', { type: 'button', class: 'tk-btn tk-btn--sm tk-btn--tint' , on: { click: async () => {
          if (!(await confirmBox({ title: 'Segnare come raggiunto?', text: `«${orig.nome}» esce dalla routine e va tra i traguardi. Potrai riaprirlo.`, ok: 'Raggiunto' }))) return;
          if (await attempt(() => save('sottobiettivi', { ...orig, stato: 'raggiunto', raggiunto_il: new Date().toISOString() }), 'Traguardo raggiunto!')) ctx.go('#/obiettivi');
        } } }, icon('trophy'), el('span', { text: 'Segna come raggiunto' })));
    }
    form.appendChild(stBox);
  }

  /* ---------- azioni ---------- */
  const saveBtn = el('button', { type: 'submit', class: 'tk-btn tk-btn--primary', text: isNew ? 'Crea sottobiettivo' : 'Salva' });
  const actions = el('div', { class: 'tg-actions' }, el('a', { class: 'tk-btn', href: '#/obiettivi', text: 'Annulla' }), saveBtn);
  if (!isNew) {
    actions.prepend(el('button', { type: 'button', class: 'tk-btn tk-btn--danger tg-push-left', text: 'Elimina', on: { click: async () => {
      if (!(await confirmBox({ title: 'Eliminare il sottobiettivo?', text: 'Esercizi e tablature restano dove sono.', ok: 'Elimina', danger: true }))) return;
      if (await attempt(() => trash('sottobiettivi', orig), 'Sottobiettivo eliminato')) ctx.go('#/obiettivi');
    } } }));
  }
  form.appendChild(actions);

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    s.nome = (s.nome || '').trim();
    if (!s.nome) { toast('Scrivi un nome'); nome.focus(); return; }
    saveBtn.disabled = true;
    const r = await attempt(() => save('sottobiettivi', s), isNew ? 'Sottobiettivo creato' : 'Salvato');
    saveBtn.disabled = false;
    if (r) ctx.go('#/obiettivi');
  });
}
