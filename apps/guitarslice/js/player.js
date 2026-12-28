/* GuitarSlice — schermata del player: spartito, barra in alto, barra di controllo, pannello laterale. */
import * as dati from './dati.js';
import { orologio } from './brani.js';
import { VEL_MIN, VEL_MAX, ripristina, intervalloTick, trattoParte, loopTra, velocitaProgressiva, progressivaValida } from './pratica.js';
import { creaLoop } from './loop.js';
import { creaMemoria } from './memoria.js';
import { nuovaTablatura, menuParte, battute } from './azioni.js';
import { idVideo, millisecondi, passaggiSuonati, completa, puntiValidi, piuVicina, vicinaNelVerso, scalaProgressiva } from './sync.js';
import { creaVideo } from './youtube.js';
import { creaSincro } from './sincro.js';
import { esporta, scarica } from './esporta.js';
import { nomeFile } from './pdf.js';
import { alphaTab, ZOOM, leggiSpartito, preparaRighi, caratterePronto, creaLettore } from './spartito.js';
import { $, h, icona, tasto, avviso, conferma, finestra, modulo, menu, scelta } from './ui.js';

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
  window.addEventListener('pagehide', () => salvaTutto(sessione));
  $('#btn-sorgente').addEventListener('click', menuSorgente);
  $('#btn-esporta').addEventListener('click', menuEsporta);
  avviaRiquadro();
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
    if (document.visibilityState === 'visible') tieniAcceso(); else salvaTutto(sessione);
  });
  window.addEventListener('toolkit:theme', () => sessione?.lettore?.aggiorna(opzioni(sessione)));

  const metti = (sel, nome) => { $(sel).innerHTML = icona(nome); };
  metti('#btn-indietro', 'indietro'); metti('#btn-impostazioni', 'impostazioni'); metti('#chiudi-pannello', 'chiudi');
  metti('#btn-inizio', 'inizio'); metti('#btn-play', 'play'); metti('#vel-meno', 'meno'); metti('#vel-piu', 'piu');
  metti('#zoom-meno', 'meno'); metti('#zoom-piu', 'piu'); metti('#btn-mixer', 'mixer'); metti('#btn-schermo', 'pieno');
  metti('#btn-esporta', 'scarica'); metti('#btn-parti', 'parte'); metti('#btn-sorgente', 'sorgente'); metti('#video-misura', 'misura'); metti('#video-riduci', 'riduci'); metti('#btn-loop', 'loop'); metti('#btn-metronomo', 'metronomo'); metti('#btn-conto', 'conto'); metti('#btn-progressiva', 'progressiva');
}

/* ---------- apertura e chiusura ---------- */
export async function apri(id, parteId = null) {
  // stesso brano già aperto: si passa da brano intero a parte senza ricaricare
  if (sessione?.id === id && sessione.pronto) return mostraParte(parteId);
  chiudi();
  const s = sessione = {
    id, parti: [], parte: null, loopBrano: null, tracciaBrano: 0,
    sync: null, salvaSync: null, video: null, sincro: null, loopSincro: null, montaggio: 0, primo: 0,
    pronto: false, fine: 0, tempo: 0, tick: 0, suona: false, note: '', memoria: null, corsa: null,
    stato: { velocita: 100, traccia: 0, zoom: window.innerWidth < 900 ? 1.1 : 1.2, vista: 'pagina', pentagramma: false, segui: true, volume: 100, mixer: [] },
  };
  $('#note').value = ''; $('#note').disabled = true; $('#mixer-tracce').replaceChildren(); $('#lista-parti').replaceChildren();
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
    const [bytes, salvate, parti, sync] = await Promise.all([dati.scaricaFile(s.brano),
      dati.leggiImpostazioni(id).catch(e => { console.warn(e); return null; }),
      dati.leggiParti(id).catch(e => { console.warn(e); return []; }),
      dati.leggiSync(id).catch(e => { console.warn(e); return null; }), caratterePronto()]);
    if (sessione !== s) return;
    s.bytes = bytes;
    try { s.score = leggiSpartito(bytes); } catch (e) { console.warn(e); throw new Error('Il file di questo brano non si riesce a leggere.'); }
    const base = { ...s.stato, traccia: Math.max(0, s.score.tracks.findIndex(t => !t.isPercussion && t.staves.some(r => r.tuning.length))) };
    s.stato = ripristina(salvate?.dati, base, { tracce: s.score.tracks.length, battute: s.score.masterBars.length });
    // se le impostazioni salvate non si sono lette non si sovrascrivono
    if (salvate) {
      s.note = salvate.note || '';
      $('#note').value = s.note; $('#note').disabled = false;
      // dentro una parte, loop e traccia del brano intero restano quelli di prima
      s.memoria = creaMemoria(() => ({
        dati: s.parte ? { ...s.stato, loop: s.loopBrano, traccia: s.tracciaBrano } : s.sincro ? { ...s.stato, loop: s.loopSincro } : s.stato,
        note: s.note,
      }), x => dati.salvaImpostazioni(id, x.dati, x.note));
    } else avviso('Impostazioni del brano non lette: questa volta non verranno salvate.', true);
    s.parti = parti;
    if (sync) impostaSync(s, sync);
    disegnaParti();
    if (parteId) entraParte(s, parteId);
    disegnaStato();
    collega(s);
    dati.segnaAperta(id).catch(() => {});
  } catch (e) {
    if (sessione === s) messaggio(e.message, true);
  }
}

