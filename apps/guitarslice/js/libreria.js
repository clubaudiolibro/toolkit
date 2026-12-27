/* GuitarSlice — schermata libreria: albero delle cartelle, brani, ricerca, caricamento, spostamenti. */
import * as dati from './dati.js';
import * as B from './brani.js';
import { leggiSpartito } from './spartito.js';
import { menuParte, sostituisciFile, battute } from './azioni.js';
import { scarica } from './esporta.js';
import { nomeFile } from './pdf.js';
import { $, h, icona, tasto, avviso, conferma, modulo, menu, scelta, finestra } from './ui.js';

const APERTE_KEY = 'guitarslice.aperte', LATO_KEY = 'guitarslice.lato';
const leggi = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
const scrivi = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

let lib = null;                       // { cartelle, tablature, parti, daControllare }
let vista = { tipo: 'tutti' };        // tutti | cartella(id) | preferiti | recenti | parti
let testo = '';
const aperte = new Set(leggi(APERTE_KEY, []));
const conMouse = window.matchMedia('(pointer: fine)').matches;

export function avvia() {
  const lato = $('#lato');
  $('#btn-lato').innerHTML = icona('albero');
  const chiuso = leggi(LATO_KEY, window.innerWidth < 800);
  $('#libreria').classList.toggle('senza-lato', chiuso);
  $('#btn-lato').setAttribute('aria-expanded', String(!chiuso));
  $('#btn-lato').addEventListener('click', () => {
    const c = $('#libreria').classList.toggle('senza-lato');
    $('#btn-lato').setAttribute('aria-expanded', String(!c));
    scrivi(LATO_KEY, c);
  });
  $('#cerca').addEventListener('input', e => { testo = e.target.value.trim(); disegnaElenco(); });
  $('#cerca-form').addEventListener('submit', e => e.preventDefault());

  $('#file').addEventListener('change', e => { const f = [...e.target.files]; e.target.value = ''; carica(f, cartellaCorrente()); });
  $('#btn-carica').addEventListener('click', () => $('#file').click());
  $('#btn-cartella').addEventListener('click', () => nuovaCartella(cartellaCorrente()));
  $('#file-nuovo').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f && daSostituire) sostituisci(daSostituire, f); });

  // file trascinati dal computer: ovunque nella libreria; sopra una cartella finiscono lì
  const zona = $('#libreria');
  zona.addEventListener('dragover', e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); zona.classList.add('trascina'); } });
  zona.addEventListener('dragleave', e => { if (!zona.contains(e.relatedTarget)) zona.classList.remove('trascina'); });
  zona.addEventListener('drop', e => {
    zona.classList.remove('trascina');
    if (!e.dataTransfer.files.length) return;
    e.preventDefault();
    carica([...e.dataTransfer.files], cartellaCorrente());
  });
  lato.addEventListener('dragover', e => e.preventDefault());
}

const cartellaCorrente = () => vista.tipo === 'cartella' ? vista.id : null;

/** Mostra la vista richiesta dall'indirizzo, rileggendo i dati. */
export async function mostra(v) {
  vista = v;
  if (lib) disegna();                               // subito con ciò che si ha
  else stato('Apro la libreria…');
  try {
    lib = await dati.leggiLibreria();
    disegna();
  } catch (e) {
    if (lib) avviso(e.message, true); else stato(e.message, true);
  }
}

function stato(messaggio, riprova) {
  $('#elenco').replaceChildren(h('div', { class: 'vuoto' }, h('p', {}, messaggio),
    riprova && h('button', { type: 'button', class: 'tk-btn tk-btn--primary', onclick: () => mostra(vista) }, 'Riprova')));
}

async function aggiorna() { lib = await dati.leggiLibreria(); disegna(); }

/** Esegue una modifica, ricarica e segnala gli errori. */
async function fai(azione, messaggio) {
  try {
    await azione();
    await aggiorna();
    if (messaggio) avviso(messaggio);
  } catch (e) {
    avviso(e.message, true);
    aggiorna().catch(() => {});
  }
}

