/* GuitarSlice — schermata del player: spartito, barra in alto, barra di controllo, pannello laterale. */
import * as dati from './dati.js';
import { orologio } from './brani.js';
import { VEL_MIN, VEL_MAX, ripristina, intervalloTick, trattoParte, loopTra, velocitaProgressiva, progressivaValida } from './pratica.js';
import { creaLoop } from './loop.js';
import { creaMemoria } from './memoria.js';
import { nuovaTablatura, menuParte, battute } from './azioni.js';
import { alphaTab, ZOOM, leggiSpartito, preparaRighi, caratterePronto, creaLettore } from './spartito.js';
import { $, h, icona, tasto, avviso, finestra, modulo } from './ui.js';

const VEL_PASSO = 5;

let sessione = null;   // il brano aperto: tutto ciò che lo riguarda sta qui e si butta via uscendo
let loopVista = null;
let ultimoSalvataggio = null;

export function avvia() {
  $('#btn-play').addEventListener('click', playPausa);
  $('#btn-inizio').addEventListener('click', () => sessione?.pronto && sessione.api.stop());
  $('#vel-meno').addEventListener('click', () => velocita(-VEL_PASSO));
  $('#vel-piu').addEventListener('click', () => velocita(VEL_PASSO));
  $('#vel-valore').addEventListener('click', () => velocita(null));
  $('#btn-mixer').addEventListener('click', () => pannello($('#pannello').hidden || $('#pannello').dataset.modo !== 'mixer' ? 'mixer' : null));
  $('#volume').addEventListener('input', e => volume(+e.target.value));
  $('#btn-loop').addEventListener('click', alternaLoop);
  $('#btn-metronomo').addEventListener('click', () => alterna('metronomo'));
  $('#btn-conto').addEventListener('click', () => alterna('conto'));
  $('#btn-progressiva').addEventListener('click', progressiva);
  $('#note').addEventListener('input', e => { if (sessione?.memoria) { sessione.note = e.target.value; sessione.memoria.segna(); } });
  loopVista = creaLoop($('#spartito'), $('#scorre'), {
    api: () => sessione?.api, traccia: () => sessione.stato.traccia, loop: () => sessione?.stato.loop || null,
    pronto: () => !!sessione?.pronto, cambia: impostaLoop,
  });
  window.addEventListener('pagehide', () => sessione?.memoria?.salva());
  $('#btn-schermo').addEventListener('click', schermoIntero);
  $('#btn-impostazioni').addEventListener('click', () => pannello($('#pannello').hidden || $('#pannello').dataset.modo !== 'impostazioni' ? 'impostazioni' : null));
  $('#chiudi-pannello').addEventListener('click', () => pannello(null));
  $('#btn-preferito').addEventListener('click', preferito);
  $('#btn-parti').addEventListener('click', () => pannello($('#pannello').hidden || $('#pannello').dataset.modo !== 'parti' ? 'parti' : null));
  $('#salva-parte').addEventListener('click', salvaParte);
  $('#crea-tablatura').addEventListener('click', () => {
    const s = sessione, l = s?.stato.loop;
    if (l) { s.api.pause(); nuovaTablatura(s.brano, l.da.b + 1, l.a.b + 1, s.brano.titolo + ' (estratto)'); }
  });
  $('#avanzamento').addEventListener('input', e => cerca(+e.target.value));
  $('#spartito').addEventListener('click', tocco);

  for (const [id, chiave] of [['#seg-pentagramma', 'pentagramma'], ['#seg-vista', 'vista'], ['#seg-segui', 'segui']]) {
    $(id).addEventListener('click', e => {
      const b = e.target.closest('button');
      if (b) cambia(chiave, chiave === 'vista' ? b.dataset.v : b.dataset.v === 'si');
    });
  }
  $('#zoom-meno').addEventListener('click', () => zoom(-1));
  $('#zoom-piu').addEventListener('click', () => zoom(1));

  document.addEventListener('keydown', tastiera);
  document.addEventListener('fullscreenchange', () => {
    $('#btn-schermo').innerHTML = icona(document.fullscreenElement ? 'ridotto' : 'pieno');
  });
  document.addEventListener('visibilitychange', () => {
    if (!sessione) return;
    if (document.visibilityState === 'visible') tieniAcceso(); else sessione.memoria?.salva();
  });
  window.addEventListener('toolkit:theme', () => sessione?.lettore?.aggiorna(opzioni(sessione)));

  const metti = (sel, nome) => { $(sel).innerHTML = icona(nome); };
  metti('#btn-indietro', 'indietro'); metti('#btn-impostazioni', 'impostazioni'); metti('#chiudi-pannello', 'chiudi');
  metti('#btn-inizio', 'inizio'); metti('#btn-play', 'play'); metti('#vel-meno', 'meno'); metti('#vel-piu', 'piu');
  metti('#zoom-meno', 'meno'); metti('#zoom-piu', 'piu'); metti('#btn-mixer', 'mixer'); metti('#btn-schermo', 'pieno');
  metti('#btn-parti', 'parte'); metti('#btn-loop', 'loop'); metti('#btn-metronomo', 'metronomo'); metti('#btn-conto', 'conto'); metti('#btn-progressiva', 'progressiva');
}

