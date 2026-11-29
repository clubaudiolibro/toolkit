/**
 * Database — istruzioni per preparare le tabelle su Supabase (una volta sola).
 */
import { el } from '../ui.js';
import * as store from '../store.js';

export function render(ctx) {
  ctx.setTitle('Database');
  ctx.setBack('#/impostazioni');
  ctx.view.appendChild(el('section', { class: 'tk-card block prose' },
    el('h2', { text: 'Preparare il database (una volta sola)' }),
    el('p', { text: 'Finché il database non è pronto le sessioni restano solo su questo dispositivo. Dopo vengono inviate da sole.' }),
    el('ol', {},
      el('li', { html: 'Dal PC apri <strong>supabase.com</strong>, entra nel progetto della Toolbox e scegli <strong>SQL Editor</strong> nel menu a sinistra.' }),
      el('li', { html: 'Premi <strong>New query</strong>.' }),
      el('li', { html: 'Apri il file <a href="https://github.com/clubaudiolibro/toolkit/blob/main/supabase/guitar-trainer.sql" target="_blank" rel="noopener">supabase/guitar-trainer.sql</a> e copialo tutto (icona «Copy raw file» in alto a destra).' }),
      el('li', { html: 'Incollalo nella query vuota e premi <strong>Run</strong>: in fondo devono comparire 2 righe con <code>true</code>.' }),
      el('li', { text: 'Torna qui e premi «Controlla di nuovo».' })),
    el('button', {
      class: 'tk-btn tk-btn--primary btn-block', type: 'button', text: 'Controlla di nuovo',
      on: { click: async () => { await store.syncNow(true); ctx.go('#/impostazioni'); } },
    })));
}