function disegna() {
  if (vista.tipo === 'cartella' && !lib.cartelle.some(c => c.id === vista.id)) vista = { tipo: 'tutti' };
  disegnaAlbero();
  disegnaElenco();
}

/* ---------- colonna di sinistra ---------- */
function voce(nome, ico, attivo, href, extra) {
  return h('a', { class: 'voce', href, 'aria-current': attivo ? 'page' : null, ...extra },
    h('span', { html: icona(ico) }), h('span', { class: 'voce-nome' }, nome));
}

function disegnaAlbero() {
  const lato = $('#lato');
  const sezioni = h('nav', { class: 'sezioni', 'aria-label': 'Sezioni' },
    voce('Tutti i brani', 'libri', vista.tipo === 'tutti', '#/'),
    voce('Preferiti', 'stella', vista.tipo === 'preferiti', '#/preferiti'),
    voce('Recenti', 'recenti', vista.tipo === 'recenti', '#/recenti'),
    voce('Assoli e parti', 'parte', vista.tipo === 'parti', '#/parti'));

  const figli = padre => B.ordinaCartelle(lib.cartelle.filter(c => (c.padre_id || null) === padre));
  const rami = (padre, livello) => h('ul', {}, figli(padre).map(c => {
    const haFigli = figli(c.id).length > 0, aperta = aperte.has(c.id);
    const link = voce(c.nome, 'cartella', vista.tipo === 'cartella' && vista.id === c.id, '#/cartella/' + c.id);
    rilascio(link, c.id);
    return h('li', {},
      h('div', { class: 'ramo', style: `--livello:${livello}` },
        haFigli ? h('button', { type: 'button', class: 'apri' + (aperta ? ' aperta' : ''), 'aria-expanded': String(aperta), 'aria-label': (aperta ? 'Chiudi ' : 'Apri ') + c.nome, html: icona('freccia'), onclick: () => {
          aperte.has(c.id) ? aperte.delete(c.id) : aperte.add(c.id);
          scrivi(APERTE_KEY, [...aperte]);
          disegnaAlbero();
        } }) : h('span', { class: 'apri' }),
        link),
      haFigli && aperta && rami(c.id, livello + 1));
  }));

  const radice = h('div', { class: 'titolo-lato' }, h('span', { class: 'tk-label' }, 'Cartelle'),
    tasto('nuovaCartella', 'Nuova cartella', { onclick: () => nuovaCartella(null) }));
  rilascio(radice, null);
  lato.replaceChildren(sezioni, radice, rami(null, 0));
}

