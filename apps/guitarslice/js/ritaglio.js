/* GuitarSlice — crea uno spartito nuovo con le sole battute scelte, lo esporta in .gp e controlla,
   rileggendolo, che non si sia perso niente. Nessun accesso a pagina o rete: riceve alphaTab come parametro. */

const TEMPO = 0, STRUMENTO = 2;      // tipi di automazione di alphaTab
const SLIDE_LEGATI = [1, 2];         // slide «shift» e «legato»: finiscono su un'altra nota

/** Gruppi di ritornello: [inizio, fine compresi gli eventuali finali alternativi]. */
export function ritornelli(battute) {
  const gruppi = [];
  let inizio = 0;
  for (let i = 0; i < battute.length; i++) {
    if (battute[i].isrepeatstart) inizio = i;
    if (battute[i].repeatcount > 0) {
      let fine = i;
      while (battute[fine + 1]?.alternateendings && !battute[fine + 1].isrepeatstart) fine++;
      gruppi.push([inizio, fine]);
      inizio = fine + 1;
      i = fine;
    } else if (battute[i].isrepeatstart) {
      const chiuso = battute.slice(i + 1).some((b, n) => b.repeatcount > 0 && !battute.slice(i + 1, i + 1 + n).some(x => x.isrepeatstart));
      if (!chiuso) gruppi.push([i, battute.length]);    // ritornello mai chiuso
    }
  }
  return gruppi;
}

/** Il tempo (bpm) in vigore all'inizio della battuta `n`. */
function tempoPrima(battute, n) {
  let t = 120;
  for (let i = 0; i < n; i++) for (const a of [...(battute[i].tempoautomations || [])].sort((x, y) => x.ratioposition - y.ratioposition)) if (a.type === TEMPO) t = a.value;
  return t;
}

const ogniNota = (score, da, a, f) => score.tracks.forEach(t => t.staves.forEach(r =>
  r.bars.slice(da, a + 1).forEach(barra => barra.voices.forEach(v => v.beats.forEach(beat => beat.notes.forEach(f))))));

/** da, a: indici di battuta (da 0, compresi). → { bytes, score, avvisi: [frasi] } */
export function ritaglia(alphaTab, originale, da, a, titolo) {
  const { JsonConverter } = alphaTab.model;
  const o = JSON.parse(JsonConverter.scoreToJson(originale));
  const avvisi = [];
  const tutte = o.masterbars;
  const tempo = tempoPrima(tutte, da);

  // ritornelli e finali tagliati a metà: si tolgono
  let tolti = false;
  for (const [i, f] of ritornelli(tutte)) {
    if (f < da || i > a || (i >= da && f <= a)) continue;
    for (let n = Math.max(i, da); n <= Math.min(f, a); n++) {
      tutte[n].isrepeatstart = false; tutte[n].repeatcount = 0; tutte[n].alternateendings = 0; tolti = true;
    }
  }
  if (tolti) avvisi.push('I ritornelli tagliati a metà sono stati tolti: quelle battute si suonano una volta sola.');

  // segno, coda e simili hanno senso solo se ci sono tutti
  const conSegni = b => b.directions?.length;
  if (tutte.some(conSegni) && tutte.some((b, n) => conSegni(b) && (n < da || n > a)) && tutte.slice(da, a + 1).some(conSegni)) {
    tutte.forEach(b => { delete b.directions; });
    avvisi.push('I salti (segno, coda, D.C.) sono stati tolti perché puntavano fuori dal ritaglio.');
  }

  o.masterbars = tutte.slice(da, a + 1);
  const primaBattuta = o.masterbars[0];
  if (da > 0) primaBattuta.isanacrusis = false;
  primaBattuta.tempoautomations ||= [];
  if (!primaBattuta.tempoautomations.some(x => x.type === TEMPO && x.ratioposition === 0))
    primaBattuta.tempoautomations.unshift({ islinear: false, type: TEMPO, value: tempo, ratioposition: 0, text: '', isvisible: true });
  o.title = titolo;

  // collegamenti (legature, slide, hammer-on…) verso note rimaste fuori: si tolgono, sennò lo spartito non si ricostruisce
  const restano = new Set();
  ogniNota(originale, da, a, nota => restano.add(nota.id));
  const sciolte = new Set();                       // note legate che diventano note normali (tengono il loro tasto)
  // hammer-on/pull-off e slide che arrivavano su una nota oltre il taglio: non possono restare
  const troncate = new Set();
  ogniNota(originale, da, a, nota => {
    const fuori = n => !n || n.beat.voice.bar.index > a;
    if ((nota.isHammerPullOrigin && fuori(nota.hammerPullDestination)) || (SLIDE_LEGATI.includes(nota.slideOutType) && fuori(nota.slideTarget))) troncate.add(nota.id);
  });
  if (troncate.size) avvisi.push('Un hammer-on, pull-off o slide portava alla battuta successiva, rimasta fuori: è stato tolto.');

  o.tracks.forEach((traccia, it) => {
    // strumento cambiato prima del ritaglio: resta quello
    for (const rigo of originale.tracks[it].staves) for (const barra of rigo.bars.slice(0, da))
      for (const voce of barra.voices) for (const beat of voce.beats)
        for (const x of beat.automations) if (x.type === STRUMENTO) traccia.playbackinfo.program = x.value;
    for (const rigo of traccia.staves) {
      rigo.bars = rigo.bars.slice(da, a + 1);
      for (const barra of rigo.bars) for (const voce of barra.voices) for (const beat of voce.beats) for (const nota of beat.notes) {
        for (const chiave of Object.keys(nota)) {
          if (!chiave.endsWith('noteid') || restano.has(nota[chiave])) continue;
          delete nota[chiave];
          if (chiave === 'tieoriginnoteid') sciolte.add(nota.id);
        }
        if (nota.istiedestination && nota.tieoriginnoteid === undefined) sciolte.add(nota.id);
        if (sciolte.has(nota.id)) nota.istiedestination = false;
        if (troncate.has(nota.id)) { nota.ishammerpullorigin = false; if (SLIDE_LEGATI.includes(nota.slideouttype)) nota.slideouttype = 0; }
      }
    }
  });

  const settings = new alphaTab.Settings();
  const nuovo = JsonConverter.jsObjectToScore(o, settings);
  const bytes = new alphaTab.exporter.Gp7Exporter().export(nuovo, settings);

  // controllo: si rilegge il file generato e si confronta con le battute di partenza
  const riletto = alphaTab.importer.ScoreLoader.loadScoreFromBytes(bytes, new alphaTab.Settings());
  avvisi.push(...differenze(originale, riletto, da, a, { sciolte, troncate }, tempo));
  return { bytes, score: riletto, avvisi };
}