/* ---------- apertura e chiusura ---------- */
export async function apri(id, parteId = null) {
  // stesso brano già aperto: si passa da brano intero a parte senza ricaricare
  if (sessione?.id === id && sessione.pronto) return mostraParte(parteId);
  chiudi();
  const s = sessione = {
    id, parti: [], parte: null, loopBrano: null, tracciaBrano: 0,
    pronto: false, fine: 0, tempo: 0, tick: 0, suona: false, note: '', memoria: null, corsa: null,
    stato: { velocita: 100, traccia: 0, zoom: window.innerWidth < 900 ? 1.1 : 1.2, vista: 'pagina', pentagramma: false, segui: true, volume: 100, mixer: [] },
  };
  $('#note').value = ''; $('#note').disabled = true; $('#tracce').replaceChildren(); $('#mixer-tracce').replaceChildren(); $('#lista-parti').replaceChildren();
  intestazione(null);
  disegnaFascia();
  disegnaStato();
  messaggio('Apro il brano…');
  tieniAcceso();
  try {
    s.brano = await dati.leggiTablatura(id);
    if (sessione !== s) return;
    intestazione(s.brano);
    await ultimoSalvataggio;           // se si è appena usciti dallo stesso brano, prima si finisce di salvare
    const [bytes, salvate, parti] = await Promise.all([dati.scaricaFile(s.brano),
      dati.leggiImpostazioni(id).catch(e => { console.warn(e); return null; }),
      dati.leggiParti(id).catch(e => { console.warn(e); return []; }), caratterePronto()]);
    if (sessione !== s) return;
    try { s.score = leggiSpartito(bytes); } catch (e) { console.warn(e); throw new Error('Il file di questo brano non si riesce a leggere.'); }
    const base = { ...s.stato, traccia: Math.max(0, s.score.tracks.findIndex(t => !t.isPercussion && t.staves.some(r => r.tuning.length))) };
    s.stato = ripristina(salvate?.dati, base, { tracce: s.score.tracks.length, battute: s.score.masterBars.length });
    // se le impostazioni salvate non si sono lette non si sovrascrivono
    if (salvate) {
      s.note = salvate.note || '';
      $('#note').value = s.note; $('#note').disabled = false;
      // dentro una parte, loop e traccia del brano intero restano quelli di prima
      s.memoria = creaMemoria(id, () => ({ dati: s.parte ? { ...s.stato, loop: s.loopBrano, traccia: s.tracciaBrano } : s.stato, note: s.note }));
    } else avviso('Impostazioni del brano non lette: questa volta non verranno salvate.', true);
    s.parti = parti;
    disegnaParti();
    if (parteId) entraParte(s, parteId);
    disegnaStato();
    collega(s);
    dati.segnaAperta(id).catch(() => {});
  } catch (e) {
    if (sessione === s) messaggio(e.message, true);
  }
}