/* ---------- elenco ---------- */
function disegnaElenco() {
  if (!lib) return;
  if (vista.tipo === 'parti') {
    const trovate = partiOrdinate(testo);
    $('#elenco').replaceChildren(h('div', { class: 'elenco-testa' }, h('div', {}, h('h2', {}, 'Assoli e parti'))),
      trovate.length ? h('ul', { class: 'righe' }, trovate.map(rigaParte))
        : vuoto('parte', testo ? 'Nessuna parte con questo nome, titolo o artista.' : 'Nessuna parte. Apri un brano, crea un loop e premi «Salva come parte».'));
    return;
  }
  let titolo = 'Tutti i brani', brani = lib.tablature, cartelle = [];
  if (testo) {
    titolo = 'Risultati';
    brani = B.ordinaBrani(B.cerca(lib.tablature, testo));
  } else if (vista.tipo === 'preferiti') {
    titolo = 'Preferiti';
    brani = B.ordinaBrani(lib.tablature.filter(t => t.preferito));
  } else if (vista.tipo === 'recenti') {
    titolo = 'Recenti';
    brani = B.recenti(lib.tablature);
  } else if (vista.tipo === 'cartella') {
    titolo = lib.cartelle.find(c => c.id === vista.id).nome;
    cartelle = B.ordinaCartelle(lib.cartelle.filter(c => c.padre_id === vista.id));
    brani = B.ordinaBrani(lib.tablature.filter(t => t.cartella_id === vista.id));
  } else {
    cartelle = B.ordinaCartelle(lib.cartelle.filter(c => !c.padre_id));   // anche con la colonna chiusa si entra nelle cartelle
    brani = B.ordinaBrani(brani);
  }

  const briciole = !testo && vista.tipo === 'cartella' && h('nav', { class: 'briciole', 'aria-label': 'Percorso' },
    h('a', { href: '#/' }, 'Libreria'),
    B.percorso(lib.cartelle, vista.id).slice(0, -1).map(c => h('a', { href: '#/cartella/' + c.id }, c.nome)));
  const testa = h('div', { class: 'elenco-testa' }, h('div', {}, briciole, h('h2', {}, titolo)),
    !testo && vista.tipo === 'cartella' && tasto('altro', 'Azioni sulla cartella', { onclick: () => menuCartella(lib.cartelle.find(c => c.id === vista.id)) }));

  const preferite = !testo && vista.tipo === 'preferiti' ? partiOrdinate('').filter(x => x.parte.preferito) : [];
  const righe = [...cartelle.map(rigaCartella), ...brani.map(rigaBrano), ...preferite.map(rigaParte)];
  let corpo;
  if (righe.length) corpo = h('ul', { class: 'righe' }, righe);
  else {
    const perche = testo ? 'Nessun brano con questo titolo o artista.'
      : vista.tipo === 'preferiti' ? 'Tocca la stella di un brano per trovarlo qui.'
      : vista.tipo === 'recenti' ? 'Qui compaiono i brani che apri.'
      : conMouse ? 'Nessun brano. Trascina qui i file Guitar Pro, oppure premi «Carica».'
      : 'Nessun brano. Premi «Carica» per aggiungere un file Guitar Pro.';
    corpo = vuoto('brano', perche);
  }
  $('#elenco').replaceChildren(testa, corpo);
}

const vuoto = (ico, perche) => h('div', { class: 'vuoto' }, h('span', { class: 'tk-icon-disc', html: icona(ico) }), h('p', {}, perche));

/** Le parti con il loro brano, filtrate per nome, titolo o artista e ordinate per brano e battuta. */
function partiOrdinate(cercato) {
  const brani = new Map(lib.tablature.map(t => [t.id, t]));
  const voci = lib.parti.map(parte => ({ parte, brano: brani.get(parte.tablatura_id) })).filter(x => x.brano);
  const trovate = cercato ? B.cerca(voci.map(x => ({ ...x, titolo: x.parte.nome + ' ' + x.brano.titolo, artista: x.brano.artista })), cercato) : voci;
  return trovate.sort((a, b) => a.brano.titolo.localeCompare(b.brano.titolo, 'it') || a.parte.battuta_inizio - b.parte.battuta_inizio);
}

function rigaParte({ parte, brano }) {
  const controllare = lib.daControllare.has(parte.id);
  return h('li', { class: 'riga' },
    h('a', { class: 'riga-apri', href: `#/brano/${brano.id}/parte/${parte.id}` },
      h('span', { class: 'tk-icon-disc', html: icona('parte') }),
      h('span', { class: 'riga-testo' }, h('strong', {}, parte.nome),
        h('span', {}, [brano.titolo, brano.artista, battute(parte)].filter(Boolean).join(' · '), controllare && h('em', { class: 'da-controllare' }, ' · da controllare')))),
    tasto(parte.preferito ? 'stellaPiena' : 'stella', parte.preferito ? 'Togli dai preferiti' : 'Aggiungi ai preferiti',
      { class: 'tondo' + (parte.preferito ? ' acceso' : ''), 'aria-pressed': String(parte.preferito), onclick: () => fai(() => dati.modificaParte(parte.id, { preferito: !parte.preferito })) }),
    tasto('altro', 'Azioni su ' + parte.nome, { onclick: () => menuParte(parte, {
      tablatura: brano, daControllare: controllare, loop: null,
      cambiata: () => aggiorna(), eliminata: () => aggiorna(),
      controllata: async p => {
        await dati.segnaDaControllare(brano.id, lib.parti.filter(x => x.tablatura_id === brano.id && x.id !== p.id && lib.daControllare.has(x.id)).map(x => x.id));
        await aggiorna();
      },
    }) }));
}