/** Crea il lettore (suono sintetico o video) e ci disegna lo spartito. */
function collega(s) {
  const conVideo = s.stato.sorgente === 'youtube' && !!s.sync, giro = ++s.montaggio;
  const vivo = () => sessione === s && s.montaggio === giro;
  const mio = f => (...a) => { if (vivo()) f(...a); };
  s.lettore = creaLettore($('#spartito'), $('#scorre'), opzioni(s), conVideo);
  const api = s.api = s.lettore.api;
  let suoni = false;
  const forse = () => { if (vivo() && suoni && (!conVideo || s.video)) pronto(s); };

  api.soundFontLoad.on(mio(e => { if (!s.pronto && e.total) $('#stato-audio').textContent = `Carico i suoni… ${Math.round(e.loaded / e.total * 100)}%`; }));
  api.playerReady.on(mio(() => { suoni = true; forse(); }));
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
  disegnaMixer();
  disegnaStato();

  $('#video').hidden = !conVideo;
  $('.foglio').classList.toggle('con-video', conVideo);
  if (conVideo) creaVideo($('#video-posto'), s.sync.video_id, {
    suona: mio(() => { if (s.pronto) api.play(); }),
    // in pausa alphaTab torna all'inizio della nota: se la pausa è partita dal video, il video resta dov'è
    ferma: mio(() => { if (s.pronto) senzaSalti(s, () => api.pause()); }),
    tempo: mio(ms => { if (s.pronto) api.player.output.updatePosition(Math.max(s.primo, ms)); }),
    velocita: mio(r => { const v = Math.round(r * 100); if (s.pronto && v !== s.stato.velocita) { s.corsa = null; imposta(v); } }),
    errore: mio(t => avviso(t, true)),
  }).then(video => {
    if (!vivo()) return video.distruggi();
    s.video = video;
    forse();
  }, e => {
    if (!vivo()) return;
    avviso(e.message + ' Uso il suono sintetico.', true);
    smonta(s);                              // la preferenza «video» resta: si riproverà alla prossima apertura
    const preferita = s.stato.sorgente;
    s.stato.sorgente = 'sintetico';
    collega(s);
    s.stato.sorgente = preferita;
  });
}

