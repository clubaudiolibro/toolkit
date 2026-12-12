/**
 * testo.js — «Da testo» (#/percorsi/testo): crea Path, esercizi e task in una volta da uno schema scritto,
 * oppure copia come testo quelli che ci sono (per modificarli o farli rivedere a Claude).
 * Formato: js/outline.js.
 */
import { seg } from '../../../guitar-trainer/js/ui.js';
import { paths, membersOf, loose, tasksOf, importPlan, importOutline, loadLibrary } from '../data.js';
import { parseOutline, toOutline, ESEMPIO } from '../outline.js';
import { el, icon, toast, ready, attempt, textArea } from '../tg-ui.js';

let mode = 'importa';
let draft = '';

export async function render(ctx) {
  const view = ctx.view;
  ctx.setBack('#/percorsi');
  ctx.setTitle('Da testo');
  if (!(await ready(ctx))) return;
  await loadLibrary();
  view.appendChild(seg('Modalità', [['importa', 'Crea da testo'], ['copia', 'Copia come testo']], mode, (v) => { mode = v; ctx.rerender(); }));
  view.appendChild(mode === 'importa' ? importer(ctx) : exporter());
}

function importer(ctx) {
  const box = el('section', { class: 'tk-card block tg-form' });
  const help = el('div', { class: 'tg-help' },
    el('p', { text: 'Una riga per cosa:' }),
    el('ul', {},
      el('li', {}, el('code', { text: '# Nome' }), el('span', { text: ' un Path (le righe sotto sono la sua descrizione)' })),
      el('li', {}, el('code', { text: '## Titolo' }), el('span', { text: ' un esercizio del Path sopra' })),
      el('li', {}, el('code', { text: '- task' }), el('span', { text: ' un task dell\'esercizio (' }), el('code', { text: '- [x] task' }), el('span', { text: ' = già fatto)' })),
      el('li', {}, el('code', { text: 'Etichetta: https://…' }), el('span', { text: ' un link (YouTube, siti…)' })),
      el('li', {}, el('code', { text: '> testo' }), el('span', { text: ' note dell\'esercizio' }))),
    el('p', { text: 'Lo stesso titolo di esercizio in più Path è lo stesso esercizio. Path ed esercizi che esistono già vengono riusati e completati (non si cancella nulla). Collega esercizi del tool e tablature dopo, dalla scheda dell\'esercizio.' }));
  const ta = textArea(draft, { rows: 14, class: 'tk-input tg-textarea tg-mono', placeholder: '# Nome del Path\n## Esercizio\n- task', 'aria-label': 'Schema' });
  const preview = el('div', { class: 'tg-summary' });
  const createBtn = el('button', { type: 'button', class: 'tk-btn tk-btn--primary' }, icon('check'), el('span', { text: 'Crea' }));
  const paint = () => {
    draft = ta.value;
    preview.textContent = '';
    const parsed = parseOutline(ta.value);
    const n = importPlan(parsed);
    const nothing = !parsed.paths.length && !parsed.esercizi.length;
    createBtn.disabled = nothing;
    if (nothing) { preview.appendChild(el('span', { class: 'tg-sub', text: 'Scrivi o incolla uno schema: qui vedi cosa verrà creato.' })); return; }
    const parts = [
      n.newPaths ? `${n.newPaths} Path nuovi` : null,
      n.newEs ? `${n.newEs} esercizi nuovi` : null,
      n.reusedEs ? `${n.reusedEs} esercizi già esistenti` : null,
      n.tasks ? `${n.tasks} task` : null,
      n.links ? `${n.links} link` : null,
      n.memberships ? `${n.memberships} esercizi messi in un Path` : null,
    ].filter(Boolean);
    preview.appendChild(el('strong', { text: parts.length ? 'Verranno creati: ' + parts.join(', ') + '.' : 'Niente di nuovo: è tutto già presente.' }));
    for (const err of parsed.errors.slice(0, 5)) preview.appendChild(el('p', { class: 'tg-warn', text: err + ' (verrà ignorata)' }));
  };
  ta.addEventListener('input', paint);
  createBtn.addEventListener('click', async () => {
    createBtn.disabled = true;
    const ok = await attempt(() => importOutline(parseOutline(ta.value)), 'Fatto: percorsi aggiornati');
    createBtn.disabled = false;
    if (ok) { draft = ''; ctx.go('#/percorsi'); }
  });
  box.append(help, ta,
    el('div', { class: 'tg-chiplinks' },
      el('button', { type: 'button', class: 'tk-btn tk-btn--sm', text: 'Inserisci un esempio', on: { click: () => { ta.value = ESEMPIO; paint(); } } }),
      el('button', { type: 'button', class: 'tk-btn tk-btn--sm', text: 'Svuota', on: { click: () => { ta.value = ''; paint(); } } })),
    preview, el('div', { class: 'tg-actions' }, el('a', { class: 'tk-btn', href: '#/percorsi', text: 'Annulla' }), createBtn));
  paint();
  return box;
}

function exporter() {
  const ps = paths();
  const text = toOutline({ paths: ps, members: new Map(ps.map((p) => [p.id, membersOf(p.id)])), loose: loose(), tasksOf });
  const ta = textArea(text, { rows: 16, readonly: true, class: 'tk-input tg-textarea tg-mono', 'aria-label': 'Percorsi come testo' });
  const copy = el('button', { type: 'button', class: 'tk-btn tk-btn--primary' }, icon('check'), el('span', { text: 'Copia' }));
  copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(ta.value); toast('Copiato'); }
    catch (e) { ta.select(); toast('Seleziona il testo e copialo a mano'); }
  });
  return el('section', { class: 'tk-card block tg-form' },
    el('p', { class: 'tg-sub', text: 'Tutti i Path, gli esercizi e i task in formato testo: puoi tenerne una copia, modificarli e reimportarli, o incollarli in chat per farti suggerire come migliorarli. I collegamenti a esercizi del tool e tablature non compaiono nel testo.' }),
    ta, el('div', { class: 'tg-actions' }, copy));
}