/* ---------- sostituzione del file ---------- */
let daSostituire = null;
async function sostituisci(t, file) {
  try {
    if (await sostituisciFile(t, file, lib.parti.filter(p => p.tablatura_id === t.id))) avviso('File sostituito.');
  } catch (e) { avviso(e.message, true); }
  await aggiorna().catch(() => {});
}

function rigaCartella(c) {
  const n = lib.tablature.filter(t => t.cartella_id === c.id).length;
  const li = h('li', { class: 'riga' },
    h('a', { class: 'riga-apri', href: '#/cartella/' + c.id },
      h('span', { class: 'tk-icon-disc', html: icona('cartella') }),
      h('span', { class: 'riga-testo' }, h('strong', {}, c.nome), h('span', {}, n === 1 ? '1 brano' : n + ' brani'))),
    tasto('altro', 'Azioni su ' + c.nome, { onclick: () => menuCartella(c) }));
  trascinabile(li, 'cartella', c.id);
  rilascio(li, c.id);
  return li;
}

function rigaBrano(t) {
  const dove = (testo || vista.tipo !== 'cartella') && t.cartella_id && B.percorso(lib.cartelle, t.cartella_id).map(c => c.nome).join(' / ');
  const li = h('li', { class: 'riga' },
    h('a', { class: 'riga-apri', href: '#/brano/' + t.id },
      h('span', { class: 'tk-icon-disc', html: icona('brano') }),
      h('span', { class: 'riga-testo' }, h('strong', {}, t.titolo),
        h('span', {}, [t.artista, t.battute === 1 ? '1 battuta' : t.battute + ' battute', dove].filter(Boolean).join(' · ')))),
    tasto(t.preferito ? 'stellaPiena' : 'stella', t.preferito ? 'Togli dai preferiti' : 'Aggiungi ai preferiti',
      { class: 'tondo' + (t.preferito ? ' acceso' : ''), 'aria-pressed': String(t.preferito), onclick: () => preferito(t) }),
    tasto('altro', 'Azioni su ' + t.titolo, { onclick: () => menuBrano(t) }));
  trascinabile(li, 'brano', t.id);
  return li;
}

const preferito = t => fai(() => dati.modificaTablatura(t.id, { preferito: !t.preferito }));

/* ---------- menu ---------- */
function menuBrano(t) {
  const parti = partiOrdinate('').filter(x => x.brano.id === t.id);
  menu([
    parti.length && { etichetta: `Parti (${parti.length})`, icona: 'parte', azione: async () => {
      const id = await scelta('Parti di «' + t.titolo + '»', parti.map(x => ({ valore: x.parte.id, etichetta: `${x.parte.nome} — ${battute(x.parte)}`, icona: 'parte' })));
      if (id) location.hash = `#/brano/${t.id}/parte/${id}`;
    } },
    { etichetta: 'Titolo e artista', icona: 'brano', azione: async () => {
      const v = await modulo('Titolo e artista', [{ nome: 'titolo', etichetta: 'Titolo', valore: t.titolo, obbligatorio: true }, { nome: 'artista', etichetta: 'Artista', valore: t.artista }]);
      if (v) await fai(() => dati.modificaTablatura(t.id, v));
    } },
    { etichetta: 'Sposta in…', icona: 'cartella', azione: async () => {
      const d = await scegliCartella('Sposta «' + t.titolo + '»', null);
      if (d !== undefined && d !== (t.cartella_id || null)) await sposta('brano', t.id, d);
    } },
    { etichetta: t.preferito ? 'Togli dai preferiti' : 'Aggiungi ai preferiti', icona: 'stella', azione: () => preferito(t) },
    { etichetta: 'Scarica il file', icona: 'scarica', azione: async () => {
      try { scarica(nomeFile(t.titolo, t.artista, '', t.file_path.split('.').pop()), new Blob([await dati.scaricaFile(t)], { type: 'application/octet-stream' })); }
      catch (e) { avviso(e.message, true); }
    } },
    { etichetta: 'Sostituisci file', icona: 'carica', azione: () => { daSostituire = t; $('#file-nuovo').click(); } },
    { etichetta: 'Elimina', icona: 'chiudi', pericolo: true, azione: async () => {
      if (await conferma('Eliminare il brano?', `«${t.titolo}» e il suo file verranno eliminati, con le parti e le impostazioni. Non si può annullare.`))
        await fai(() => dati.eliminaTablatura(t), 'Brano eliminato.');
    } },
  ].filter(Boolean), t.titolo);
}

