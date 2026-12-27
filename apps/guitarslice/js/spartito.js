/* GuitarSlice — tutto ciò che riguarda alphaTab (versione 1.9.0, copia in ../vendor/alphatab).
   alphaTab disegna solo lo spartito: qui colori, spaziature e scelta dei righi. */
import * as alphaTab from '../vendor/alphatab/alphaTab.min.mjs';
export { alphaTab };

const BASE = new URL('../vendor/alphatab/', import.meta.url).href;
export const ZOOM = [0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.35, 1.5, 1.7];

/** Legge un file Guitar Pro. Lancia un errore se non è valido. */
export function leggiSpartito(bytes) {
  const s = new alphaTab.Settings();
  s.importer.encoding = 'windows-1252';   // i file gp3/4/5 non sono in UTF-8 (accenti)
  return alphaTab.importer.ScoreLoader.loadScoreFromBytes(bytes, s);
}

/* alphaTab capisce solo #rrggbb e rgba(): si leggono le variabili del tema e si convertono */
function colore(variabile, opacita = 1) {
  const sonda = document.createElement('i');
  sonda.style.color = `var(${variabile})`;
  document.body.append(sonda);
  const css = getComputedStyle(sonda).color;
  sonda.remove();
  const tela = document.createElement('canvas');
  tela.width = tela.height = 1;
  const g = tela.getContext('2d', { willReadFrequently: true });
  g.fillStyle = css;
  g.fillRect(0, 0, 1, 1);
  const [r, v, b] = g.getImageData(0, 0, 1, 1).data;
  return `rgba(${r},${v},${b},${opacita})`;
}

/* Sulla carta: sempre nero su bianco, qualunque sia il tema. */
const CARTA = { '--tk-muted': '80,80,80', '--tk-faint': '110,110,110', '--tk-text': '17,17,17' };
const colorePerCarta = (variabile, opacita = 1) => `rgba(${CARTA[variabile]},${opacita})`;

const CARATTERE = '"Atkinson Hyperlegible Next", sans-serif';
// scritte che alphaTab di suo mette in un carattere con le grazie (accordatura, finali, sezioni, indicazioni…)
const SCRITTE = { GuitarTuning: '400 12px', EffectAlternateEndings: '700 13px', EffectMarker: '700 14px', EffectDirections: '700 13px',
  EffectBeatTimer: '400 12px', EffectFingering: '400 12px', RepeatCount: '700 12px' };
function risorse(carta = false) {
  const col = carta ? colorePerCarta : colore;
  return {
    // la firma «alphaTab.net» è disegnata con questo colore e deve restare leggibile (licenza): non schiarire oltre
    staffLineColor: col('--tk-muted', 0.55),
    barSeparatorColor: col('--tk-muted', 0.38),
    barNumberColor: col('--tk-faint'),
    mainGlyphColor: col('--tk-text'),
    secondaryGlyphColor: col('--tk-text', 0.5),
    scoreInfoColor: col('--tk-muted'),
    tablatureFont: `700 14px ${CARATTERE}`,
    graceFont: `700 11px ${CARATTERE}`,
    barNumberFont: `400 11px ${CARATTERE}`,
    fretboardNumberFont: `400 11px ${CARATTERE}`,
    effectFont: `italic 400 12px ${CARATTERE}`,
    markerFont: `700 14px ${CARATTERE}`,
    wordsFont: `400 13px ${CARATTERE}`,
    titleFont: `800 24px ${CARATTERE}`,
    subTitleFont: `400 14px ${CARATTERE}`,
    elementFonts: new Map(Object.entries(SCRITTE).map(([n, f]) => [alphaTab.NotationElement[n], `${f} ${CARATTERE}`])),
  };
}

/** Attende il carattere: alphaTab misura le scritte mentre disegna. */
export async function caratterePronto() {
  if (!document.fonts) return;
  await Promise.all(['400 14px', '700 14px'].map(p => document.fonts.load(`${p} "Atkinson Hyperlegible Next"`))).catch(() => {});
}

/** Quali righi mostrare: tablatura (con il ritmo) per gli strumenti a corde, pentagramma a richiesta o quando è l'unico possibile. */
export function preparaRighi(score, pentagramma) {
  for (const traccia of score.tracks) for (const rigo of traccia.staves) {
    const corde = !rigo.isPercussion && rigo.tuning.length > 0;
    rigo.showTablature = corde;
    rigo.showStandardNotation = !corde || pentagramma;
    rigo.showSlash = false;
    rigo.showNumbered = false;
  }
}

const disposizione = vista => vista === 'riga' ? alphaTab.LayoutMode.Horizontal : alphaTab.LayoutMode.Page;

const notazione = () => ({
  rhythmMode: alphaTab.TabRhythmMode.ShowWithBars,
  rhythmHeight: 22,
  // titolo e artista sono nella barra in alto (e, nell'esportazione, li scrive esporta.js)
  elements: new Map(['ScoreTitle', 'ScoreSubTitle', 'ScoreArtist', 'ScoreAlbum', 'ScoreWords', 'ScoreMusic', 'ScoreWordsAndMusic', 'ScoreCopyright', 'TrackNames']
    .map(n => [alphaTab.NotationElement[n], false])),
});
const caratteri = () => ({
  fontDirectory: BASE + 'font/',
  smuflFontSources: new Map([[alphaTab.FontFileFormat.Woff2, BASE + 'font/Bravura.woff2']]),
});