function collega(s) {
  s.lettore = creaLettore($('#spartito'), $('#scorre'), opzioni(s));
  const api = s.api = s.lettore.api;
  const mio = f => (...a) => { if (sessione === s) f(...a); };

  api.soundFontLoad.on(mio(e => { if (!s.pronto && e.total) $('#stato-audio').textContent = `Carico i suoni… ${Math.round(e.loaded / e.total * 100)}%`; }));
  api.playerReady.on(mio(() => {
    s.pronto = true;
    api.playbackSpeed = s.stato.velocita / 100;
    api.masterVolume = s.stato.volume / 100;
    api.metronomeVolume = s.stato.metronomo ? 1 : 0;
    api.countInVolume = s.stato.conto ? 1 : 0;
    s.score.tracks.forEach((t, i) => {
      const c = s.stato.mixer[i];
      if (c.v !== 100) api.changeTrackVolume([t], c.v / 100);
      if (c.m) api.changeTrackMute([t], true);
      if (c.s) api.changeTrackSolo([t], true);
    });
    applicaLoop();
    disegnaStato();
  }));
  api.playerStateChanged.on(mio(e => {
    s.suona = e.state === alphaTab.synth.PlayerState.Playing;
    disegnaStato();
  }));
  api.playerPositionChanged.on(mio(e => {
    s.tempo = e.currentTime; s.fine = e.endTime; s.tick = e.currentTick;
    avanzamento();
  }));
  api.renderFinished.on(mio(() => messaggio(null)));
  api.postRenderFinished.on(mio(() => loopVista.disegna()));
  api.playerFinished.on(mio(finitoGiro));
  api.error.on(mio(e => { console.error(e); avviso('Qualcosa non ha funzionato nel disegnare lo spartito.', true); }));

  preparaRighi(s.score, s.stato.pentagramma);
  api.renderScore(s.score, [s.stato.traccia]);
  disegnaTracce();
  disegnaMixer();
}

export function chiudi() {
  const s = sessione;
  if (!s) return;
  ultimoSalvataggio = s.memoria?.salva();
  loopVista.chiudi();
  sessione = null;
  rilascia();
  pannello(null);
  if (s.api) { try { s.api.destroy(); } catch (e) { console.warn(e); } }
  $('#spartito').replaceChildren();
  $('#scorre').scrollTo(0, 0);
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
}

/* ---------- disegno dei controlli ---------- */
function intestazione(brano) {
  $('#brano-titolo').textContent = brano ? brano.titolo : '';
  $('#brano-artista').textContent = brano ? brano.artista : '';
  document.title = brano ? brano.titolo + ' — GuitarSlice' : 'GuitarSlice';
  const b = $('#btn-preferito'), p = !!brano?.preferito;
  b.disabled = !brano;
  $('#btn-parti').disabled = !brano;
  b.innerHTML = icona(p ? 'stellaPiena' : 'stella');
  b.classList.toggle('acceso', p);
  b.setAttribute('aria-pressed', String(p));
  b.setAttribute('aria-label', p ? 'Togli dai preferiti' : 'Aggiungi ai preferiti');
  b.title = b.getAttribute('aria-label');
}

function messaggio(testo, errore = false) {
  const m = $('#messaggio');
  m.hidden = !testo;
  m.replaceChildren(...(testo ? [h('p', {}, testo), errore ? h('a', { class: 'tk-btn tk-btn--primary', href: '#/' }, 'Torna alla libreria') : ''] : []));
}

function disegnaStato() {
  const s = sessione;
  if (!s) return;
  const play = $('#btn-play');
  play.disabled = !s.pronto;
  play.innerHTML = icona(s.suona ? 'pausa' : 'play');
  play.setAttribute('aria-label', s.suona ? 'Pausa' : 'Riproduci');
  play.title = play.getAttribute('aria-label') + ' (spazio)';
  scriviStato();
  for (const id of ['#btn-inizio', '#avanzamento', '#btn-loop', '#btn-metronomo', '#btn-conto', '#btn-progressiva']) $(id).disabled = !s.pronto;
  for (const [id, acceso] of [['#btn-loop', !!s.stato.loop], ['#btn-metronomo', !!s.stato.metronomo], ['#btn-conto', !!s.stato.conto], ['#btn-progressiva', !!s.corsa]])
    $(id).setAttribute('aria-pressed', String(acceso));
  $('#azioni-loop').hidden = !(s.pronto && s.stato.loop);
  $('#vel-valore').textContent = s.stato.velocita + '%';
  $('#vel-meno').disabled = s.stato.velocita <= VEL_MIN;
  $('#vel-piu').disabled = s.stato.velocita >= VEL_MAX;
  $('#volume').value = s.stato.volume;
  $('#zoom-valore').textContent = Math.round(s.stato.zoom * 100) + '%';
  $('#zoom-meno').disabled = s.stato.zoom <= ZOOM[0];
  $('#zoom-piu').disabled = s.stato.zoom >= ZOOM[ZOOM.length - 1];
  const premuto = (sel, v) => $(sel).querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
  premuto('#seg-pentagramma', s.stato.pentagramma ? 'si' : 'no');
  premuto('#seg-vista', s.stato.vista);
  premuto('#seg-segui', s.stato.segui ? 'si' : 'no');
  if (!s.fine) { $('#tempo').textContent = '0:00'; $('#battuta').textContent = 'Battuta 1'; $('#avanzamento').value = 0; linea(0); }
}

