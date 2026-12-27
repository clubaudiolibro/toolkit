/* GuitarSlice — il loop sullo spartito: la parte fuori si attenua, maniglie ai bordi,
   trascinamento con il mouse per crearlo (con il dito la pagina scorre sempre). */
import { loopTra } from './pratica.js';
import { h } from './ui.js';

/** ctx: { api(), traccia(), loop(), cambia(loop), pronto() } */
export function creaLoop(spartito, scorre, ctx) {
  const strato = h('div', { class: 'veli', 'aria-hidden': 'true' });
  let bozza = null;                 // loop mentre lo si sta trascinando
  let presa = null;                 // trascinamento in corso
  let ignoraClic = false;

  const foglio = () => spartito.querySelector('.at-surface');
  const notaA = e => {
    const r = foglio()?.getBoundingClientRect();
    const beat = r && ctx.api().boundsLookup?.getBeatAtPos(e.clientX - r.left, e.clientY - r.top);
    return beat ? { b: beat.voice.bar.index, t: beat.playbackStart, f: beat.playbackStart + beat.playbackDuration } : null;
  };

  /** x del bordo sinistro (o destro) della nota di confine, sulla traccia disegnata. */
  function bordo(limite, inizio, battuta) {
    const barra = ctx.api().score.tracks[ctx.traccia()].staves[0].bars[battuta.index];
    const note = barra.voices[0].beats.filter(n => !n.isEmpty);
    const tick = inizio ? limite.t : limite.f;
    const durata = barra.masterBar.calculateDuration();
    const b = battuta.lineAlignedBounds;
    if (inizio ? tick <= 0 : tick >= durata) return inizio ? battuta.realBounds.x : battuta.realBounds.x + battuta.realBounds.w;
    const dopo = note.find(n => n.playbackStart >= tick);
    const limiti = dopo && ctx.api().boundsLookup.findBeat(dopo);
    return limiti ? limiti.realBounds.x : b.x + b.w;
  }

  function disegna() {
    const loop = bozza || ctx.loop(), api = ctx.api(), sup = foglio();
    const limiti = api?.boundsLookup;
    if (!loop || !sup || !limiti) { strato.replaceChildren(); strato.remove(); return; }
    if (!strato.isConnected) spartito.append(strato);
    strato.style.left = sup.offsetLeft + 'px';
    strato.style.top = sup.offsetTop + 'px';

    const pezzi = [], scala = api.settings.display.scale;
    let inizio = null, fine = null;
    for (const sistema of limiti.staffSystems) for (const battuta of sistema.bars) {
      const riga = battuta.lineAlignedBounds, tutto = battuta.visualBounds, r = battuta.realBounds;
      // Giù fino ai gambi; in su quel tanto che copre i numeri sulla corda alta. In fondo alla prima riga di spartito c'è
      // la firma «alphaTab.net», almeno 4,5 punti sopra il rigo: lì ci si ferma a 4, perché non va coperta nemmeno in
      // parte (licenza). Per lo stesso motivo i pomelli delle maniglie stanno in basso.
      const prima = limiti.staffSystems[0].bars, ultima = prima[prima.length - 1].realBounds;
      const firma = sistema === limiti.staffSystems[0] && r.x + r.w > ultima.x + ultima.w - 120 * scala;
      const alto = riga.y - (firma ? 4 : 7) * scala;
      const basso = Math.max(tutto.y + tutto.h, riga.y + riga.h + 30 * scala);
      const velo = (x1, x2) => x2 - x1 > 0.5 && pezzi.push(h('div', { class: 'velo', style: `left:${x1}px;top:${alto}px;width:${x2 - x1}px;height:${basso - alto}px` }));
      const i = battuta.index, sx = r.x, dx = r.x + r.w;
      if (i < loop.da.b || i > loop.a.b) { velo(sx, dx); continue; }
      if (i === loop.da.b) { const x = bordo(loop.da, true, battuta); velo(sx, x); inizio = { x, alto, basso }; }
      if (i === loop.a.b) { const x = bordo(loop.a, false, battuta); velo(x, dx); fine = { x, alto, basso }; }
    }
    for (const [punto, quale] of [[inizio, 'da'], [fine, 'a']]) {
      if (!punto) continue;
      pezzi.push(h('div', { class: 'maniglia maniglia-' + quale, 'data-quale': quale, style: `left:${punto.x}px;top:${punto.alto}px;height:${punto.basso - punto.alto}px` }, h('i')));
    }
    strato.replaceChildren(...pezzi);
  }

  /* ---------- trascinamento ---------- */
  let scorrimento = null;
  function scorriAiBordi(e) {
    const r = scorre.getBoundingClientRect();
    const passo = (v, min, max) => v < min + 40 ? -14 : v > max - 40 ? 14 : 0;
    const dx = passo(e.clientX, r.left, r.right), dy = passo(e.clientY, r.top, r.bottom);
    clearInterval(scorrimento);
    scorrimento = dx || dy ? setInterval(() => { scorre.scrollBy(dx, dy); muovi(presa.ultimo); }, 40) : null;
  }

  function muovi(e) {
    if (!presa) return;
    const n = notaA(e);
    if (!n) return;
    if (presa.quale) {                          // una maniglia: l'altro capo resta fermo (e non si scavalca)
      const l = presa.loop;
      const fermo = presa.quale === 'da' ? { b: l.a.b, t: l.a.f - 1, f: l.a.f } : { b: l.da.b, t: l.da.t, f: l.da.t + 1 };
      const oltre = presa.quale === 'da' ? (n.b > fermo.b || (n.b === fermo.b && n.t > fermo.t)) : (n.b < fermo.b || (n.b === fermo.b && n.t < fermo.t));
      if (oltre) return;
      bozza = presa.quale === 'da' ? { da: { b: n.b, t: n.t }, a: l.a } : { da: l.da, a: { b: n.b, f: n.f } };
    } else {
      bozza = loopTra(presa.nota, n);
    }
    disegna();
  }

  function lascia(e) {
    if (!presa) return;
    clearInterval(scorrimento);
    const nuovo = bozza;
    if (!presa.quale && presa.attivo) { ignoraClic = true; setTimeout(() => { ignoraClic = false; }, 0); }
    presa = bozza = null;
    if (nuovo && e.type !== 'pointercancel') ctx.cambia(nuovo);
    else disegna();
  }

  spartito.addEventListener('pointerdown', e => {
    if (!ctx.pronto() || e.button !== 0) return;
    const maniglia = e.target.closest('.maniglia');
    if (maniglia) {
      presa = { quale: maniglia.dataset.quale, loop: ctx.loop(), attivo: true, ultimo: e };
    } else if (e.pointerType === 'mouse') {
      const nota = notaA(e);
      if (!nota) return;
      presa = { nota, x: e.clientX, y: e.clientY, attivo: false, ultimo: e };
    } else return;
    e.preventDefault();
  });
  window.addEventListener('pointermove', e => {
    if (!presa) return;
    presa.ultimo = e;
    if (!presa.attivo && Math.hypot(e.clientX - presa.x, e.clientY - presa.y) < 8) return;
    presa.attivo = true;
    scorriAiBordi(e);
    muovi(e);
  });
  window.addEventListener('pointerup', lascia);
  window.addEventListener('pointercancel', lascia);

  return {
    disegna,
    /** true se il clic in arrivo è la coda di un trascinamento. */
    trascinato: () => ignoraClic,
    chiudi() { clearInterval(scorrimento); presa = bozza = null; strato.replaceChildren(); strato.remove(); },
  };
}
