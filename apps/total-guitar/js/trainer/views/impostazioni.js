/**
 * Impostazioni generali: notazione, volume, tasti del manico, orientamento, microfono, database.
 */
import { el, icon, ctl, chips, seg } from '../ui.js';
import { setVolume, playNote, unlock } from '../audio.js';
import { MAX_FRETS, DEFAULT_FRETS, APP_VERSION } from '../config.js';
import * as store from '../store.js';

export function render(ctx) {
  ctx.setTitle('Impostazioni');
  const s = store.settings();
  const set = patch => store.setSettings(patch);
  const vol = el('input', { type: 'range', min: 0, max: 100, step: 5, value: Math.round((s.volume ?? 0.8) * 100), class: 'vol-slider', 'aria-label': 'Volume' });
  const volOut = el('output', { class: 'vol-out', text: vol.value + '%' });
  vol.addEventListener('input', () => { volOut.textContent = vol.value + '%'; setVolume(vol.value / 100); });
  vol.addEventListener('change', () => { set({ volume: vol.value / 100 }); unlock(); playNote(57); });
  const fretOpts = [];
  for (let f = DEFAULT_FRETS; f <= MAX_FRETS; f++) fretOpts.push([f, '0–' + f]);

  ctx.view.appendChild(el('section', { class: 'tk-card block setup-controls' },
    ctl('Notazione', seg('Notazione', [['anglo', 'C D E (anglosassone)'], ['it', 'Do Re Mi (italiana)']], s.notation, v => set({ notation: v }))),
    ctl('Volume dei suoni', el('div', { class: 'range-row' }, icon('sound'), vol, volOut), 'Vale per note, intervalli, accordi e metronomo.'),
    ctl('Tasti del manico', chips('Tasti', fretOpts, s.frets, v => set({ frets: v })), 'Quanti tasti mostrare di solito (di base 0–12, al massimo 15).'),
    ctl('Manico sul telefono', seg('Orientamento', [['auto', 'Automatico'], ['vertical', 'Verticale'], ['horizontal', 'Orizzontale (scorre)']], s.neck || 'auto', v => set({ neck: v })),
      'Automatico: verticale sugli schermi stretti, così le caselle restano grandi. Orizzontale: come una tablatura, si scorre di lato.'),
    ctl('Sensibilità del microfono', seg('Soglia', [['bassa', 'Alta'], ['media', 'Media'], ['alta', 'Bassa']], s.micGate || 'media', v => set({ micGate: v })),
      'Se il microfono non sente la chitarra scegli «Alta»; se reagisce ai rumori scegli «Bassa».'),
    el('a', { class: 'tk-btn tk-btn--tint', href: '#/microfono' }, icon('mic'), el('span', { text: 'Prova il microfono' }))));

  const sy = store.sync;
  const status = store.isLocalOnly() ? 'Prova in locale: i dati restano in questo browser.'
    : sy.dbMissing ? 'Il database non è ancora pronto: i dati restano su questo dispositivo.'
    : sy.status === 'ok' ? 'Dati salvati su Supabase.'
    : sy.pending ? `${sy.pending} modifiche in attesa di invio.` : 'Collegamento a Supabase in corso…';
  ctx.view.appendChild(el('section', { class: 'tk-card block' },
    el('h3', { class: 'block-title', text: 'Dati' }),
    el('p', { class: 'sync-line' }, icon('check'), el('span', { text: status })),
    sy.dbMissing ? el('a', { class: 'tk-btn tk-btn--primary', href: '#/database', text: 'Come preparare il database' }) : null,
    el('p', { class: 'muted small', text: 'Guitar Trainer ' + APP_VERSION + ' · il login è quello della Toolbox.' })));
}
