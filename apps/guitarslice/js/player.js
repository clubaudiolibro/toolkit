/* GuitarSlice — schermata del player: spartito, barra in alto, barra di controllo, pannello laterale. */
import * as dati from './dati.js';
import { orologio } from './brani.js';
import { alphaTab, ZOOM, leggiSpartito, preparaRighi, caratterePronto, creaLettore } from './spartito.js';
import { $, h, icona, avviso } from './ui.js';

const VEL_MIN = 25, VEL_MAX = 200, VEL_PASSO = 5;

let sessione = null;   // il brano aperto: tutto ciò che lo riguarda sta qui e si butta via uscendo

export function avvia() {
  $('#btn-play').addEventListener('click', playPausa);
  $('#btn-inizio').addEventListener('click', () => sessione?.pronto && sessione.api.stop());
  $('#vel-meno').addEventListener('click', () => velocita(-VEL_PASSO));
  $('#vel-piu').addEventListener('click', () => velocita(VEL_PASSO));
  $('#vel-valore').addEventListener('click', () => velocita(null));
  $('#btn-volume').addEventListener('click', () => mostraVolume($('#volume-box').hidden));
  $('#volume').addEventListener('input', e => volume(+e.target.value));
  $('#btn-schermo').addEventListener('click', schermoIntero);
  $('#btn-impostazioni').addEventListener('click', () => pannello($('#pannello').hidden));
  $('#chiudi-pannello').addEventListener('click', () => pannello(false));
  $('#btn-preferito').addEventListener('click', preferito);
  $('#avanzamento').addEventListener('input', e => { if (sessione?.pronto) sessione.api.timePosition = +e.target.value; });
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
  document.addEventListener('click', e => { if (!e.target.closest('.volume')) mostraVolume(false); });
  document.addEventListener('fullscreenchange', () => {
    $('#btn-schermo').innerHTML = icona(document.fullscreenElement ? 'ridotto' : 'pieno');
  });
  document.addEventListener('visibilitychange', () => { if (sessione && document.visibilityState === 'visible') tieniAcceso(); });
  window.addEventListener('toolkit:theme', () => sessione?.lettore?.aggiorna(sessione.stato));

  const metti = (sel, nome) => { $(sel).innerHTML = icona(nome); };
  metti('#btn-indietro', 'indietro'); metti('#btn-impostazioni', 'impostazioni'); metti('#chiudi-pannello', 'chiudi');
  metti('#btn-inizio', 'inizio'); metti('#btn-play', 'play'); metti('#vel-meno', 'meno'); metti('#vel-piu', 'piu');
  metti('#zoom-meno', 'meno'); metti('#zoom-piu', 'piu'); metti('#btn-volume', 'volume'); metti('#btn-schermo', 'pieno');
}

/* ---------- apertura e chiusura ---------- */
export async function apri(id) {
  chiudi();
  const s = sessione = {
    pronto: false, fine: 0, tempo: 0, tick: 0, suona: false,
    stato: { velocita: 100, traccia: 0, zoom: window.innerWidth < 900 ? 1.1 : 1.2, vista: 'pagina', pentagramma: false, segui: true, volume: 100 },
  };
  intestazione(null);
  disegnaStato();
  messaggio('Apro il brano…');
  tieniAcceso();
  try {
    s.brano = await dati.leggiTablatura(id);
    if (sessione !== s) return;
    intestazione(s.brano);
    const [bytes] = await Promise.all([dati.scaricaFile(s.brano), caratterePronto()]);
    if (sessione !== s) return;
    try { s.score = leggiSpartito(bytes); } catch (e) { console.warn(e); throw new Error('Il file di questo brano non si riesce a leggere.'); }
    collega(s);
    dati.segnaAperta(id).catch(() => {});
  } catch (e) {
    if (sessione === s) messaggio(e.message, true);
  }
}