const linea = frazione => $('#avanzamento').style.setProperty('--fatto', (frazione * 100) + '%');

/** Posizione nella sequenza suonata (con i ritornelli una battuta compare più volte). */
function indiceSuonato(s) {
  const lista = s.api.tickCache?.masterBars;
  if (!lista?.length) return -1;
  let a = 0, b = lista.length - 1;
  while (a < b) { const m = (a + b + 1) >> 1; if (lista[m].start <= s.tick) a = m; else b = m - 1; }
  return a;
}

/** Millisecondi dall'inizio del brano a un certo punto, con i cambi di velocità. */
function millisecondi(lista, tick) {
  let ms = 0, bpm = 120, da = 0;
  for (const m of lista) for (const c of m.tempoChanges) {
    if (c.tick >= tick) return ms + (tick - da) * 60000 / (bpm * 960);
    ms += (c.tick - da) * 60000 / (bpm * 960); da = c.tick; bpm = c.tempo;
  }
  return ms + (tick - da) * 60000 / (bpm * 960);
}
/** Il tratto mostrato dalla barra di avanzamento: tutto il brano, o la sola parte. */
function tratto(s) {
  const lista = s.api.tickCache?.masterBars, r = s.parte && intervalloParte(s);
  if (!r || !lista?.length) return { inizio: 0, fine: s.fine };
  const scala = s.fine / millisecondi(lista, lista[lista.length - 1].end);
  return { inizio: scala * millisecondi(lista, r.startTick), fine: scala * millisecondi(lista, r.endTick) };
}

function avanzamento() {
  const s = sessione, barra = $('#avanzamento'), i = indiceSuonato(s), t = tratto(s);
  const durata = Math.max(0, t.fine - t.inizio), passati = Math.min(durata, Math.max(0, s.tempo - t.inizio));
  barra.max = Math.round(durata);
  barra.value = Math.round(passati);
  linea(durata ? passati / durata : 0);
  const n = i < 0 ? 1 : s.api.tickCache.masterBars[i].masterBar.index + 1;
  $('#battuta').textContent = 'Battuta ' + n;
  $('#tempo').textContent = orologio(passati) + ' / ' + orologio(durata);
  barra.setAttribute('aria-valuetext', `Battuta ${n}, ${orologio(passati)}`);
}

/** La riga di stato in mezzo alla barra. */
function scriviStato() {
  const s = sessione, c = s.corsa;
  $('#stato-audio').textContent = !s.pronto ? 'Carico i suoni…'
    : c ? `Progressiva fino al ${c.piano.a}%${s.stato.velocita === c.piano.a ? '' : ` · giro ${c.giro % c.piano.ripetizioni + 1} di ${c.piano.ripetizioni}`}` : '';
}

function disegnaMixer() {
  const s = sessione;
  $('#mixer-tracce').replaceChildren(...s.score.tracks.map((t, i) => {
    const c = s.stato.mixer[i], nome = t.name || 'Traccia ' + (i + 1);
    const tastino = (chiave, testo, etichetta, azione) => h('button', { type: 'button', class: 'ms', 'aria-pressed': String(c[chiave]), 'aria-label': etichetta + ' ' + nome, title: etichetta, onclick: e => {
      c[chiave] = !c[chiave];
      e.currentTarget.setAttribute('aria-pressed', String(c[chiave]));
      if (s.pronto) azione(c[chiave]);
      ricorda();
    } }, testo);
    return h('div', { class: 'canale' },
      h('div', { class: 'canale-testa' }, h('span', {}, nome),
        tastino('m', 'Muto', 'Silenzia', v => s.api.changeTrackMute([t], v)),
        tastino('s', 'Solo', 'Ascolta solo', v => s.api.changeTrackSolo([t], v))),
      h('input', { type: 'range', min: 0, max: 150, step: 5, value: c.v, 'aria-label': 'Volume ' + nome, oninput: e => {
        c.v = +e.target.value;
        if (s.pronto) s.api.changeTrackVolume([t], c.v / 100);
        ricorda();
      } }));
  }));
}

