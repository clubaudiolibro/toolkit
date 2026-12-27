/* GuitarSlice — salvataggio automatico (un attimo dopo l'ultima modifica, e subito quando si esce
   o si passa ad altro): impostazioni e note del brano, punti di sincronizzazione. */
import { avviso } from './ui.js';

export function creaMemoria(leggi, scrivi, errore = 'Impostazioni del brano non salvate') {
  let timer = null, sporca = false, avvisato = false, coda = Promise.resolve();
  function salva() {
    clearTimeout(timer);
    if (!sporca) return coda;
    sporca = false;
    const copia = structuredClone(leggi());
    coda = coda.then(() => scrivi(copia)).then(() => { avvisato = false; }, e => {
      sporca = true;
      if (!avvisato) { avvisato = true; avviso(errore + ': ' + e.message, true); }
    });
    return coda;
  }
  return {
    segna() { sporca = true; clearTimeout(timer); timer = setTimeout(salva, 1000); },
    salva,
  };
}
