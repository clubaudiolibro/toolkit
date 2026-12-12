/**
 * setup.js — come preparare il database di Total Guitar (#/tg-database).
 */
import { data, load } from '../data.js';
import { el, icon, toast } from '../tg-ui.js';

const SQL_URL = 'https://github.com/clubaudiolibro/toolkit/blob/main/supabase/total-guitar.sql';

export async function render(ctx) {
  const view = ctx.view;
  ctx.setBack('#/percorsi');
  ctx.setTitle('Database');
  const steps = [
    ['Apri lo script', el('span', {}, el('span', { text: 'Dal PC apri ' }), el('a', { href: SQL_URL, target: '_blank', rel: 'noopener', text: 'supabase/total-guitar.sql' }), el('span', { text: ' su GitHub e copia tutto il testo (pulsante «Copy raw file» in alto a destra).' }))],
    ['Apri Supabase', el('span', { text: 'Nel pannello di Supabase del tuo progetto vai su SQL Editor → New query.' })],
    ['Incolla ed esegui', el('span', { text: 'Incolla lo script e premi Run. In fondo deve comparire un elenco di 6 tabelle, tutte con rowsecurity = true.' })],
    ['Torna qui', el('span', { text: 'Premi «Controlla di nuovo» qui sotto.' })],
  ];
  const ol = el('ol', { class: 'tg-steps' });
  for (const [t, body] of steps) ol.appendChild(el('li', {}, el('strong', { text: t }), body));
  const btn = el('button', { type: 'button', class: 'tk-btn tk-btn--primary' }, icon('repeat'), el('span', { text: 'Controlla di nuovo' }));
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    try { await load(true); } catch (e) { /* mostrato sotto */ }
    btn.disabled = false;
    if (data.loaded && !data.dbMissing) { toast('Database pronto'); ctx.go('#/percorsi'); }
    else toast('Il database non è ancora pronto' + (data.found ? ` (versione ${data.found})` : ''), 4500);
  });
  view.appendChild(el('section', { class: 'tk-card block' },
    el('h2', { text: 'Preparare il database di Total Guitar' }),
    el('p', { text: 'Si fa una volta sola. Lo script crea le tabelle di Total Guitar (iniziano con totalguitar_): tablature, tag e storico di Guitar Trainer non vengono toccati. Se trova le tabelle della versione precedente (obiettivi e catalogo) le cancella, come deciso. Rilanciarlo dopo non cancella nulla.' }),
    ol, el('div', { class: 'tg-actions tg-actions--start' }, btn)));
}