const ricorda = () => sessione?.memoria?.segna();

function disegnaTracce() {
  const s = sessione;
  $('#tracce').replaceChildren(...s.score.tracks.map((t, i) =>
    h('button', { type: 'button', class: 'traccia', 'aria-pressed': String(i === s.stato.traccia), onclick: () => {
      s.stato.traccia = i;
      s.api.renderTracks([s.score.tracks[i]]);
      disegnaTracce();
      // dentro una parte la scelta della traccia appartiene alla parte
      if (s.parte) dati.modificaParte(s.parte.id, { traccia: i }).then(p => aggiornaParte(s, p), e => avviso(e.message, true));
      else ricorda();
    } }, t.name || 'Traccia ' + (i + 1))));
}

/* ---------- comandi ---------- */
function playPausa() { if (sessione?.pronto) sessione.api.playPause(); }

function velocita(delta) {
  const s = sessione;
  if (!s) return;
  s.corsa = null;                       // cambiando a mano la velocità progressiva si ferma
  imposta(delta === null ? 100 : Math.min(VEL_MAX, Math.max(VEL_MIN, s.stato.velocita + delta)));
  cicla();
}
function imposta(v) {
  const s = sessione;
  s.stato.velocita = v;
  if (s.pronto) s.api.playbackSpeed = v / 100;
  disegnaStato();
  ricorda();
}

function volume(v) {
  const s = sessione;
  if (!s) return;
  s.stato.volume = v;
  if (s.pronto) s.api.masterVolume = v / 100;
  ricorda();
}

/** Metronomo e conto alla rovescia. */
function alterna(chiave) {
  const s = sessione;
  if (!s?.pronto) return;
  const acceso = s.stato[chiave] = !s.stato[chiave];
  if (chiave === 'metronomo') s.api.metronomeVolume = acceso ? 1 : 0;
  else s.api.countInVolume = acceso ? 1 : 0;
  disegnaStato();
  ricorda();
}

/* ---------- loop ---------- */
const passaggi = s => (s.api.tickCache?.masterBars || []).map(m => ({ start: m.start, indice: m.masterBar.index }));
const cicla = () => { const s = sessione; if (s?.pronto) s.api.isLooping = !!(s.stato.loop || s.corsa); };

/** Indici (da 0) delle battute della parte aperta. */
function intervallo(s) {
  if (!s.parte) return null;
  const ultima = s.score.masterBars.length - 1;
  return { da: Math.min(ultima, s.parte.battuta_inizio - 1), a: Math.min(ultima, s.parte.battuta_fine - 1) };
}
const opzioni = s => ({ ...s.stato, intervallo: s.score ? intervallo(s) : null });

/** La parte come tratto di riproduzione. */
function intervalloParte(s) {
  const b = intervallo(s);
  if (!b) return null;
  return trattoParte(b.da, b.a, passaggi(s), s.score.masterBars[b.a].calculateDuration());
}

/** Passa al lettore il tratto da suonare: il loop, altrimenti la parte aperta, altrimenti tutto. */
function applicaLoop() {
  const s = sessione, b = intervallo(s);
  if (b && s.stato.loop && (s.stato.loop.da.b < b.da || s.stato.loop.a.b > b.a)) s.stato.loop = null;
  const r = s.stato.loop && intervalloTick(s.stato.loop, passaggi(s), s.tick);
  if (!r) s.stato.loop = null;
  s.api.playbackRange = r || intervalloParte(s);
  cicla();
  loopVista.disegna();
}

function impostaLoop(loop) {
  const s = sessione;
  if (!s?.pronto) return;
  s.stato.loop = loop;
  if (s.corsa) { s.corsa.giro = 0; imposta(s.corsa.piano.da); }
  applicaLoop();
  disegnaStato();
  ricorda();
}

/** Pulsante Loop: toglie il loop, oppure ne crea uno sulla battuta in corso. */
function alternaLoop() {
  const s = sessione;
  if (!s?.pronto) return;
  if (s.stato.loop) return impostaLoop(null);
  const i = indiceSuonato(s);
  if (i < 0) return;
  const barra = s.api.tickCache.masterBars[i].masterBar;
  const tutta = { b: barra.index, t: 0, f: barra.calculateDuration() };
  impostaLoop(loopTra(tutta, tutta));
}