function impronta(barra, { sciolte, troncate } = {}) {
  const voci = barra.voices.map(v => v.beats.filter(b => !b.isEmpty).map(b => [
    b.duration, b.dots, b.tupletNumerator, b.tupletDenominator, b.graceType,
    b.notes.map(n => [n.string, n.fret, n.percussionArticulation, n.octave, n.tone,
      sciolte?.has(n.id) ? false : n.isTieDestination,
      n.isDead, n.isPalmMute, n.isLetRing, n.isStaccato, n.isGhost, troncate?.has(n.id) ? false : n.isHammerPullOrigin,
      n.bendType, n.slideInType, troncate?.has(n.id) && SLIDE_LEGATI.includes(n.slideOutType) ? 0 : n.slideOutType, n.harmonicType, n.vibrato].join(',')).sort(),
  ])).filter(v => v.length);
  return JSON.stringify([barra.keySignature, voci]);
}

/** Frasi che dicono cosa non coincide fra le battute da..a di `originale` e tutto `nuovo`. */
export function differenze(originale, nuovo, da, a, tagli, tempo) {
  const quante = a - da + 1, frasi = [];
  if (nuovo.masterBars.length !== quante) return [`Le battute sono ${nuovo.masterBars.length} invece di ${quante}.`];
  if (nuovo.tracks.length !== originale.tracks.length) return [`Le tracce sono ${nuovo.tracks.length} invece di ${originale.tracks.length}.`];
  const elenco = n => n.length > 6 ? n.slice(0, 6).join(', ') + '…' : n.join(', ');
  const metro = [];
  for (let i = 0; i < quante; i++) {
    const x = originale.masterBars[da + i], y = nuovo.masterBars[i];
    if (x.timeSignatureNumerator !== y.timeSignatureNumerator || x.timeSignatureDenominator !== y.timeSignatureDenominator || x.tripletFeel !== y.tripletFeel) metro.push(da + i + 1);
  }
  if (metro.length) frasi.push(`Tempo in chiave o swing diverso nelle battute ${elenco(metro)}.`);
  const t0 = nuovo.masterBars[0].tempoAutomations.find(x => x.ratioPosition === 0)?.value ?? nuovo.tempo;
  const atteso = originale.masterBars[da].tempoAutomations.find(x => x.ratioPosition === 0)?.value ?? tempo;
  if (Math.round(t0) !== Math.round(atteso)) frasi.push(`La velocità iniziale è ${Math.round(t0)} invece di ${Math.round(atteso)}.`);
  originale.tracks.forEach((t, it) => t.staves.forEach((rigo, ir) => {
    const altro = nuovo.tracks[it].staves[ir], nome = t.name || 'Traccia ' + (it + 1);
    if (!altro) return frasi.push(`${nome}: manca un rigo.`);
    if (rigo.capo !== altro.capo || String(rigo.tuning) !== String(altro.tuning)) frasi.push(`${nome}: accordatura o capotasto diversi.`);
    const diverse = [];
    for (let i = 0; i < quante; i++) if (impronta(rigo.bars[da + i], tagli) !== impronta(altro.bars[i])) diverse.push(da + i + 1);
    if (diverse.length) frasi.push(`${nome}: qualcosa non coincide nelle battute ${elenco(diverse)} (dell’originale).`);
  }));
  return frasi;
}