function collega(s) {
  s.lettore = creaLettore($('#spartito'), $('#scorre'), s.stato);
  const api = s.api = s.lettore.api;
  const mio = f => (...a) => { if (sessione === s) f(...a); };

  api.soundFontLoad.on(mio(e => { if (!s.pronto && e.total) $('#stato-audio').textContent = `Carico i suoni… ${Math.round(e.loaded / e.total * 100)}%`; }));
  api.playerReady.on(mio(() => {
    s.pronto = true;
    api.playbackSpeed = s.stato.velocita / 100;
    api.masterVolume = s.stato.volume / 100;
    $('#stato-audio').textContent = '';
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
  api.error.on(mio(e => { console.error(e); avviso('Qualcosa non ha funzionato nel disegnare lo spartito.', true); }));

  s.stato.traccia = Math.max(0, s.score.tracks.findIndex(t => !t.isPercussion && t.staves.some(r => r.tuning.length)));
  preparaRighi(s.score, s.stato.pentagramma);
  api.renderScore(s.score, [s.stato.traccia]);
  disegnaTracce();
}

export function chiudi() {
  const s = sessione;
  if (!s) return;
  sessione = null;
  rilascia();
  pannello(false);
  mostraVolume(false);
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
  if (!s.pronto) $('#stato-audio').textContent = 'Carico i suoni…';
  for (const id of ['#btn-inizio', '#avanzamento']) $(id).disabled = !s.pronto;
  $('#vel-valore').textContent = s.stato.velocita + '%';
  $('#vel-meno').disabled = s.stato.velocita <= VEL_MIN;
  $('#vel-piu').disabled = s.stato.velocita >= VEL_MAX;
  $('#volume').value = s.stato.volume;
  $('#btn-volume').innerHTML = icona(s.stato.volume ? 'volume' : 'muto');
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

function avanzamento() {
  const s = sessione, barra = $('#avanzamento'), i = indiceSuonato(s);
  barra.max = Math.round(s.fine);
  barra.value = Math.round(s.tempo);
  linea(s.fine ? s.tempo / s.fine : 0);
  const n = i < 0 ? 1 : s.api.tickCache.masterBars[i].masterBar.index + 1;
  $('#battuta').textContent = 'Battuta ' + n;
  $('#tempo').textContent = orologio(s.tempo) + ' / ' + orologio(s.fine);
  barra.setAttribute('aria-valuetext', `Battuta ${n}, ${orologio(s.tempo)}`);
}

function disegnaTracce() {
  const s = sessione;
  $('#tracce').replaceChildren(...s.score.tracks.map((t, i) =>
    h('button', { type: 'button', class: 'traccia', 'aria-pressed': String(i === s.stato.traccia), onclick: () => {
      s.stato.traccia = i;
      s.api.renderTracks([s.score.tracks[i]]);
      disegnaTracce();
    } }, t.name || 'Traccia ' + (i + 1))));
}

/* ---------- comandi ---------- */
function playPausa() { if (sessione?.pronto) sessione.api.playPause(); }

function velocita(delta) {
  const s = sessione;
  if (!s) return;
  s.stato.velocita = delta === null ? 100 : Math.min(VEL_MAX, Math.max(VEL_MIN, s.stato.velocita + delta));
  if (s.pronto) s.api.playbackSpeed = s.stato.velocita / 100;
  disegnaStato();
}

function volume(v) {
  const s = sessione;
  if (!s) return;
  s.stato.volume = v;
  if (s.pronto) s.api.masterVolume = v / 100;
  disegnaStato();
}
function mostraVolume(si) {
  $('#volume-box').hidden = !si;
  $('#btn-volume').setAttribute('aria-expanded', String(si));
}

function cambia(chiave, valore) {
  const s = sessione;
  if (!s?.lettore || s.stato[chiave] === valore) return;
  s.stato[chiave] = valore;
  if (chiave === 'pentagramma') preparaRighi(s.score, valore);
  s.lettore.aggiorna(s.stato);
  disegnaStato();
}
function zoom(passo) {
  const s = sessione;
  if (!s) return;
  const i = ZOOM.findIndex(z => z >= s.stato.zoom);
  cambia('zoom', ZOOM[Math.min(ZOOM.length - 1, Math.max(0, i + passo))]);
}

function pannello(apri) {
  $('#pannello').hidden = !apri;
  $('#btn-impostazioni').setAttribute('aria-expanded', String(apri));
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
  if (!s?.pronto) return;
  const foglio = $('#spartito .at-surface');
  if (!foglio) return;
  const r = foglio.getBoundingClientRect();
  const beat = s.api.boundsLookup?.getBeatAtPos(e.clientX - r.left, e.clientY - r.top);
  if (!beat) return;
  // con i ritornelli: fra i passaggi di quella battuta si sceglie il più vicino a dove si è
  const passaggi = (s.api.tickCache?.masterBars || []).filter(m => m.masterBar.index === beat.voice.bar.index);
  if (!passaggi.length) return;
  const m = passaggi.reduce((a, b) => Math.abs(b.start - s.tick) < Math.abs(a.start - s.tick) ? b : a);
  s.api.tickPosition = m.start + beat.playbackStart;
}

/** Battuta precedente (o inizio di quella in corso) e successiva. */
function battuta(passo) {
  const s = sessione;
  if (!s?.pronto) return;
  const lista = s.api.tickCache?.masterBars, i = indiceSuonato(s);
  if (i < 0) return;
  const dentro = s.tick - lista[i].start > 480;   // oltre il primo quarto: «indietro» torna all'inizio di questa
  const j = Math.min(lista.length - 1, Math.max(0, passo < 0 && dentro ? i : i + passo));
  s.api.tickPosition = lista[j].start;
}

function tastiera(e) {
  if (!sessione || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
  if (e.target.matches('input:not([type=range]), textarea, select')) return;
  if (e.key === 'Escape') { pannello(false); mostraVolume(false); return; }
  const azioni = { ' ': playPausa, ArrowLeft: () => battuta(-1), ArrowRight: () => battuta(1),
    '+': () => velocita(VEL_PASSO), '-': () => velocita(-VEL_PASSO), '0': () => velocita(null) };
  const a = azioni[e.key];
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