/** Fine di un giro del loop (o del brano): la velocità progressiva sale. */
function finitoGiro() {
  const s = sessione;
  if (!s.corsa) return;
  s.corsa.giro++;
  const v = velocitaProgressiva(s.corsa.piano, s.corsa.giro);
  if (v !== s.stato.velocita) imposta(v); else scriviStato();
}

async function progressiva() {
  const s = sessione;
  if (!s?.pronto) return;
  if (s.corsa) { s.corsa = null; cicla(); return disegnaStato(); }
  const piano = await chiediProgressiva(s.stato.progressiva, s.stato.loop ? 'loop' : s.parte ? 'parte' : 'brano');
  if (!piano || sessione !== s) return;
  s.stato.progressiva = piano;
  s.corsa = { piano, giro: 0 };
  s.api.pause();
  if (s.api.playbackRange) s.api.tickPosition = s.api.playbackRange.startTick;
  else s.api.stop();
  imposta(piano.da);
  cicla();
}

function chiediProgressiva(prima, cosa) {
  const campi = [
    ['da', 'Velocità iniziale', VEL_MIN, VEL_MAX, 5, '%'], ['a', 'Velocità finale', VEL_MIN, VEL_MAX, 5, '%'],
    ['passo', 'Aumento a ogni passo', 1, 50, 1, '%'], ['ripetizioni', 'Ripetizioni per passo', 1, 50, 1, ''],
  ];
  const v = { ...prima };
  return finestra('Velocità progressiva', (c, chiudi) => {
    c.append(h('p', {}, { loop: 'Ripete il loop e sale di velocità.', parte: 'Non c’è un loop: ripete tutta la parte.', brano: 'Non c’è un loop: ripete tutto il brano.' }[cosa]));
    for (const [nome, etichetta, min, max, passo, unita] of campi) {
      const uscita = h('output', {}, v[nome] + unita);
      const muovi = d => { v[nome] = Math.min(max, Math.max(min, v[nome] + d)); uscita.textContent = v[nome] + unita; };
      c.append(h('div', { class: 'campo-passi', role: 'group', 'aria-label': etichetta }, h('span', {}, etichetta),
        h('div', { class: 'passi' },
          h('button', { type: 'button', class: 'tondo pieno', 'data-d': '-' + nome, 'aria-label': etichetta + ': meno', html: icona('meno'), onclick: () => muovi(-passo) }),
          uscita,
          h('button', { type: 'button', class: 'tondo pieno', 'data-d': '+' + nome, 'aria-label': etichetta + ': più', html: icona('piu'), onclick: () => muovi(passo) }))));
    }
    c.append(h('div', { class: 'finestra-piede' },
      h('button', { type: 'button', class: 'tk-btn', onclick: () => chiudi(null) }, 'Annulla'),
      h('button', { type: 'submit', class: 'tk-btn tk-btn--primary', onclick: () => chiudi(progressivaValida(v)) }, 'Avvia')));
  });
}

function cambia(chiave, valore) {
  const s = sessione;
  if (!s?.lettore || s.stato[chiave] === valore) return;
  s.stato[chiave] = valore;
  if (chiave === 'pentagramma') preparaRighi(s.score, valore);
  s.lettore.aggiorna(opzioni(s));
  disegnaStato();
  ricorda();
}
function zoom(passo) {
  const s = sessione;
  if (!s) return;
  const i = ZOOM.findIndex(z => z >= s.stato.zoom);
  cambia('zoom', ZOOM[Math.min(ZOOM.length - 1, Math.max(0, i + passo))]);
}

/** modo: 'impostazioni' | 'mixer' | 'parti' | null (chiuso) */
function pannello(modo) {
  const p = $('#pannello');
  p.hidden = !modo;
  if (modo) {
    p.dataset.modo = modo;
    $('#pannello-titolo').textContent = { mixer: 'Mixer', parti: 'Parti', impostazioni: 'Impostazioni' }[modo];
    if (modo === 'parti') disegnaParti();     // il menu delle parti dipende dal loop attuale
  }
  $('#btn-parti').setAttribute('aria-expanded', String(modo === 'parti'));
  $('#btn-impostazioni').setAttribute('aria-expanded', String(modo === 'impostazioni'));
  $('#btn-mixer').setAttribute('aria-expanded', String(modo === 'mixer'));
}

