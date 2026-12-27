/* GuitarSlice — salva da solo impostazioni e note del brano aperto (un attimo dopo l'ultima modifica,
   e subito quando si esce o si passa ad altro). */
import { salvaImpostazioni } from './dati.js';
import { avviso } from './ui.js';

export function creaMemoria(id, leggi) {
  let timer = null, sporca = false, avvisato = false, coda = Promise.resolve();
  function salva() {
    clearTimeout(timer);
    if (!sporca) return coda;
    sporca = false;
    const { dati, note } = structuredClone(leggi());
    coda = coda.then(() => salvaImpostazioni(id, dati, note)).then(() => { avvisato = false; }, e => {
      sporca = true;
      if (!avvisato) { avvisato = true; avviso('Impostazioni del brano non salvate: ' + e.message, true); }
    });
    return coda;
  }
  return {
    segna() { sporca = true; clearTimeout(timer); timer = setTimeout(salva, 1000); },
    salva,
  };
}
