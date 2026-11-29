/**
 * Prova del microfono — mostra la nota rilevata come un accordatore (nota, Hz, scarto in cent, livello).
 */
import { el, icon, seg, inline } from '../ui.js';
import { startMic, micErrorText, micSupported } from '../mic.js';
import { freqToMidi, centsOff } from '../engine/pitch.js';
import { midiToName } from '../engine/theory.js';
import { fmtNote } from './common.js';
import * as store from '../store.js';

export function render(ctx) {
  ctx.setTitle('Prova del microfono');
  ctx.setBack(ctx.params[0] ? '#/' + ctx.params[0] : '#/impostazioni');
  ctx.keepAwake();
  const view = ctx.view;
  const note = el('div', { class: 'tuner-note', text: '–' });
  const octave = el('span', { class: 'tuner-oct' });
  const hz = el('div', { class: 'tuner-hz', text: ' ' });
  const needle = el('span', { class: 'tuner-needle' });
  const meter = el('div', { class: 'tuner-meter', 'aria-hidden': 'true' }, el('span', { class: 'tuner-zero' }), needle);
  const cents = el('div', { class: 'tuner-cents', text: ' ' });
  const level = el('span', { class: 'level-bar' });
  const status = el('p', { class: 'tuner-status', 'aria-live': 'polite', text: 'Premi «Avvia» e concedi il permesso del microfono.' });
  const btn = el('button', { type: 'button', class: 'tk-btn tk-btn--primary btn-block' }, icon('mic'), el('span', { text: 'Avvia' }));
  const gate = seg('Sensibilità', [['bassa', 'Alta'], ['media', 'Media'], ['alta', 'Bassa']], store.settings().micGate || 'media', v => { store.setSettings({ micGate: v }); if (mic) mic.setGate(v); });
  let mic = null;
  ctx.onLeave(() => { if (mic) mic.stop(); });

  view.appendChild(el('section', { class: 'tk-card block tuner' },
    el('div', { class: 'tuner-display' }, el('div', { class: 'tuner-name' }, note, octave), hz),
    meter, cents,
    el('div', { class: 'level' }, el('span', { class: 'level-label', text: 'Livello' }), el('span', { class: 'level-track' }, level)),
    status, btn,
    el('div', { class: 'ctl' }, el('span', { class: 'ctl-label', text: 'Sensibilità' }), gate)));
  view.appendChild(el('section', { class: 'tk-card block prose' },
    el('h3', { class: 'block-title', text: 'Come funziona' }),
    el('p', { text: 'Suona una corda alla volta: la nota compare qui sopra. Nell\'esercizio una nota vale quando è stabile per circa 150 millesimi di secondo ed entro ±50 cent da quella attesa (nota e ottava giuste). La corda non si può riconoscere dal suono.' }),
    el('h3', { class: 'block-title', text: 'Permesso del microfono su Chrome (Android)' }),
    el('ol', {},
      el('li', {}, inline('Alla prima richiesta tocca **Consenti** (o «Consenti mentre usi l\'app»).')),
      el('li', {}, inline('Se avevi negato: tocca il **lucchetto** (o l\'icona delle impostazioni) a sinistra dell\'indirizzo → **Autorizzazioni** → **Microfono** → **Consenti**, poi ricarica la pagina.')),
      el('li', {}, inline('Se non compare: Impostazioni di Android → App → **Chrome** → Autorizzazioni → **Microfono** → Consenti.')),
      el('li', {}, inline('Con l\'app installata sulla schermata Home vale lo stesso: il permesso è quello di Chrome per questo sito.')))));

  btn.addEventListener('click', async () => {
    if (mic) { mic.stop(); mic = null; paintBtn(); status.textContent = 'Microfono spento.'; return; }
    if (!micSupported()) { status.textContent = micErrorText('unsupported'); return; }
    status.textContent = 'Attendo il permesso…';
    try {
      mic = await startMic(onFrame, { gate: store.settings().micGate || 'media' });
      status.textContent = 'In ascolto: suona una nota.';
    } catch (e) { status.textContent = micErrorText(e.reason).replace(': continuo con le risposte a tocco', ''); mic = null; }
    paintBtn();
  });
  function paintBtn() { btn.textContent = ''; btn.append(icon(mic ? 'stop' : 'mic'), el('span', { text: mic ? 'Ferma' : 'Avvia' })); }

  function onFrame(res, t, lv) {
    level.style.width = Math.min(100, Math.round(lv * 400)) + '%';
    if (!res) { note.classList.add('is-idle'); cents.textContent = ' '; return; }
    note.classList.remove('is-idle');
    const m = Math.round(freqToMidi(res.freq));
    const name = midiToName(m);
    note.textContent = fmtNote(name.replace(/-?\d+$/, ''));
    octave.textContent = name.match(/-?\d+$/)[0];
    hz.textContent = res.freq.toFixed(1) + ' Hz';
    const c = Math.round(centsOff(res.freq, m));
    needle.style.left = (50 + c) + '%';
    needle.classList.toggle('is-ok', Math.abs(c) <= 10);
    cents.textContent = (c > 0 ? '+' : '') + c + ' cent' + (Math.abs(c) <= 10 ? ' · intonata' : c > 0 ? ' · crescente' : ' · calante');
  }
}