/** Lettore e suoni (o video) sono pronti: si applicano le impostazioni del brano. */
function pronto(s) {
  if (s.pronto) return;
  const api = s.api;
  s.pronto = true;
  if (s.video) {
    api.player.output.handler = s.video.gestore;
    s.stato.velocita = piuVicina(velocitaVideo(s), s.stato.velocita);
    applicaPunti(s);
    s.video.vai(s.primo);
  } else {
    api.metronomeVolume = s.stato.metronomo ? 1 : 0;
    api.countInVolume = s.stato.conto ? 1 : 0;
    s.score.tracks.forEach((t, i) => {
      const c = s.stato.mixer[i];
      if (c.v !== 100) api.changeTrackVolume([t], c.v / 100);
      if (c.m) api.changeTrackMute([t], true);
      if (c.s) api.changeTrackSolo([t], true);
    });
  }
  api.playbackSpeed = s.stato.velocita / 100;
  api.masterVolume = s.stato.volume / 100;
  applicaLoop();
  disegnaStato();
}

/** Butta via il lettore (per cambiare sorgente o uscire). */
function smonta(s) {
  s.montaggio++;
  loopVista.chiudi();
  s.video?.distruggi();
  s.video = null;
  if (s.api) { try { s.api.destroy(); } catch (e) { console.warn(e); } }
  s.api = s.lettore = null;
  Object.assign(s, { pronto: false, suona: false, corsa: null, fine: 0, tempo: 0, tick: 0 });
  $('#spartito').replaceChildren();
  $('#video').hidden = true;
  $('.foglio').classList.remove('con-video');
}

const salvaTutto = s => Promise.all([s?.memoria?.salva(), s?.salvaSync?.salva()]);

export function chiudi() {
  const s = sessione;
  if (!s) return;
  ultimoSalvataggio = salvaTutto(s);
  smonta(s);
  sessione = null;
  rilascia();
  pannello(null);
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
  if (!brano) $('#btn-esporta').disabled = true;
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
  const video = !!s.video;
  for (const [id, acceso] of [['#btn-loop', !!s.stato.loop], ['#btn-metronomo', !video && !!s.stato.metronomo], ['#btn-conto', !video && !!s.stato.conto], ['#btn-progressiva', !!s.corsa]])
    $(id).setAttribute('aria-pressed', String(acceso));
  // con il video metronomo e conto alla rovescia non sarebbero a tempo: si spengono
  $('#btn-metronomo').disabled = $('#btn-conto').disabled = !s.pronto || video;
  $('#btn-metronomo').title = video ? 'Metronomo: non disponibile con il video' : 'Metronomo (tasto M)';
  $('#btn-conto').title = video ? 'Conto alla rovescia: non disponibile con il video' : 'Conto alla rovescia di una battuta (tasto C)';
  $('#btn-sorgente').disabled = !s.score;
  $('#btn-esporta').disabled = !s.score;
  $('#btn-sorgente').setAttribute('aria-pressed', String(video));
  $('#mixer-nota').hidden = !video;
  $('#mixer-tracce').querySelectorAll('button:not(.vedi), input').forEach(x => { x.disabled = video; });
  if (s.suona) $('#video').classList.remove('ridotto');        // mentre suona il video si deve vedere
  $('#video-riduci').disabled = s.suona;
  $('#azioni-loop').hidden = !(s.pronto && s.stato.loop);
  $('#vel-valore').textContent = s.stato.velocita + '%';
  const scala = s.video && s.pronto ? velocitaVideo(s) : [VEL_MIN, VEL_MAX];
  $('#vel-meno').disabled = s.stato.velocita <= Math.min(...scala);
  $('#vel-piu').disabled = s.stato.velocita >= Math.max(...scala);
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
  const ultima = c && (c.scala ? c.scala[c.scala.length - 1] : c.piano.a);
  $('#stato-audio').textContent = !s.pronto ? (s.stato.sorgente === 'youtube' && s.sync ? 'Carico il video…' : 'Carico i suoni…')
    : c ? `Progressiva fino al ${ultima}%${s.stato.velocita === ultima ? '' : ` · giro ${c.giro % c.piano.ripetizioni + 1} di ${c.piano.ripetizioni}`}` : '';
}

