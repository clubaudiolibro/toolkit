/* GuitarSlice — funzioni pure per esercitarsi: loop, velocità progressiva, memoria del brano.
   Un loop è scritto sulle battute dello spartito (non sul tempo di riproduzione):
   { da: { b, t }, a: { b, f } } = dalla battuta b al tick t, fino alla battuta b al tick f (escluso). */

export const VEL_MIN = 25, VEL_MAX = 200;
const tra = (v, min, max, base) => Number.isFinite(+v) && v !== null && v !== '' ? Math.min(max, Math.max(min, +v)) : base;

const prima = (x, y) => x.b < y.b || (x.b === y.b && x.t <= y.t);
/** Loop fra due punti {b, t, f} (due note), in qualunque ordine siano stati presi. */
export function loopTra(x, y) {
  const [p, u] = prima(x, y) ? [x, y] : [y, x];
  return { da: { b: p.b, t: p.t }, a: { b: u.b, f: p.b === u.b ? Math.max(p.f, u.f) : u.f } };
}

/**
 * Il loop nella sequenza suonata (con i ritornelli una battuta compare più volte).
 * passaggi: [{ start, indice }] nell'ordine di esecuzione. Si sceglie il passaggio della prima battuta più vicino
 * a `tick`, poi il primo passaggio successivo dell'ultima.
 */
export function intervalloTick(loop, passaggi, tick = 0) {
  let i = -1;
  passaggi.forEach((p, n) => { if (p.indice === loop.da.b && (i < 0 || Math.abs(p.start - tick) < Math.abs(passaggi[i].start - tick))) i = n; });
  if (i < 0) return null;
  let fine = passaggi.slice(i).find(p => p.indice === loop.a.b);
  if (!fine) {                                  // l'ultima battuta si suona solo prima della prima: si riparte dall'inizio
    i = passaggi.findIndex(p => p.indice === loop.da.b);
    fine = passaggi.slice(i).find(p => p.indice === loop.a.b);
  }
  if (!fine) return null;
  return { startTick: passaggi[i].start + loop.da.t, endTick: fine.start + loop.a.f };
}

/** Una parte (battute da..a) nella sequenza suonata: con tutti i passaggi dei ritornelli che stanno al suo interno. */
export function trattoParte(da, a, passaggi, durataUltima) {
  const i = passaggi.findIndex(p => p.indice === da);
  if (i < 0) return null;
  let fine = null;
  for (let j = i; j < passaggi.length && passaggi[j].indice >= da && passaggi[j].indice <= a; j++) if (passaggi[j].indice === a) fine = passaggi[j];
  fine ||= passaggi.slice(i).find(p => p.indice === a);
  return fine ? { startTick: passaggi[i].start, endTick: fine.start + durataUltima } : null;
}

/** Velocità del giro numero `giro` (da 0). p = { da, a, passo, ripetizioni } */
export function velocitaProgressiva(p, giro) {
  const salite = Math.floor(giro / p.ripetizioni), verso = p.a >= p.da ? 1 : -1;
  const v = p.da + verso * salite * p.passo;
  return verso > 0 ? Math.min(p.a, v) : Math.max(p.a, v);
}

export const progressivaValida = p => ({
  da: tra(p?.da, VEL_MIN, VEL_MAX, 60), a: tra(p?.a, VEL_MIN, VEL_MAX, 100),
  passo: tra(p?.passo, 1, 50, 5), ripetizioni: Math.round(tra(p?.ripetizioni, 1, 50, 3)),
});

function loopValido(l, battute) {
  const n = v => Number.isInteger(v) && v >= 0;
  if (!l || !n(l.da?.b) || !n(l.da?.t) || !n(l.a?.b) || !n(l.a?.f)) return null;
  return l.da.b <= l.a.b && l.a.b < battute ? l : null;
}

/** Ciò che si ricorda di un brano: i dati salvati, controllati, sopra i valori di partenza. */
export function ripristina(salvati, base, { tracce, battute }) {
  const s = salvati || {}, si = (v, d) => typeof v === 'boolean' ? v : d;
  return {
    velocita: tra(s.velocita, VEL_MIN, VEL_MAX, base.velocita),
    traccia: Number.isInteger(s.traccia) && s.traccia >= 0 && s.traccia < tracce ? s.traccia : base.traccia,
    zoom: tra(s.zoom, 0.7, 1.7, base.zoom),
    vista: s.vista === 'riga' || s.vista === 'pagina' ? s.vista : base.vista,
    pentagramma: si(s.pentagramma, base.pentagramma),
    segui: si(s.segui, base.segui),
    volume: tra(s.volume, 0, 150, base.volume),
    sorgente: s.sorgente === 'youtube' ? 'youtube' : 'sintetico',
    syncDaControllare: s.syncDaControllare === true,
    metronomo: si(s.metronomo, false),
    conto: si(s.conto, false),
    loop: loopValido(s.loop, battute),
    progressiva: progressivaValida(s.progressiva),
    daControllare: Array.isArray(s.daControllare) ? s.daControllare.filter(x => typeof x === 'string') : [],
    mixer: Array.from({ length: tracce }, (_, i) => ({
      v: tra(s.mixer?.[i]?.v, 0, 150, 100), m: s.mixer?.[i]?.m === true, s: s.mixer?.[i]?.s === true,
    })),
  };
}