function menuCartella(c) {
  menu([
    { etichetta: 'Rinomina', icona: 'cartella', azione: async () => {
      const v = await modulo('Rinomina cartella', [{ nome: 'nome', etichetta: 'Nome', valore: c.nome, obbligatorio: true }]);
      if (v) await fai(() => dati.modificaCartella(c.id, v));
    } },
    { etichetta: 'Nuova sottocartella', icona: 'nuovaCartella', azione: () => nuovaCartella(c.id) },
    { etichetta: 'Sposta in…', icona: 'cartella', azione: async () => {
      const d = await scegliCartella('Sposta «' + c.nome + '»', c.id);
      if (d !== undefined && d !== (c.padre_id || null)) await sposta('cartella', c.id, d);
    } },
    { etichetta: 'Elimina', icona: 'chiudi', pericolo: true, azione: () => eliminaCartella(c) },
  ], c.nome);
}

/** null = fuori da ogni cartella; undefined = annullato */
function scegliCartella(titolo, idEscluso) {
  return scelta(titolo, [
    { valore: null, etichetta: 'Libreria (nessuna cartella)', icona: 'libri' },
    ...B.destinazioni(lib.cartelle, idEscluso).map(v => ({ valore: v.cartella.id, etichetta: v.cartella.nome, livello: v.livello + 1 })),
  ]);
}

function sposta(tipo, id, destinazione) {
  if (tipo === 'brano') return fai(() => dati.modificaTablatura(id, { cartella_id: destinazione }), 'Spostato.');
  if (destinazione && B.ramo(lib.cartelle, id).includes(destinazione)) return avviso('Una cartella non può stare dentro se stessa.', true);
  return fai(() => dati.modificaCartella(id, { padre_id: destinazione }), 'Spostata.');
}

async function nuovaCartella(padre) {
  const v = await modulo('Nuova cartella', [{ nome: 'nome', etichetta: 'Nome', obbligatorio: true }], 'Crea');
  if (!v) return;
  if (padre) { aperte.add(padre); scrivi(APERTE_KEY, [...aperte]); }
  await fai(() => dati.creaCartella(v.nome, padre));
}

async function eliminaCartella(c) {
  const rami = B.ramo(lib.cartelle, c.id);                    // dalle più profonde alla cartella stessa
  const brani = lib.tablature.filter(t => rami.includes(t.cartella_id));
  const sotto = rami.length - 1;
  let cosa = 'vuota';
  if (brani.length || sotto) {
    const dentro = [brani.length && (brani.length === 1 ? '1 brano' : brani.length + ' brani'), sotto && (sotto === 1 ? '1 sottocartella' : sotto + ' sottocartelle')].filter(Boolean).join(' e ');
    cosa = await scelta('La cartella non è vuota', [
      { valore: 'tieni', etichetta: 'Elimina la cartella e sposta il contenuto in quella superiore', icona: 'cartella' },
      { valore: 'tutto', etichetta: 'Elimina la cartella con tutto il contenuto', icona: 'chiudi', pericolo: true },
    ], `«${c.nome}» contiene ${dentro}. Cosa faccio?`);
    if (cosa === undefined) return;
  }
  const testoConferma = cosa === 'tutto'
    ? `Verranno eliminati per sempre ${brani.length === 1 ? '1 brano' : brani.length + ' brani'} e le cartelle di «${c.nome}».`
    : `Eliminare la cartella «${c.nome}»?`;
  if (!await conferma('Confermi?', testoConferma)) return;

  await fai(async () => {
    if (cosa === 'tutto') {
      for (const t of brani) await dati.eliminaTablatura(t);
      for (const id of rami) await dati.eliminaCartellaVuota(id);
    } else {
      const su = c.padre_id || null;
      for (const t of lib.tablature.filter(t => t.cartella_id === c.id)) await dati.modificaTablatura(t.id, { cartella_id: su });
      for (const f of lib.cartelle.filter(f => f.padre_id === c.id)) await dati.modificaCartella(f.id, { padre_id: su });
      await dati.eliminaCartellaVuota(c.id);
    }
    if (vista.tipo === 'cartella' && rami.includes(vista.id)) location.hash = c.padre_id ? '#/cartella/' + c.padre_id : '#/';
  }, 'Cartella eliminata.');
}