/** Una scheda per traccia: muto, solo, tablatura da vedere e volume. */
function disegnaMixer() {
  const s = sessione;
  $('#mixer-tracce').replaceChildren(...s.score.tracks.map((t, i) => {
    const c = s.stato.mixer[i], nome = t.name || 'Traccia ' + (i + 1);
    const tastino = (chiave, disegno, etichetta, azione) => h('button', { type: 'button', class: 'ms', 'aria-pressed': String(c[chiave]), 'aria-label': etichetta + ' ' + nome, title: etichetta, html: icona(disegno), onclick: e => {
      c[chiave] = !c[chiave];
      e.currentTarget.setAttribute('aria-pressed', String(c[chiave]));
      if (s.pronto) azione(c[chiave]);
      ricorda();
    } });
    return h('div', { class: 'canale', role: 'group', 'aria-label': nome },
      h('div', { class: 'canale-testa' }, h('span', { title: nome }, nome),
        tastino('m', 'muto', 'Silenzia', v => s.api.changeTrackMute([t], v)),
        tastino('s', 'cuffie', 'Ascolta solo', v => s.api.changeTrackSolo([t], v)),
        h('button', { type: 'button', class: 'ms vedi', 'aria-label': 'Mostra la tablatura di ' + nome, title: 'Mostra questa tablatura', html: icona('spartito'), onclick: () => vediTraccia(i) })),
      h('input', { type: 'range', min: 0, max: 150, step: 5, value: c.v, 'aria-label': 'Volume ' + nome, oninput: e => {
        c.v = +e.target.value;
        if (s.pronto) s.api.changeTrackVolume([t], c.v / 100);
        ricorda();
      } }));
  }));
  segnaTraccia();
}

const ricorda = () => sessione?.memoria?.segna();

/** Accende il pulsante della traccia di cui si vede la tablatura (una alla volta). */
function segnaTraccia() {
  $('#mixer-tracce').querySelectorAll('.vedi').forEach((b, i) => b.setAttribute('aria-pressed', String(i === sessione.stato.traccia)));
}

function vediTraccia(i) {
  const s = sessione;
  if (!s?.api || i === s.stato.traccia) return;
  s.stato.traccia = i;
  s.api.renderTracks([s.score.tracks[i]]);
  segnaTraccia();
  // dentro una parte la scelta della traccia appartiene alla parte
  if (s.parte) dati.modificaParte(s.parte.id, { traccia: i }).then(p => aggiornaParte(s, p), e => avviso(e.message, true));
  else ricorda();
}

/* ---------- comandi ---------- */
function playPausa() { if (sessione?.pronto) sessione.api.playPause(); }

function velocita(delta) {
  const s = sessione;
  if (!s) return;
  s.corsa = null;                       // cambiando a mano la velocità progressiva si ferma
  const v = delta === null ? 100
    : s.video && s.pronto ? vicinaNelVerso(velocitaVideo(s), s.stato.velocita, Math.sign(delta))
    : Math.min(VEL_MAX, Math.max(VEL_MIN, s.stato.velocita + delta));
  imposta(v);
  cicla();
}
/** Le velocità che il video permette, in percentuale. */
const velocitaVideo = s => s.video.velocitaDisponibili().map(x => Math.round(x * 100));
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
  if (s.video) return avviso('Con il video il metronomo e il conto alla rovescia non ci sono.');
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
  if (s.corsa) { s.corsa.giro = 0; imposta(s.corsa.scala ? s.corsa.scala[0] : s.corsa.piano.da); }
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
  const { piano, giro, scala } = s.corsa;
  const v = scala ? scala[Math.min(scala.length - 1, Math.floor(giro / piano.ripetizioni))] : velocitaProgressiva(piano, giro);
  if (v !== s.stato.velocita) imposta(v); else scriviStato();
}

async function progressiva() {
  const s = sessione;
  if (!s?.pronto) return;
  if (s.corsa) { s.corsa = null; cicla(); return disegnaStato(); }
  const piano = await chiediProgressiva(s.stato.progressiva, s.stato.loop ? 'loop' : s.parte ? 'parte' : 'brano', !!s.video);
  if (!piano || sessione !== s) return;
  s.stato.progressiva = piano;
  s.corsa = { piano, giro: 0, scala: s.video ? scalaProgressiva(velocitaVideo(s), piano.da, piano.a) : null };
  s.api.pause();
  if (s.api.playbackRange) s.api.tickPosition = s.api.playbackRange.startTick;
  else s.api.stop();
  imposta(s.corsa.scala ? s.corsa.scala[0] : piano.da);
  cicla();
}

