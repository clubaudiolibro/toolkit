/* GuitarSlice — sincronizzazione con un video: funzioni pure.
   Un punto è { b: battuta, o: quante volte è già stata suonata, ms: istante nel video }.
   Bastano pochi punti: gli altri si ricavano seguendo la velocità scritta nello spartito. */

/** L'identificativo del video da un indirizzo di YouTube (o dall'identificativo stesso); null se non è valido. */
export function idVideo(testo) {
  const t = String(testo || '').trim(), id = /^[\w-]{11}$/;
  if (id.test(t)) return t;
  let u;
  try { u = new URL(/^https?:\/\//i.test(t) ? t : 'https://' + t); } catch (e) { return null; }
  const sito = u.hostname.replace(/^(www|m|music)\./, ''), pezzi = u.pathname.split('/').filter(Boolean);
  const v = sito === 'youtu.be' ? pezzi[0]
    : sito === 'youtube.com' || sito === 'youtube-nocookie.com'
      ? (u.searchParams.get('v') || (['shorts', 'embed', 'live', 'v'].includes(pezzi[0]) ? pezzi[1] : null))
      : null;
  return v && id.test(v) ? v : null;
}

/** Millisecondi dall'inizio del brano a un certo punto, con i cambi di velocità. lista = tickCache.masterBars */
export function millisecondi(lista, tick) {
  let ms = 0, bpm = 120, da = 0;
  for (const m of lista) for (const c of m.tempoChanges) {
    if (c.tick >= tick) return ms + (tick - da) * 60000 / (bpm * 960);
    ms += (c.tick - da) * 60000 / (bpm * 960); da = c.tick; bpm = c.tempo;
  }
  return ms + (tick - da) * 60000 / (bpm * 960);
}

/** Le battute nell'ordine in cui si suonano: [{ b, o, volte, t }] (t = millisecondi scritti nello spartito). */
export function passaggiSuonati(lista) {
  const viste = new Map();
  const passi = lista.map(m => {
    const b = m.masterBar.index, o = viste.get(b) || 0;
    viste.set(b, o + 1);
    return { b, o, t: millisecondi(lista, m.start) };
  });
  return passi.map(p => ({ ...p, volte: viste.get(p.b) }));
}

export const nomePassaggio = p => `Battuta ${p.b + 1}` + (p.volte > 1 ? ` · ${p.o + 1}ª volta` : '');

/** Aggiunge o sposta un punto. */
export const conPunto = (punti, p, ms) => [...punti.filter(x => x.b !== p.b || x.o !== p.o), { b: p.b, o: p.o, ms: Math.max(0, Math.round(ms)) }]
  .sort((x, y) => x.ms - y.ms);
export const senzaPunto = (punti, p) => punti.filter(x => x.b !== p.b || x.o !== p.o);
export const spostaTutti = (punti, quanto) => punti.map(x => ({ ...x, ms: Math.max(0, x.ms + quanto) }));

export const puntiValidi = punti => Array.isArray(punti)
  ? punti.filter(p => Number.isInteger(p?.b) && Number.isInteger(p?.o) && Number.isFinite(p?.ms) && p.b >= 0 && p.o >= 0 && p.ms >= 0) : [];

/** Un istante per ogni battuta suonata: i punti messi restano, gli altri si calcolano. Sempre crescenti. */
export function completa(punti, passaggi) {
  const noti = [];
  for (const [i, p] of passaggi.entries()) {
    const x = punti.find(q => q.b === p.b && q.o === p.o);
    if (x && (!noti.length || x.ms > noti[noti.length - 1].ms)) noti.push({ i, t: p.t, ms: x.ms });   // fuori ordine: si ignora
  }
  const resa = (x, y) => (y.ms - x.ms) / (y.t - x.t);
  let prima = -1, n = -1;
  return passaggi.map((p, i) => {
    while (n + 1 < noti.length && noti[n + 1].i <= i) n++;
    const a = noti[n], z = noti[n + 1];
    let ms;
    if (!noti.length) ms = p.t;
    else if (a && z) ms = a.ms + (p.t - a.t) * resa(a, z);
    else if (a) ms = a.ms + (p.t - a.t) * (n ? resa(noti[n - 1], a) : 1);
    else ms = z.ms - (z.t - p.t) * (noti.length > 1 ? resa(noti[0], noti[1]) : 1);
    ms = prima = Math.max(Math.round(ms), prima + 1);
    return { b: p.b, o: p.o, ms };
  });
}

/** 83450 → «1:23.45» */
export function istante(ms) {
  const c = Math.max(0, Math.round(ms / 10)), m = Math.floor(c / 6000);
  return `${m}:${String(Math.floor(c / 100) % 60).padStart(2, '0')}.${String(c % 100).padStart(2, '0')}`;
}

/* ---------- velocità del video: solo quelle che YouTube offre ---------- */
export const piuVicina = (elenco, v) => elenco.reduce((a, b) => Math.abs(b - v) < Math.abs(a - v) ? b : a);
export function vicinaNelVerso(elenco, v, verso) {
  const l = [...elenco].sort((a, b) => a - b);
  return (verso > 0 ? l.find(x => x > v) : [...l].reverse().find(x => x < v)) ?? v;
}
/** Le velocità da percorrere, da `da` ad `a`. */
export function scalaProgressiva(elenco, da, a) {
  const min = Math.min(da, a), max = Math.max(da, a);
  const l = elenco.filter(x => x >= min && x <= max).sort((x, y) => da <= a ? x - y : y - x);
  return l.length ? l : [piuVicina(elenco, da)];
}
