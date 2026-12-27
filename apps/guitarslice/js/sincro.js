/* GuitarSlice — pannello di sincronizzazione: si segna l'inizio delle battute mentre il video suona,
   poi si correggono i punti. */
import { conPunto, senzaPunto, spostaTutti, nomePassaggio, istante } from './sync.js';
import { h, tasto, conferma } from './ui.js';

/** ctx: { passaggi, punti, ora(), vai(ms), cambiati(punti), fine() } */
export function creaSincro(dove, ctx) {
  const { passaggi } = ctx;
  let punti = ctx.punti;
  const puntoDi = p => punti.find(x => x.b === p.b && x.o === p.o);
  const scelta = h('select', { class: 'tk-input', id: 'sincro-battuta', 'aria-label': 'Battuta da segnare' },
    passaggi.map((p, i) => h('option', { value: i }, nomePassaggio(p))));
  const segnaTasto = h('button', { type: 'button', class: 'tk-btn tk-btn--primary', id: 'sincro-segna', onclick: () => segna() });
  const elenco = h('ul', { class: 'punti' });
  const scrivi = () => { segnaTasto.textContent = `Segna ${nomePassaggio(passaggi[+scelta.value]).toLowerCase()}`; };
  scelta.addEventListener('change', scrivi);

  function cambia(nuovi) { punti = nuovi; ctx.cambiati(punti); disegna(); }

  let ultimo = null;
  function segna() {
    const i = +scelta.value;
    ultimo = passaggi[i];
    cambia(conPunto(punti, ultimo, ctx.ora()));
    scelta.value = Math.min(passaggi.length - 1, i + 1);
    scrivi();
  }
  function annullaUltimo() {
    if (!ultimo) return;
    const p = ultimo;
    ultimo = null;
    scelta.value = passaggi.indexOf(p);
    cambia(senzaPunto(punti, p));
    scrivi();
  }

  const passo = (testo, etichetta, azione) => h('button', { type: 'button', class: 'ms', 'aria-label': etichetta, onclick: azione }, testo);

  function disegna() {
    const righe = passaggi.filter(puntoDi).map(p => {
      const x = puntoDi(p), nome = nomePassaggio(p);
      return h('li', { class: 'punto' },
        h('button', { type: 'button', class: 'punto-vai', title: 'Porta il video qui', onclick: () => { ctx.vai(x.ms); scelta.value = passaggi.indexOf(p); scrivi(); } },
          h('span', {}, nome), h('b', {}, istante(x.ms))),
        h('div', { class: 'punto-tasti' },
          passo('−0,1', `${nome}: 100 millisecondi prima`, () => cambia(conPunto(punti, p, x.ms - 100))),
          passo('+0,1', `${nome}: 100 millisecondi dopo`, () => cambia(conPunto(punti, p, x.ms + 100))),
          passo('Qui', `${nome}: sposta all’istante del video`, () => cambia(conPunto(punti, p, ctx.ora()))),
          tasto('chiudi', 'Elimina il punto di ' + nome, { onclick: () => cambia(senzaPunto(punti, p)) })));
    });
    elenco.replaceChildren(...(righe.length ? righe : [h('li', { class: 'aiuto' }, 'Ancora nessun punto.')]));
    for (const opzione of scelta.options) {
      const p = passaggi[+opzione.value];
      opzione.textContent = (puntoDi(p) ? '✓ ' : '') + nomePassaggio(p);
    }
  }

  dove.replaceChildren(
    h('p', { class: 'aiuto' }, 'Avvia il video e premi il pulsante grande all’inizio della battuta indicata. Bastano pochi punti: l’inizio e, se il tempo si discosta, qualche altro più avanti. Per scegliere una battuta puoi toccarla sullo spartito.'),
    h('div', { class: 'sincro-segna' }, scelta, segnaTasto,
      h('button', { type: 'button', class: 'tk-btn', id: 'sincro-annulla', onclick: annullaUltimo }, 'Annulla l’ultimo')),
    h('h3', { class: 'tk-label' }, 'Punti'),
    elenco,
    h('h3', { class: 'tk-label' }, 'Sposta tutti i punti'),
    h('div', { class: 'tutti' }, [-500, -100, -10, 10, 100, 500].map(q =>
      passo((q > 0 ? '+' : '−') + String(Math.abs(q) / 1000).replace('.', ','), `Sposta tutti di ${q} millisecondi`, () => cambia(spostaTutti(punti, q))))),
    h('button', { type: 'button', class: 'tk-btn tk-btn--danger', onclick: async () => {
      if (punti.length && await conferma('Cancellare tutti i punti?', 'La sincronizzazione riparte da capo.', 'Cancella')) cambia([]);
    } }, 'Cancella tutti'),
    h('button', { type: 'button', class: 'tk-btn tk-btn--primary', id: 'sincro-fine', onclick: () => ctx.fine() }, 'Fine'));
  // parte dalla prima battuta ancora senza punto dopo l'ultimo segnato
  const fatti = passaggi.map((p, i) => puntoDi(p) ? i : -1);
  scelta.value = Math.min(passaggi.length - 1, Math.max(...fatti) + 1);
  disegna();
  scrivi();

  return {
    segna,
    /** Battuta toccata sullo spartito: si sceglie il passaggio più vicino a quello già scelto. */
    scegli(b) {
      const i = +scelta.value;
      const tra = passaggi.map((p, n) => p.b === b ? n : -1).filter(n => n >= 0);
      if (!tra.length) return;
      scelta.value = tra.reduce((x, y) => Math.abs(y - i) < Math.abs(x - i) ? y : x);
      scrivi();
    },
  };
}