function chiediProgressiva(prima, cosa, video) {
  const campi = [
    ['da', 'Velocità iniziale', VEL_MIN, VEL_MAX, 5, '%'], ['a', 'Velocità finale', VEL_MIN, VEL_MAX, 5, '%'],
    ['passo', 'Aumento a ogni passo', 1, 50, 1, '%'], ['ripetizioni', 'Ripetizioni per passo', 1, 50, 1, ''],
  ];
  const v = { ...prima };
  return finestra('Velocità progressiva', (c, chiudi) => {
    c.append(h('p', {}, { loop: 'Ripete il loop e sale di velocità.', parte: 'Non c’è un loop: ripete tutta la parte.', brano: 'Non c’è un loop: ripete tutto il brano.' }[cosa]));
    if (video) c.append(h('p', {}, 'Con il video si passa per le velocità che YouTube permette.'));
    for (const [nome, etichetta, min, max, passo, unita] of campi.filter(x => !(video && x[0] === 'passo'))) {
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

/** modo: 'impostazioni' | 'mixer' | 'parti' | 'sync' | null (chiuso) */
function pannello(modo) {
  const p = $('#pannello');
  if (sessione?.sincro && modo !== 'sync') esciSincro(sessione);
  p.hidden = !modo;
  if (modo) {
    p.dataset.modo = modo;
    $('#pannello-titolo').textContent = { mixer: 'Tracce e volume', parti: 'Parti', sync: 'Sincronizzazione', impostazioni: 'Impostazioni' }[modo];
    if (modo === 'parti') disegnaParti();     // il menu delle parti dipende dal loop attuale
  }
  $('#btn-parti').setAttribute('aria-expanded', String(modo === 'parti'));
  $('#btn-impostazioni').setAttribute('aria-expanded', String(modo === 'impostazioni'));
  $('#btn-mixer').setAttribute('aria-expanded', String(modo === 'mixer'));
}

/* ---------- esportazione ---------- */
let esportando = false;
async function menuEsporta() {
  const s = sessione;
  if (!s?.score) return;
  // cosa si può esportare: il pezzo su cui si sta lavorando (loop o parte) e il brano intero
  const pezzi = [], l = s.stato.loop;
  if (l) pezzi.push({ nome: 'Loop', sotto: battute({ battuta_inizio: l.da.b + 1, battuta_fine: l.a.b + 1 }), intervallo: { da: l.da.b, a: l.a.b } });
  if (s.parte) pezzi.push({ nome: s.parte.nome, sotto: `${s.parte.nome} · ${battute(s.parte)}`, intervallo: intervallo(s) });
  pezzi.push({ nome: 'Brano intero', sotto: '', intervallo: null });
  const voci = pezzi.flatMap(p => ['pdf', 'png'].map(formato => ({ formato, p })));
  const i = await scelta('Esporta', [
    ...voci.map((v, n) => ({ valore: n, icona: 'scarica', etichetta: `${v.formato === 'pdf' ? 'PDF' : 'Immagine PNG'} · ${v.p.nome === 'Loop' ? `loop (${v.p.sotto})` : v.p.nome === 'Brano intero' ? 'brano intero' : v.p.nome}` })),
    { valore: 'gp', icona: 'brano', etichetta: 'File Guitar Pro' },
  ], s.score.tracks.length > 1 ? `PDF e immagine mostrano la traccia che stai vedendo: ${s.score.tracks[s.stato.traccia].name || s.stato.traccia + 1}.` : undefined);
  if (i === undefined || sessione !== s) return;
  if (i === 'gp') {
    const est = s.brano.file_path.split('.').pop();
    return scarica(nomeFile(s.brano.titolo, s.brano.artista, '', est), new Blob([s.bytes], { type: 'application/octet-stream' }));
  }
  if (esportando) return avviso('Sto già preparando un file.');
  esportando = true;
  const { formato, p } = voci[i];
  avviso(formato === 'pdf' ? 'Preparo il PDF…' : 'Preparo l’immagine…');
  try {
    const r = await esporta(formato, {
      bytes: s.bytes, titolo: s.brano.titolo, artista: s.brano.artista, sotto: p.sotto,
      traccia: s.stato.traccia, pentagramma: s.stato.pentagramma, intervallo: p.intervallo,
    });
    scarica(r.nome, r.blob);
    avviso(r.pagine > 1 ? `Scaricato: ${r.pagine} pagine.` : 'Scaricato.');
  } catch (e) {
    console.warn(e);
    avviso(e.message || 'Non riesco a creare il file.', true);
  } finally {
    esportando = false;
  }
}

/* ---------- video ---------- */
function impostaSync(s, riga) {
  s.sync = { video_id: riga.video_id, punti: puntiValidi(riga.punti) };
  s.salvaSync ||= creaMemoria(() => s.sync, x => x && dati.salvaSync(s.id, x.video_id, x.punti), 'Sincronizzazione non salvata');
}

/** Dai punti segnati ai tempi di tutte le battute, e li passa al lettore. */
function applicaPunti(s) {
  const tutti = completa(s.sync.punti, passaggiSuonati(s.api.tickCache.masterBars));
  s.primo = tutti[0]?.ms || 0;
  s.score.applyFlatSyncPoints(tutti.map(p => ({ barIndex: p.b, barOccurence: p.o, barPosition: 0, millisecondOffset: p.ms })));
  senzaSalti(s, () => s.api.updateSyncPoints());     // ricalcolando, alphaTab chiederebbe un salto del video
}

/** Esegue un'azione di alphaTab ignorando i salti del video che ne seguirebbero. */
function senzaSalti(s, azione) {
  const prima = s.video.muto;
  s.video.muto = true;
  try { azione(); } finally { s.video.muto = prima; }
}

function menuSorgente() {
  const s = sessione;
  if (!s?.score) return;
  if (!s.sync) return menu([{ etichetta: 'Collega un video YouTube', icona: 'sorgente', azione: () => collegaVideo(s) }], 'Sorgente audio');
  const ora = !!s.video, segno = attivo => attivo ? ' ✓' : '';
  menu([
    { etichetta: 'Suono sintetico' + segno(!ora), icona: 'volume', azione: () => ora && cambiaSorgente(s, 'sintetico') },
    { etichetta: 'Video YouTube' + segno(ora), icona: 'sorgente', azione: () => !ora && cambiaSorgente(s, 'youtube') },
    { etichetta: 'Sincronizza il video' + (s.stato.syncDaControllare ? ' (da controllare)' : ''), icona: 'conto', azione: () => entraSincro(s) },
    { etichetta: 'Cambia video', icona: 'brano', azione: () => collegaVideo(s) },
    { etichetta: 'Scollega il video', icona: 'chiudi', pericolo: true, azione: async () => {
      if (!await conferma('Scollegare il video?', 'Il collegamento e la sincronizzazione di questo brano verranno cancellati.', 'Scollega')) return;
      try { await s.salvaSync?.salva(); await dati.eliminaSync(s.id); } catch (e) { return avviso(e.message, true); }
      if (sessione !== s) return;
      s.sync = s.salvaSync = null;
      cambiaSorgente(s, 'sintetico');
    } },
  ], 'Sorgente audio');
}

async function collegaVideo(s) {
  const v = await modulo('Video di YouTube', [{ nome: 'indirizzo', etichetta: 'Indirizzo del video (incollalo qui)', obbligatorio: true }], 'Collega');
  if (!v || sessione !== s) return;
  const id = idVideo(v.indirizzo);
  if (!id) return avviso('Non riconosco questo indirizzo di YouTube.', true);
  const stesso = s.sync?.video_id === id;
  if (!stesso && s.sync?.punti.length && !await conferma('Cambiare video?', 'I punti di sincronizzazione valgono per il video di prima: verranno cancellati.', 'Cambia')) return;
  const punti = stesso ? s.sync.punti : [];
  try { await s.salvaSync?.salva(); await dati.salvaSync(s.id, id, punti); } catch (e) { return avviso(e.message, true); }
  if (sessione !== s) return;
  impostaSync(s, { video_id: id, punti });
  s.stato.syncDaControllare = false;
  cambiaSorgente(s, 'youtube');
}

function cambiaSorgente(s, sorgente) {
  if (sessione !== s) return;
  pannello(null);
  s.stato.sorgente = sorgente;
  ricorda();
  smonta(s);
  $('#scorre').scrollTo(0, 0);
  collega(s);
}

function entraSincro(s) {
  if (s.parte) return avviso('Per sincronizzare torna al brano intero.');
  if (!s.video) return avviso(s.stato.sorgente === 'youtube' ? 'Aspetta che il video sia pronto.' : 'Passa prima alla sorgente «Video YouTube».');
  if (!s.pronto) return avviso('Aspetta che il video sia pronto.');
  s.api.pause();
  s.corsa = null;
  s.loopSincro = s.stato.loop;           // mentre si sincronizza il loop è sospeso
  s.stato.loop = null;
  applicaLoop();
  s.video.muto = true;                   // sincronizzando, il video si muove solo quando lo chiedi tu
  s.sincro = creaSincro($('#sincro'), {
    passaggi: passaggiSuonati(s.api.tickCache.masterBars), punti: s.sync.punti,
    ora: () => s.video.ora(), vai: ms => s.video.vai(ms), fine: () => pannello(null),
    cambiati: punti => {
      s.sync.punti = punti;
      s.salvaSync.segna();
      applicaPunti(s);
      if (s.stato.syncDaControllare) { s.stato.syncDaControllare = false; ricorda(); }
    },
  });
  pannello('sync');
  disegnaStato();
}

function esciSincro(s) {
  s.sincro = null;
  $('#sincro').replaceChildren();
  s.salvaSync?.salva();
  s.stato.loop = s.loopSincro;
  if (s.pronto) applicaLoop();
  if (s.video) s.video.muto = false;
  disegnaStato();
}

/** Il riquadro del video: si ridimensiona trascinando l'angolo (o toccandolo) e si può ridurre quando non suona. */
function avviaRiquadro() {
  const riquadro = $('#video'), presa = $('#video-misura'), MISURE = [356, 480, 640];
  const larghezza = w => {
    const max = Math.max(MISURE[0], Math.min(960, $('.foglio').clientWidth - 16));
    const v = Math.round(Math.min(max, Math.max(MISURE[0], w)));
    riquadro.style.width = v + 'px';
    try { localStorage.setItem('guitarslice.video', v); } catch (e) {}
  };
  let w0 = MISURE[0];
  try { w0 = +localStorage.getItem('guitarslice.video') || w0; } catch (e) {}
  riquadro.style.width = w0 + 'px';
  let da = null;
  presa.addEventListener('pointerdown', e => {
    da = { x: e.clientX, w: riquadro.offsetWidth, mosso: false };
    presa.setPointerCapture(e.pointerId);
    riquadro.classList.add('trascinando');
  });
  presa.addEventListener('pointermove', e => {
    if (!da || Math.abs(e.clientX - da.x) < 4 && !da.mosso) return;
    da.mosso = true;
    larghezza(da.w + da.x - e.clientX);
  });
  const lascia = () => {
    if (da && !da.mosso) larghezza(MISURE.find(m => m > riquadro.offsetWidth + 8) || MISURE[0]);
    da = null;
    riquadro.classList.remove('trascinando');
  };
  presa.addEventListener('pointerup', lascia);
  presa.addEventListener('pointercancel', () => { da = null; riquadro.classList.remove('trascinando'); });
  $('#video-riduci').addEventListener('click', () => riquadro.classList.toggle('ridotto'));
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
  if (s.sincro) pannello(null);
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
  segnaTraccia();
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
  if (s.sincro) return s.sincro.scegli(beat.voice.bar.index);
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
  if (sessione.sincro && (e.key.toLowerCase() === 't' || (e.key === 'Enter' && !e.target.matches('button, a')))) {
    e.preventDefault();
    if (!e.repeat) sessione.sincro.segna();
    return;
  }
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