/**
 * Disegna una traccia su tela, fuori dallo schermo, larga `larghezza` pixel.
 * → { pezzi: [{ tela, x, y }], altezza, righe: [{ y, h }] } (in pixel)
 */
export async function disegnaPerStampa(score, larghezza, { traccia, intervallo }) {
  const densita = window.devicePixelRatio || 1;          // alphaTab la moltiplica da sé: la si compensa
  const posto = document.createElement('div');
  posto.style.cssText = `position:fixed;left:-20000px;top:0;width:${larghezza / densita}px`;
  posto.setAttribute('aria-hidden', 'true');
  document.body.append(posto);
  let api;
  try {
    api = new alphaTab.AlphaTabApi(posto, {
      core: { ...caratteri(), engine: 'html5', enableLazyLoading: false, useWorkers: false },
      importer: { encoding: 'windows-1252' },
      display: {
        layoutMode: alphaTab.LayoutMode.Page, scale: 2.1 / densita, stretchForce: 1.15, padding: [16, 0],
        systemPaddingTop: 14, systemPaddingBottom: 14, resources: risorse(true),
        startBar: intervallo ? intervallo.da + 1 : 1, barCount: intervallo ? intervallo.a - intervallo.da + 1 : -1,
      },
      notation: notazione(),
      player: { playerMode: alphaTab.PlayerMode.Disabled },
    });
    await new Promise((ok, no) => {
      const scadenza = setTimeout(() => no(new Error('Non riesco a disegnare lo spartito.')), 60000);
      api.postRenderFinished.on(() => { clearTimeout(scadenza); ok(); });
      api.error.on(e => { clearTimeout(scadenza); console.warn(e); no(new Error('Non riesco a disegnare lo spartito.')); });
      api.renderScore(score, [traccia]);
    });
    await new Promise(ok => setTimeout(ok, 50));
    const pezzi = [...posto.querySelectorAll('.at-surface > div')].flatMap(d => {
      const t = d.querySelector('canvas');
      return t ? [{ tela: t, x: Math.round(parseFloat(d.style.left) * densita), y: Math.round(parseFloat(d.style.top) * densita) }] : [];
    });
    if (!pezzi.length) throw new Error('Non riesco a disegnare lo spartito.');
    const righe = api.boundsLookup.staffSystems.map(r => ({ y: r.visualBounds.y * densita, h: r.visualBounds.h * densita }));
    return { pezzi, righe, altezza: Math.max(...pezzi.map(p => p.y + p.tela.height)) };
  } finally {
    // le tele restano in memoria finché servono; il lettore si chiude subito
    try { api?.destroy(); } catch (e) { console.warn(e); }
    posto.remove();
  }
}

/**
 * Crea il lettore dentro `elemento`; `scorre` è il contenitore che scorre.
 * opzioni: { zoom, vista: 'pagina'|'riga', segui, intervallo: {da, a} (indici di battuta) | null = tutto }
 */
export function creaLettore(elemento, scorre, opzioni, conVideo = false) {
  const api = new alphaTab.AlphaTabApi(elemento, {
    core: caratteri(),
    importer: { encoding: 'windows-1252' },
    display: {
      layoutMode: disposizione(opzioni.vista),
      scale: opzioni.zoom,
      startBar: opzioni.intervallo ? opzioni.intervallo.da + 1 : 1,
      barCount: opzioni.intervallo ? opzioni.intervallo.a - opzioni.intervallo.da + 1 : -1,
      stretchForce: 1.15,
      padding: [20, 12],
      systemPaddingTop: 14,
      systemPaddingBottom: 14,
      resources: risorse(),
    },
    notation: notazione(),
    player: {
      // con il video l'audio è quello di YouTube: alphaTab segue il tempo che gli si passa
      playerMode: conVideo ? alphaTab.PlayerMode.EnabledExternalMedia : alphaTab.PlayerMode.EnabledSynthesizer,
      ...(conVideo ? {} : { soundFont: BASE + 'soundfont/sonivox.sf3' }),
      scrollElement: scorre,
      scrollMode: opzioni.segui ? alphaTab.ScrollMode.Continuous : alphaTab.ScrollMode.Off,
      scrollOffsetY: -24,
      scrollOffsetX: -80,
      enableUserInteraction: false,   // tocco e trascinamento li gestisce GuitarSlice (un dito scorre la pagina)
    },
  });

  return {
    api,
    /** Applica vista, zoom, scorrimento e colori del tema correnti. */
    aggiorna(o) {
      const s = api.settings;
      s.display.layoutMode = disposizione(o.vista);
      s.display.scale = o.zoom;
      s.display.startBar = o.intervallo ? o.intervallo.da + 1 : 1;
      s.display.barCount = o.intervallo ? o.intervallo.a - o.intervallo.da + 1 : -1;
      s.player.scrollMode = o.segui ? alphaTab.ScrollMode.Continuous : alphaTab.ScrollMode.Off;
      s.fillFromJson({ display: { resources: risorse() } });
      api.updateSettings();
      api.render();
    },
  };
}
