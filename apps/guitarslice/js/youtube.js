/* GuitarSlice — il video di YouTube (IFrame Player API) e il «gestore» con cui alphaTab lo comanda. */
import { h } from './ui.js';

let api = null;
function caricaApi() {
  if (window.YT?.Player) return Promise.resolve();
  return api ||= new Promise((ok, no) => {
    const s = h('script', { src: 'https://www.youtube.com/iframe_api' });
    const fallito = () => { api = null; s.remove(); no(new Error('YouTube non risponde: controlla la connessione.')); };
    const scadenza = setTimeout(fallito, 15000);
    window.onYouTubeIframeAPIReady = () => { clearTimeout(scadenza); ok(); };
    s.onerror = () => { clearTimeout(scadenza); fallito(); };
    document.head.append(s);
  });
}

const ERRORI = { 2: 'L’indirizzo del video non è valido.', 100: 'Il video non esiste più o è privato.',
  101: 'Chi ha pubblicato questo video non permette di vederlo fuori da YouTube.', 150: 'Chi ha pubblicato questo video non permette di vederlo fuori da YouTube.' };

/**
 * Mette il video dentro `dove`.
 * eventi: { suona(), ferma(), tempo(ms), velocita(v), errore(testo) }
 */
export async function creaVideo(dove, videoId, eventi) {
  await caricaApi();
  const posto = h('div');
  dove.replaceChildren(posto);
  let yt, orologio = null, sospeso = null, attesa = null, chiuso = false;

  await new Promise((ok, no) => {
    const scadenza = setTimeout(() => no(new Error('Il video non si carica.')), 20000);
    yt = new window.YT.Player(posto, {
      videoId, width: '100%', height: '100%',
      playerVars: { playsinline: 1, rel: 0, origin: location.origin },
      events: {
        onReady: () => { clearTimeout(scadenza); ok(); },
        onError: e => { clearTimeout(scadenza); const t = ERRORI[e.data] || 'Il video non si può riprodurre.'; no(new Error(t)); if (!chiuso) eventi.errore(t); },
        onStateChange: e => cambio(e.data),
        onPlaybackRateChange: e => { if (!chiuso) eventi.velocita(e.data); },
      },
    });
  }).catch(e => { try { yt.destroy(); } catch (x) {} throw e; });

  const stato = () => yt.getPlayerState();
  const avviato = () => [1, 2, 3].includes(stato());          // suona, in pausa, carica
  const ora = () => (sospeso ?? yt.getCurrentTime() * 1000);

  function salta(ms) {
    attesa = { ms, fino: performance.now() + 1500 };
    yt.seekTo(ms / 1000, true);
  }
  /* Subito dopo un salto YouTube dà ancora per un attimo il tempo di prima: lo si ignora. */
  function batti() {
    const t = yt.getCurrentTime() * 1000;
    if (attesa && Math.abs(t - attesa.ms) > 1500 && performance.now() < attesa.fino) return;
    attesa = null;
    eventi.tempo(t);
  }
  function cambio(s) {
    if (chiuso) return;
    clearInterval(orologio);
    if (s === 1) {                                            // suona
      if (sospeso !== null) { const t = sospeso; sospeso = null; salta(t); }
      orologio = setInterval(batti, 50);
      eventi.suona();
    } else if (s === 2 || s === 0) {                          // pausa o fine
      batti();
      eventi.ferma();
    }
  }

  return {
    muto: false,                       // true: i salti chiesti da alphaTab si ignorano (mentre si sincronizza)
    ora,
    vai(ms) { if (avviato()) salta(ms); else sospeso = ms; },
    velocitaDisponibili: () => yt.getAvailablePlaybackRates(),
    get gestore() {
      const v = this;
      return {
        get backingTrackDuration() { return yt.getDuration() * 1000; },
        get playbackRate() { return yt.getPlaybackRate(); },
        set playbackRate(x) { yt.setPlaybackRate(x); },
        get masterVolume() { return yt.getVolume() / 100; },
        set masterVolume(x) { yt.setVolume(Math.round(Math.min(1, x) * 100)); },
        // seekTo farebbe partire un video mai avviato: in quel caso il salto si fa al primo «play»
        seekTo(ms) { if (!v.muto && !chiuso) v.vai(ms); },
        play() { if (sospeso !== null) { const t = sospeso; sospeso = null; salta(t); } yt.playVideo(); },
        pause() { if (!chiuso) yt.pauseVideo(); },
      };
    },
    distruggi() {
      chiuso = true;
      clearInterval(orologio);
      try { yt.destroy(); } catch (e) {}
      dove.replaceChildren();
    },
  };
}
