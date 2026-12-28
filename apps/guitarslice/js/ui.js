/* GuitarSlice — piccoli mattoni dell'interfaccia: elementi, icone, finestre, menu, avvisi. */

export const $ = (sel, root = document) => root.querySelector(sel);

/** h('button', {class:'x', onclick}, figli…) */
export function h(tag, attr = {}, ...figli) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attr || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'class') n.className = v;
    else if (k === 'html') n.innerHTML = v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  n.append(...figli.flat().filter(f => f != null && f !== false));
  return n;
}

/* Icone disegnate per GuitarSlice: tratto di 2 px, terminali tondi */
const I = {
  indietro: '<path d="M15 5l-7 7 7 7"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>',
  pausa: '<path d="M8 5v14M16 5v14" stroke-width="3.2"/>',
  inizio: '<path d="M6 5v14M18 6l-8 6 8 6z"/>',
  meno: '<path d="M5 12h14"/>',
  piu: '<path d="M12 5v14M5 12h14"/>',
  volume: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  muto: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4zM16 9.5l5 5M21 9.5l-5 5"/>',
  cuffie: '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3.5" y="13.5" width="4.5" height="6.5" rx="2"/><rect x="16" y="13.5" width="4.5" height="6.5" rx="2"/>',
  spartito: '<rect x="4.5" y="3" width="15" height="18" rx="3"/><circle cx="10" cy="15.5" r="2"/><path d="M12 15.5V7.5l3.5 1.5"/>',
  pieno: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  ridotto: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
  impostazioni: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/>',
  stella: '<path d="M12 4l2.4 5 5.4.7-4 3.8 1 5.4-4.8-2.7-4.8 2.7 1-5.4-4-3.8 5.4-.7z"/>',
  stellaPiena: '<path d="M12 4l2.4 5 5.4.7-4 3.8 1 5.4-4.8-2.7-4.8 2.7 1-5.4-4-3.8 5.4-.7z" fill="currentColor"/>',
  cartella: '<path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>',
  nuovaCartella: '<path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2zM12 11.5v5M9.5 14h5"/>',
  brano: '<path d="M9 17.5V5.5l10-2v12"/><circle cx="6.5" cy="17.5" r="2.5"/><circle cx="16.5" cy="15.5" r="2.5"/>',
  carica: '<path d="M12 16V4M7 9l5-5 5 5M4 16v2.5a1.5 1.5 0 0 0 1.5 1.5h13a1.5 1.5 0 0 0 1.5-1.5V16"/>',
  cerca: '<circle cx="11" cy="11" r="6"/><path d="M15.5 15.5L20 20"/>',
  altro: '<path d="M12 5.5v.1M12 12v.1M12 18.5v.1" stroke-width="3.2"/>',
  chiudi: '<path d="M6 6l12 12M18 6L6 18"/>',
  freccia: '<path d="M9 6l6 6-6 6"/>',
  recenti: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4.5l3 2"/>',
  libri: '<path d="M5 4.5v15M9.5 4.5v15M14 5.5l4.5 13.5"/>',
  albero: '<rect x="3.5" y="5" width="17" height="14" rx="3"/><path d="M9.5 5v14"/>',
  loop: '<path d="M17 4l3 3-3 3M20 7H8a4 4 0 0 0-4 4v1M7 20l-3-3 3-3M4 17h12a4 4 0 0 0 4-4v-1"/>',
  metronomo: '<path d="M9 4h6l3 16H6zM12 15l6-9M7.2 15h9.6"/>',
  conto: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9.5V13h3M9.5 2.5h5"/>',
  progressiva: '<path d="M4 20v-4M10 20v-7M16 20v-10M4 10l6-4 3 2 7-5M20 3h-4M20 3v4"/>',
  parte: '<path d="M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1z"/>',
  scarica: '<path d="M12 4v11m-5-4.500 5 4.500 5-4.500M5 19.500h14"/>',
  sorgente: '<rect x="3" y="5.5" width="18" height="13" rx="3.5"/><path d="M10.5 9.5v5l4.5-2.500z"/>',
  misura: '<path d="M6 6l12 12M6 6v6M6 6h6M18 18v-6M18 18h-6"/>',
  riduci: '<path d="M6 15h12"/>',
  mixer: '<path d="M6 4v9M6 17v3M12 4v3M12 11v9M18 4v11M18 19v1"/><circle cx="6" cy="15" r="2"/><circle cx="12" cy="9" r="2"/><circle cx="18" cy="17" r="2"/>',
};
export const icona = nome => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[nome]}</svg>`;
/** Pulsante tondo con sola icona (44 px). */
export const tasto = (nome, etichetta, attr = {}) =>
  h('button', { type: 'button', class: 'tondo', title: etichetta, 'aria-label': etichetta, html: icona(nome), ...attr });

/* ---------- avvisi brevi ---------- */
let timer = null;
export function avviso(testo, errore = false) {
  const n = $('#avviso');
  n.textContent = testo;
  n.classList.toggle('errore', errore);
  n.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => { n.hidden = true; }, errore ? 7000 : 3500);
}

/* ---------- finestre ---------- */
/** Apre una finestra; risolve con il valore dato a chiudi(), oppure null se annullata. */
export function finestra(titolo, costruisci) {
  return new Promise(ok => {
    let risposta = null;
    const chiudi = v => { risposta = v; d.close(); };
    const corpo = h('form', { class: 'finestra-corpo', onsubmit: e => e.preventDefault() });
    const d = h('dialog', { class: 'finestra', onclose: () => { d.remove(); ok(risposta); } },
      h('h2', {}, titolo), corpo);
    costruisci(corpo, chiudi);
    document.body.append(d);
    d.showModal();
    const primo = corpo.querySelector('input:not([type=radio]), select, textarea');
    if (primo) primo.focus();
  });
}
const piede = (...tasti) => h('div', { class: 'finestra-piede' }, tasti);

export const conferma = (titolo, testo, azione = 'Elimina', pericolo = true) => finestra(titolo, (c, chiudi) => {
  c.append(h('p', {}, testo), piede(
    h('button', { type: 'button', class: 'tk-btn', onclick: () => chiudi(false) }, 'Annulla'),
    h('button', { type: 'submit', class: 'tk-btn ' + (pericolo ? 'tk-btn--danger' : 'tk-btn--primary'), onclick: () => chiudi(true) }, azione)));
});

/** campi: [{nome, etichetta, valore, obbligatorio}] → oggetto con i valori, oppure null */
export const modulo = (titolo, campi, azione = 'Salva') => finestra(titolo, (c, chiudi) => {
  const inputs = campi.map(f => h('input', { class: 'tk-input', id: 'f-' + f.nome, value: f.valore || '', autocomplete: 'off', maxlength: 200 }));
  campi.forEach((f, i) => c.append(h('div', { class: 'tk-field' }, h('label', { for: 'f-' + f.nome }, f.etichetta), inputs[i])));
  c.append(piede(
    h('button', { type: 'button', class: 'tk-btn', onclick: () => chiudi(null) }, 'Annulla'),
    h('button', { type: 'submit', class: 'tk-btn tk-btn--primary', onclick: () => {
      const v = {};
      for (let i = 0; i < campi.length; i++) {
        v[campi[i].nome] = inputs[i].value.trim();
        if (campi[i].obbligatorio && !v[campi[i].nome]) { inputs[i].focus(); return; }
      }
      chiudi(v);
    } }, azione)));
});

/** voci: [{valore, etichetta, livello, icona}] → valore scelto, oppure undefined */
export const scelta = async (titolo, voci, testo) => {
  const r = await finestra(titolo, (c, chiudi) => {
    if (testo) c.append(h('p', {}, testo));
    c.append(h('div', { class: 'scelte' }, voci.map(v =>
      h('button', { type: 'button', class: 'scelta' + (v.pericolo ? ' pericolo' : ''), style: `--livello:${v.livello || 0}`, onclick: () => chiudi({ v: v.valore }) },
        h('span', { html: icona(v.icona || 'cartella') }), h('span', {}, v.etichetta)))));
    c.append(piede(h('button', { type: 'button', class: 'tk-btn', onclick: () => chiudi(null) }, 'Annulla')));
  });
  return r ? r.v : undefined;
};

/** Menu «⋯»: voci [{etichetta, azione, pericolo}] */
export function menu(voci, titolo) {
  return scelta(titolo, voci.map((v, i) => ({ valore: i, etichetta: v.etichetta, icona: v.icona, pericolo: v.pericolo })))
    .then(i => i === undefined ? null : voci[i].azione());
}