/* ---------- trascinamento (solo con il mouse: sul tablet si usa il menu) ---------- */
const TIPO = 'application/x-guitarslice';
function trascinabile(el, tipo, id) {
  if (!conMouse) return;
  el.draggable = true;
  el.querySelectorAll('a').forEach(a => { a.draggable = false; });
  el.addEventListener('dragstart', e => { e.dataTransfer.setData(TIPO, JSON.stringify({ tipo, id })); e.dataTransfer.effectAllowed = 'move'; });
}
function rilascio(el, destinazione) {
  if (!conMouse) return;
  el.addEventListener('dragover', e => {
    const t = e.dataTransfer.types;
    if (!t.includes(TIPO) && !t.includes('Files')) return;
    e.preventDefault(); el.classList.add('sopra');
  });
  el.addEventListener('dragleave', e => { if (!el.contains(e.relatedTarget)) el.classList.remove('sopra'); });
  el.addEventListener('drop', e => {
    el.classList.remove('sopra');
    e.preventDefault(); e.stopPropagation();
    $('#libreria').classList.remove('trascina');
    if (e.dataTransfer.files.length) return carica([...e.dataTransfer.files], destinazione);
    const d = leggiTrascinato(e.dataTransfer.getData(TIPO));
    if (!d || d.id === destinazione) return;
    sposta(d.tipo, d.id, destinazione);
  });
}
function leggiTrascinato(s) { try { return JSON.parse(s); } catch (e) { return null; } }

/* ---------- caricamento ---------- */
let caricando = false;
async function carica(files, cartellaId) {
  if (!files.length) return;
  if (caricando) return avviso('Aspetta la fine del caricamento in corso.', true);
  caricando = true;
  const barra = $('#progresso'), falliti = [];
  let fatti = 0;
  barra.hidden = false;
  try {
    for (const [i, f] of files.entries()) {
      barra.textContent = files.length === 1 ? `Carico «${f.name}»…` : `Carico ${i + 1} di ${files.length}: «${f.name}»…`;
      try {
        const ext = B.estensione(f.name);
        if (!ext) throw new Error('non è un file Guitar Pro (.gp, .gpx, .gp3, .gp4, .gp5)');
        if (f.size > B.PESO_MASSIMO) throw new Error('supera i 20 MB');
        const bytes = new Uint8Array(await f.arrayBuffer());
        let score;
        try { score = leggiSpartito(bytes); } catch (e) { console.warn(f.name, e); throw new Error('il file non si riesce a leggere'); }
        await dati.creaTablatura({
          bytes, estensione: ext, cartellaId,
          titolo: score.title.trim() || B.titoloDaFile(f.name), artista: score.artist.trim(), battute: score.masterBars.length,
        });
        fatti++;
      } catch (e) {
        falliti.push(`${f.name}: ${e.message}`);
      }
    }
  } finally {
    caricando = false;
    barra.hidden = true;
  }
  await aggiorna().catch(e => avviso(e.message, true));
  if (falliti.length) {
    await finestra(fatti ? `Caricati ${fatti} su ${files.length}` : 'Nessun file caricato', (c, chiudi) => {
      c.append(h('ul', { class: 'errori' }, falliti.map(x => h('li', {}, x))),
        h('div', { class: 'finestra-piede' }, h('button', { type: 'submit', class: 'tk-btn tk-btn--primary', onclick: () => chiudi(true) }, 'Ho capito')));
    });
  } else {
    avviso(fatti === 1 ? 'Brano caricato.' : fatti + ' brani caricati.');
  }
}
