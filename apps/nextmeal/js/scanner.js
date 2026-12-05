/**
 * scanner.js — lettura del codice a barre con la fotocamera del telefono.
 *
 * Usa il lettore del browser (BarcodeDetector, presente su Chrome per Android); dove manca
 * (es. iPhone) carica la stessa interfaccia da barcode-detector (ZXing in WebAssembly, licenza MIT)
 * dal CDN jsDelivr, con la versione bloccata nell'indirizzo. Si può sempre scrivere il codice a mano.
 */
import { el, customSheet, sheetHead } from './ui.js';

const PONYFILL = 'https://cdn.jsdelivr.net/npm/barcode-detector@3.2.5/dist/es/ponyfill.js';
const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];

let detectorPromise = null;
async function getDetector() {
  if (!detectorPromise) {
    detectorPromise = (async () => {
      if ('BarcodeDetector' in window) {
        try {
          const supported = await window.BarcodeDetector.getSupportedFormats();
          const formats = FORMATS.filter(f => supported.includes(f));
          if (formats.length) return new window.BarcodeDetector({ formats });
        } catch (e) { /* si usa la libreria */ }
      }
      const mod = await import(PONYFILL);
      return new mod.BarcodeDetector({ formats: FORMATS });
    })().catch(e => { detectorPromise = null; throw e; });
  }
  return detectorPromise;
}

/**
 * Apre il lettore. Restituisce il codice letto (o scritto a mano) oppure null se si chiude.
 */
export function scanBarcode() {
  let stream = null;
  let timer = null;
  let stopped = false;
  const stop = () => {
    stopped = true;
    clearTimeout(timer);
    if (stream) stream.getTracks().forEach(t => t.stop());
    stream = null;
  };

  return customSheet((sheet, close) => {
    const finish = v => { stop(); close(v); };
    const video = el('video', { class: 'scan-video', playsinline: true, muted: true, autoplay: true, 'aria-label': 'Inquadratura della fotocamera' });
    video.muted = true;
    video.setAttribute('playsinline', '');
    const status = el('p', { class: 'scan-status', text: 'Avvio la fotocamera…' });
    const manual = el('input', { class: 'tk-input', type: 'text', inputmode: 'numeric', autocomplete: 'off', placeholder: 'Es. 8001234567890', 'aria-label': 'Codice a barre' });
    const manualForm = el('form', { class: 'scan-manual', on: { submit: e => {
      e.preventDefault();
      const v = manual.value.replace(/\D/g, '');
      if (v.length >= 6) finish(v); else { manual.focus(); status.textContent = 'Il codice a barre ha almeno 8 cifre.'; }
    } } },
      el('label', { class: 'field-label', text: 'Oppure scrivi il codice' }),
      el('div', { class: 'inline' }, manual, el('button', { type: 'submit', class: 'tk-btn', text: 'Cerca' })));

    sheet.add(
      sheetHead('Codice a barre', () => finish(null)),
      el('div', { class: 'scan-frame' }, video, el('div', { class: 'scan-target', 'aria-hidden': 'true' })),
      status,
      manualForm);

    // la chiusura con il tocco fuori o con Esc ferma comunque la fotocamera
    const obs = new MutationObserver(() => { if (!sheet.isConnected && !stopped) { stop(); obs.disconnect(); } });
    setTimeout(() => obs.observe(document.body, { childList: true }), 0);

    (async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        status.textContent = 'Questo browser non permette di usare la fotocamera: scrivi il codice qui sotto.';
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      } catch (e) {
        status.textContent = e && e.name === 'NotAllowedError'
          ? 'Accesso alla fotocamera negato: consentilo nelle impostazioni del browser, oppure scrivi il codice qui sotto.'
          : 'Fotocamera non disponibile: scrivi il codice qui sotto.';
        return;
      }
      if (stopped) { stop(); return; }
      video.srcObject = stream;
      try { await video.play(); } catch (e) { /* parte comunque con autoplay */ }
      let detector;
      try { detector = await getDetector(); }
      catch (e) { status.textContent = 'Non riesco a caricare il lettore di codici: scrivi il codice qui sotto.'; return; }
      status.textContent = 'Inquadra il codice a barre del prodotto.';
      const tick = async () => {
        if (stopped) return;
        try {
          if (video.readyState >= 2) {
            const found = await detector.detect(video);
            const code = found && found[0] && String(found[0].rawValue || '').replace(/\D/g, '');
            if (code && code.length >= 6) { finish(code); return; }
          }
        } catch (e) { /* fotogramma non leggibile: si riprova */ }
        timer = setTimeout(tick, 250);
      };
      tick();
    })();
  }, { tall: true }).then(v => { stop(); return typeof v === 'string' ? v : null; });
}