/* ---------- parti ---------- */
/** Prepara lo stato per entrare in una parte (prima di disegnare). */
function entraParte(s, parteId) {
  const p = s.parti.find(x => x.id === parteId);
  if (!p) { avviso('Questa parte non esiste più.', true); return; }
  if (p.battuta_inizio > s.score.masterBars.length) { avviso(`Il brano non arriva più alla battuta ${p.battuta_inizio}: correggi la parte.`, true); return; }
  s.loopBrano = s.stato.loop;
  s.tracciaBrano = s.stato.traccia;
  s.stato.loop = null;
  s.parte = p;
  if (p.traccia < s.score.tracks.length) s.stato.traccia = p.traccia;
  disegnaFascia();
}

/** Passa a una parte (o torna al brano intero) con il brano già aperto. */
function mostraParte(parteId) {
  const s = sessione;
  if ((s.parte?.id || null) === parteId) return;
  s.api.stop();
  s.corsa = null;
  if (s.parte) { s.stato.loop = s.loopBrano; s.stato.traccia = s.tracciaBrano; s.parte = null; }
  if (parteId) entraParte(s, parteId);
  ridisegna(s);
}

function ridisegna(s) {
  s.api.playbackRange = null;
  s.lettore.aggiorna(opzioni(s));
  if (s.api.tracks[0]?.index !== s.stato.traccia) s.api.renderTracks([s.score.tracks[s.stato.traccia]]);
  applicaLoop();
  if (s.api.playbackRange) s.api.tickPosition = s.api.playbackRange.startTick;
  $('#scorre').scrollTo(0, 0);
  disegnaFascia();
  disegnaTracce();
  disegnaParti();
  disegnaStato();
  avanzamento();
}

function disegnaFascia() {
  const p = sessione?.parte, f = $('#fascia');
  f.hidden = !p;
  if (!p) return;
  $('#fascia-nome').textContent = p.nome;
  $('#fascia-battute').textContent = battute(p);
  $('#fascia-esci').href = '#/brano/' + sessione.id;
}

function aggiornaParte(s, parte) {
  s.parti = s.parti.map(p => p.id === parte.id ? parte : p);
  if (s.parte?.id !== parte.id) return sessione === s && disegnaParti();
  const spostata = s.parte.battuta_inizio !== parte.battuta_inizio || s.parte.battuta_fine !== parte.battuta_fine;
  s.parte = parte;
  if (sessione !== s) return;
  if (spostata) ridisegna(s); else { disegnaFascia(); disegnaParti(); }
}

async function salvaParte() {
  const s = sessione, l = s?.stato.loop;
  if (!l) return;
  s.api.pause();
  const da = l.da.b + 1, a = l.a.b + 1;
  const v = await modulo('Salva come parte', [{ nome: 'nome', etichetta: `Nome (${battute({ battuta_inizio: da, battuta_fine: a })})`, obbligatorio: true }]);
  if (!v || sessione !== s) return;
  try {
    const p = await dati.creaParte({ tablatura_id: s.id, nome: v.nome, battuta_inizio: da, battuta_fine: a, traccia: s.stato.traccia });
    s.parti = [...s.parti, p].sort((x, y) => x.battuta_inizio - y.battuta_inizio);
    disegnaParti();
    avviso('Parte salvata: la trovi con il segnalibro in alto e in «Assoli e parti».');
  } catch (e) { avviso(e.message, true); }
}

function disegnaParti() {
  const s = sessione;
  if (!s) return;
  const righe = s.parti.map(p => {
    const controllare = s.stato.daControllare?.includes(p.id);
    return h('div', { class: 'parte-riga' },
      h('a', { class: 'traccia', href: `#/brano/${s.id}/parte/${p.id}`, 'aria-current': s.parte?.id === p.id ? 'true' : null, onclick: () => { if (window.innerWidth < 900) pannello(null); } },
        h('span', {}, (p.preferito ? '★ ' : '') + p.nome),
        h('small', {}, battute(p), controllare && h('em', {}, ' · da controllare'))),
      tasto('altro', 'Azioni su ' + p.nome, { onclick: () => menuParte(p, {
        tablatura: s.brano, daControllare: controllare,
        loop: s.stato.loop ? { da: s.stato.loop.da.b + 1, a: s.stato.loop.a.b + 1 } : null,
        cambiata: nuova => aggiornaParte(s, nuova),
        controllata: parte => { s.stato.daControllare = s.stato.daControllare.filter(x => x !== parte.id); ricorda(); disegnaParti(); },
        eliminata: parte => {
          s.parti = s.parti.filter(x => x.id !== parte.id);
          if (s.parte?.id === parte.id && sessione === s) location.hash = '#/brano/' + s.id;
          disegnaParti();
        },
      }) }));
  });
  $('#lista-parti').replaceChildren(...(righe.length ? righe
    : [h('p', { class: 'aiuto' }, 'Nessuna parte. Crea un loop sul pezzo che ti interessa e premi «Salva come parte».')]));
}

async function preferito() {
  const s = sessione;
  if (!s?.brano) return;
  try {
    const nuovo = await dati.modificaTablatura(s.brano.id, { preferito: !s.brano.preferito });
    if (sessione !== s) return;
    s.brano = nuovo;
    intestazione(nuovo);
  } catch (e) { avviso(e.message, true); }
}

/** Tocco o clic su una nota: la riproduzione si sposta lì. */
function tocco(e) {
  const s = sessione;
  if (!s?.pronto || loopVista.trascinato() || e.target.closest('.maniglia')) return;
  const foglio = $('#spartito .at-surface');
  if (!foglio) return;
  const r = foglio.getBoundingClientRect();
  const beat = s.api.boundsLookup?.getBeatAtPos(e.clientX - r.left, e.clientY - r.top);
  if (!beat) return;
  // con i ritornelli: fra i passaggi di quella battuta si sceglie il più vicino a dove si è
  const passaggi = (s.api.tickCache?.masterBars || []).filter(m => m.masterBar.index === beat.voice.bar.index);
  if (!passaggi.length) return;
  const punti = passaggi.map(m => m.start + beat.playbackStart), loop = s.api.playbackRange;
  const dentro = loop ? punti.filter(t => t >= loop.startTick && t < loop.endTick) : punti;
  if (!dentro.length) return avviso('Sei fuori dal loop: premi Loop per toglierlo.');
  s.api.tickPosition = dentro.reduce((a, b) => Math.abs(b - s.tick) < Math.abs(a - s.tick) ? b : a);
}

/** Battuta precedente (o inizio di quella in corso) e successiva. */
function battuta(passo) {
  const s = sessione;
  if (!s?.pronto) return;
  const lista = s.api.tickCache?.masterBars, i = indiceSuonato(s);
  if (i < 0) return;
  const dentro = s.tick - lista[i].start > 480;   // oltre il primo quarto: «indietro» torna all'inizio di questa
  const j = Math.min(lista.length - 1, Math.max(0, passo < 0 && dentro ? i : i + passo));
  vai(lista[j].start);
}
/** Va a un punto, senza uscire dal loop. */
function vai(tick) {
  const s = sessione, r = s.api.playbackRange;
  s.api.tickPosition = r ? Math.min(r.endTick - 1, Math.max(r.startTick, tick)) : tick;
}
/** Barra di avanzamento trascinata (tempo in millisecondi). */
function cerca(ms) {
  const s = sessione;
  if (!s?.pronto) return;
  s.api.timePosition = tratto(s).inizio + ms;
  const r = s.api.playbackRange;
  if (r && (s.api.tickPosition < r.startTick || s.api.tickPosition >= r.endTick)) vai(s.api.tickPosition);
}

function tastiera(e) {
  if (!sessione || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
  if (e.target.matches('input:not([type=range]), textarea, select')) return;
  if (e.key === 'Escape') { pannello(null); return; }
  const azioni = { ' ': playPausa, ArrowLeft: () => battuta(-1), ArrowRight: () => battuta(1),
    '+': () => velocita(VEL_PASSO), '-': () => velocita(-VEL_PASSO), '0': () => velocita(null),
    l: alternaLoop, m: () => alterna('metronomo'), c: () => alterna('conto') };
  const a = azioni[e.key.length === 1 ? e.key.toLowerCase() : e.key];
  if (!a) return;
  e.preventDefault();
  if (e.key !== ' ' || !e.repeat) a();
}

/* ---------- schermo ---------- */
function schermoIntero() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else document.documentElement.requestFullscreen().catch(() => avviso('Lo schermo intero non è disponibile.', true));
}

let blocco = null;
async function tieniAcceso() {
  if (!navigator.wakeLock || (blocco && !blocco.released)) return;
  try {
    const b = await navigator.wakeLock.request('screen');
    if (sessione) blocco = b; else b.release();
  } catch (e) { /* batteria scarica o pagina non visibile: si riprova al ritorno */ }
}
function rilascia() { blocco?.release().catch(() => {}); blocco = null; }
