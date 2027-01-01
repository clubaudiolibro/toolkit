/* Libreria — vista «Journal»: i grafici del Diario degli audiolibri sullo stesso elenco L delle altre viste,
   quindi filtri, ricerca e preferiti valgono anche qui. Nessuna libreria esterna: barre e mappe sono HTML.
   Regole ereditate dal Diario: l'anno è quello di Fine Ascolto e, se manca, Anno Ascolto; le ore sommano la durata
   intera; un libro con più generi, autori, narratori o voci di Fisico conta per ciascuno; il voto medio richiede almeno 2 voti;
   stesso titolo e stesso primo autore = duplicato, si conta una volta sola (resta la riga più completa);
   maiuscole e apostrofi diversi non creano voci doppie; «/», «-», «?» e simili valgono come vuoto. */
"use strict";
window.Journal = (function () {
  const MESI = ["Gen", "Feb", "Mar", "Apr", "Mag", "Giu", "Lug", "Ago", "Set", "Ott", "Nov", "Dic"];
  const MESE = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
  const STATI = [["Ascoltato", "var(--tk-accent)"], ["In ascolto", "var(--j-corso)"], ["Possibile ascolto", "var(--j-poss)"], ["Scartato", "var(--j-no)"]];
  const MIN_VOTI = 2, PRIMI = 8;
  const U = { tempo: "libri", mappa: "libri", gente: "libri", chi: "ascoltati" }, aperte = new Set();
  let el, X, L, A, oggi = "", scelta = null, gruppi = new Map(), esc, letto = null, cambia = null;

  const somma = a => a.reduce((s, b) => s + (b.d || 0), 0) / 60;
  const mis = (a, m) => m === "ore" ? somma(a) : a.length;
  const n0 = v => Math.round(v).toLocaleString("it-IT", { useGrouping: true });
  const n1 = v => v.toLocaleString("it-IT", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const libri = n => n === 1 ? "1 libro" : `${n0(n)} libri`;
  const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
  const fine = b => b.f && b.f <= oggi ? b.f : "";   // una data futura è un errore di battitura: si usa Anno Ascolto
  const annoDi = b => fine(b) ? fine(b).slice(0, 4) : /^(19|20)\d{2}$/.test(b.y) && b.y <= oggi.slice(0, 4) ? b.y : "";
  const NULLI = new Set(["", "/", "-", "—", "–", "n/a", "na", "n.a.", "null", "none", "nil", "undefined", "nd", "n.d.", "?", "nan", "#n/a"]);
  const chiave = s => String(s).normalize("NFC").replace(/[’‘`´]/g, "'").replace(/\s+/g, " ").trim().toLowerCase();
  const veri = a => a.filter(v => !NULLI.has(v.trim().toLowerCase()));
  /** Voci di un campo a elenco: [nome, libri, scritture] — «scritture» = tutti i modi in cui la voce compare in Notion, per i filtri. */
  function voci(a, campo) {
    const m = new Map();
    a.forEach(b => veri(b[campo]).forEach(v => { const k = chiave(v), e = m.get(k) || m.set(k, [v, [], new Set()]).get(k); e[2].add(v); if (e[1].at(-1) !== b) e[1].push(b); }));
    return [...m.values()].map(([t, l, s]) => [t, l, [...s]]);
  }
  const media = a => { const v = a.filter(b => b.v != null); return v.length ? v.reduce((s, b) => s + b.v, 0) / v.length : null; };
  function perChiave(a, f) { const m = new Map(); a.forEach(b => [].concat(f(b)).forEach(k => { if (k !== "") (m.get(k) || m.set(k, []).get(k)).push(b); })); return m; }
  function senzaDoppi(a) {
    const CAMPI = ["t", "num", "a", "n", "d", "g", "od", "ep", "s", "vol", "st", "co", "hy", "v", "y", "i", "f", "fi"], m = new Map();
    const pieni = b => CAMPI.filter(c => Array.isArray(b[c]) ? veri(b[c]).length : b[c] != null && b[c] !== "").length;
    a.forEach(b => { const k = chiave(b.t) + "||" + chiave(veri(b.a)[0] || ""), o = m.get(k); if (!o || pieni(b) > pieni(o)) m.set(k, b); });
    return new Set(m.values());
  }

  /* ---------- pezzi ---------- */
  const seg = (k, voci, nome) => `<div class="segmenti" role="group" aria-label="${nome}">${voci.map(([v, t]) => `<button type="button" class="journal-seg" data-u="${k}" data-v="${v}" aria-pressed="${U[k] === v}">${t}</button>`).join("")}</div>`;
  const LO = [["libri", "Libri"], ["ore", "Ore"]];
  /** Registra un gruppo di libri e dà gli attributi del suo pulsante. filtri = come mostrarli nella Libreria. */
  function tasto(carta, k, titolo, lista, filtri, dire) {
    const id = carta + "·" + k;
    gruppi.set(id, { carta, titolo, lista, filtri });
    return `type="button" data-j="${esc(id)}" aria-pressed="${scelta === id}" aria-label="${esc(dire || `${titolo}: ${libri(lista.length)}`)}"`;
  }
  function sotto(carta) {
    const g = scelta && gruppi.get(scelta);
    if (!g || g.carta !== carta) return "";
    const max = 40;
    return `<div class="j-libri"><h4>${esc(g.titolo)}: ${libri(g.lista.length)}</h4><div class="fila senza-barra">${g.lista.slice(0, max).map(b =>
      `<button type="button" data-b="${esc(b.id)}" aria-label="${esc(b.t)}, ${esc(b.a.join(", "))}" title="${esc(b.t)}" ${X.colore(b)}>${X.cop(b)}</button>`).join("")}</div>` +
      `<div class="azioni"><button class="tk-btn tk-btn--primary" type="button" data-fai="griglia">Apri nella griglia</button><button class="tk-btn" type="button" data-fai="filtra">Filtra i grafici</button></div></div>`;
  }
  const carta = (id, titolo, corpo, o = {}) => `<article class="j-card ${o.c || ""}" id="j-${id}"><div class="j-testa"><h3>${titolo}</h3>${o.seg || ""}</div>` +
    `<div class="j-corpo${scelta && scelta.startsWith(id + "·") ? " scelta" : ""}">${corpo || '<p class="j-nota">Nessun dato con questi filtri.</p>'}</div>${corpo && o.nota ? `<p class="j-nota">${o.nota}</p>` : ""}${sotto(id)}</article>`;
  const ASC = { st: ["Ascoltato"] };

  /* ---------- grafici ---------- */
  function anni() {
    const m = perChiave(A, annoDi), k = [...m.keys()].sort(), out = [];
    if (k.length) for (let y = +k[0]; y <= +k.at(-1); y++) out.push([String(y), m.get(String(y)) || []]);
    return out;
  }
  /** Anno Ascolto se dà gli stessi libri del grafico; se in Notion non coincide con Fine Ascolto, l'intervallo di date. */
  function filtroAnno(y, a) {
    const uguali = A.filter(b => b.y === y).length === a.length && a.every(b => b.y === y);
    return { ...ASC, ...(uguali || !a.every(fine) ? { y: [y] } : { f: { da: y + "-01-01", a: y + "-12-31" } }) };
  }
  function colonne(id, dati, etichetta) {
    const max = Math.max(...dati.map(d => d.val), 1);
    return `<div class="j-col">${dati.map(d => `<button ${tasto(id, d.k, d.titolo, d.lista, d.filtri, `${d.titolo}: ${etichetta(d.val)}`)}${d.lista.length ? "" : " disabled"}><b>${d.val ? n0(d.val) : "0"}</b>` +
      `<span class="asta">${d.parti.filter(p => p[0]).map(([v, c]) => `<i class="${c}" style="height:${Math.max(3, v / max * 158)}px"></i>`).join("")}</span><small>${d.breve}</small></button>`).join("")}</div>`;
  }
  function perAnno(Y) {
    const ore = U.tempo === "ore", solo = A.filter(b => !fine(b) && annoDi(b)), senza = A.filter(b => !annoDi(b)).length;
    const dati = Y.map(([y, a]) => ({ k: y, titolo: y, breve: Y.length > 7 ? "’" + y.slice(2) : y, lista: a, val: mis(a, U.tempo), filtri: filtroAnno(y, a), parti: [[mis(a.filter(b => !fine(b)), U.tempo), "anno"], [mis(a.filter(fine), U.tempo), ""]] }));
    const best = [...dati].sort((a, b) => b.val - a.val)[0];
    return carta("anno", "Libri per anno", Y.length && (solo.length ? `<div class="j-leg"><span><i style="--k:var(--tk-accent)"></i>Con data di fine</span><span><i style="--k:var(--j-poss)"></i>Solo l’anno</span></div>` : "") + colonne("anno", dati, v => ore ? `${n0(v)} ore` : libri(v)),
      { seg: seg("tempo", LO, "Misura"), nota: best && `L’anno con più ${ore ? "ore" : "libri"} è il <b>${best.k}</b>.${senza ? ` ${libri(senza)} senza anno non ${senza === 1 ? "è contato" : "sono contati"}.` : ""}` });
  }
  function confronto(Y) {
    const d = (x, p, u) => { if (p == null) return "<small></small>"; const v = Math.round(x) - Math.round(p); return `<small class="${v > 0 ? "piu" : v < 0 ? "meno" : ""}">${v > 0 ? "+" : v < 0 ? "−" : ""}${v ? n0(Math.abs(v)) : "uguale"}${v && p ? ` (${Math.abs(pct(v, p))}%)` : ""}</small>`; };
    const r = Y.map(([y, a], i) => { const p = i ? Y[i - 1][1] : null; return `<tr><th scope="row">${y}</th><td><b>${a.length}</b>${d(a.length, p && p.length)}</td><td><b>${n0(somma(a))}</b>${d(somma(a), p && somma(p))}</td></tr>`; }).reverse().join("");
    return carta("confronto", "Rispetto all’anno prima", Y.length && `<div class="j-scorri senza-barra"><table class="j-tab"><thead><tr><th scope="col">Anno</th><th scope="col">Libri</th><th scope="col">Ore</th></tr></thead><tbody>${r}</tbody></table></div>`);
  }
  function mappa() {
    const G = A.filter(fine), m = perChiave(G, b => b.f.slice(0, 7)), ks = [...m.keys()].sort();
    if (!ks.length) return carta("mese", "Continuità di ascolto", "");
    const ys = []; for (let y = +ks[0].slice(0, 4); y <= +ks.at(-1).slice(0, 4); y++) ys.push(y);
    const max = Math.max(...[...m.values()].map(a => mis(a, U.mappa)));
    const cella = (y, i) => {
      const k = `${y}-${String(i + 1).padStart(2, "0")}`, a = m.get(k);
      if (!a) return `<td><span class="z">·</span></td>`;
      const v = mis(a, U.mappa), t = v / max, ultimo = new Date(y, i + 1, 0).getDate();
      const mix = Math.round(14 + t * 86);   // sotto il 45% testo normale, sopra il 70% testo del pulsante pieno: niente mezzi toni illeggibili
      const tono = mix > 45 && mix < 72 ? (mix < 58 ? 45 : 72) : mix;
      return `<td><button ${tasto("mese", k, `${MESE[i][0].toUpperCase() + MESE[i].slice(1)} ${y}`, [...a].sort((p, q) => p.f < q.f ? -1 : 1), { ...ASC, f: { da: k + "-01", a: `${k}-${ultimo}` } })} style="background:color-mix(in srgb,var(--tk-accent-fill) ${tono}%,var(--tk-surface));color:var(${tono > 60 ? "--tk-on-accent" : "--tk-text"})">${n0(v)}</button></td>`;
    };
    let serie = 0, lunga = 0, ultimoMese = "";
    for (let [y, i] = ks[0].split("-").map(Number); ;) {
      const k = `${y}-${String(i).padStart(2, "0")}`;
      if (m.has(k)) { serie++; if (serie > lunga) { lunga = serie; ultimoMese = `${MESE[i - 1]} ${y}`; } } else serie = 0;
      if (k === ks.at(-1)) break;
      if (++i > 12) { i = 1; y++; }
    }
    return carta("mese", "Continuità di ascolto", `<div class="j-scorri senza-barra"><table class="j-mappa" style="min-width:${36 + ys.length * 37}px"><thead><tr><th></th>${ys.map(y => `<th scope="col">${ys.length > 6 ? "’" + String(y).slice(2) : y}</th>`).join("")}</tr></thead><tbody>${MESI.map((t, i) => `<tr><th scope="row">${t}</th>${ys.map(y => cella(y, i)).join("")}</tr>`).join("")}</tbody>` +
      `<tfoot><tr><th scope="row">Tot.</th>${ys.map(y => `<td>${n0(mis(G.filter(b => +b.f.slice(0, 4) === y), U.mappa))}</td>`).join("")}</tr></tfoot></table></div>`,
      { seg: seg("mappa", LO, "Misura"), nota: `Serie più lunga: <b>${lunga === 1 ? "1 mese" : `${lunga} mesi di fila`}</b>, fino a ${ultimoMese}.` });
  }
  const altri = (id, tot) => tot > PRIMI ? `<button class="j-altri" type="button" data-altri="${id}">${aperte.has(id) ? "Mostra meno" : `Mostra tutti (${tot})`}</button>` : "";
  function classifica(id, titolo, campo, c) {
    const base = U.chi === "tutti" ? L : A, voto = U.gente === "voto";
    let r = voci(base, campo).map(([k, a, scritte]) => ({ k, a, scritte, v: voto ? (a.filter(b => b.v != null).length >= MIN_VOTI ? media(a) : null) : mis(a, U.gente) })).filter(x => x.v != null);
    r.sort((x, y) => y.v - x.v || y.a.length - x.a.length || x.k.localeCompare(y.k, "it"));
    const max = voto ? 5 : Math.max(...r.map(x => x.v), 1), tot = r.length;
    if (!aperte.has(id)) r = r.slice(0, PRIMI);
    const senza = base.filter(b => !veri(b[campo]).length).length;
    return carta(id, titolo, r.length && r.map(x => `<button class="j-riga" ${tasto(id, x.k, x.k, x.a, { [campo]: x.scritte, ...(U.chi === "tutti" ? {} : ASC) })}><span>${esc(x.k)}</span><span>${voto ? n1(x.v) : n0(x.v)}${voto ? `<small>${libri(x.a.length)}</small>` : U.gente === "ore" ? "<small>ore</small>" : ""}</span>` +
      `<span class="j-pista vuota"><i style="width:${Math.max(1.5, x.v / max * 100)}%"></i></span></button>`).join("") + altri(id, tot), { c, nota: senza ? `${libri(senza)} senza ${titolo === "Generi" ? "genere" : titolo === "Autori" ? "autore" : "narratore"}.` : "" });
  }
  function voti() {
    const V = A.filter(b => b.v != null), m = perChiave(V, b => Math.round(b.v * 2) / 2);
    if (!V.length) return carta("voto", "Come voti", "");
    const lo = Math.min(...m.keys()), dati = [];
    for (let v = lo; v <= 5; v += .5) { const a = m.get(v) || []; dati.push({ k: String(v), titolo: `Voto ${n1(v)}`, breve: n1(v), lista: a, val: a.length, filtri: { v: [...new Set(a.map(b => String(b.v)))], ...ASC }, parti: [[a.length, ""]] }); }
    return carta("voto", "Come voti", colonne("voto", dati, libri), { nota: `Voto medio <b>${media(V).toLocaleString("it-IT", { maximumFractionDigits: 2 })}</b>.${A.length - V.length ? ` ${libri(A.length - V.length)} senza voto.` : ""}` });
  }
  function votoAnno(Y) {
    const P = Y.map(([y, a]) => [y, a.filter(b => b.v != null)]), n = P.length, x = i => n === 1 ? 50 : (i + .5) / n * 100, y = v => (5 - v) / 4 * 100;
    if (!P.some(p => p[1].length)) return carta("media", "Voto medio per anno", "");
    let d = "";
    P.forEach(([, a], i) => { if (a.length) d += `${d ? "L" : "M"}${x(i)} ${y(media(a))}`; });
    return carta("media", "Voto medio per anno", `<div class="j-linea">${[5, 4, 3, 2, 1].map(v => `<hr style="top:${y(v)}%"><em style="top:${y(v)}%">${v}</em>`).join("")}<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="${d}"/></svg>` +
      P.map(([k, a], i) => a.length ? `<button ${tasto("media", k, `${k}, voto medio ${n1(media(a))}`, a, filtroAnno(k, Y[i][1]))} style="left:${x(i)}%;width:${100 / n}%"><i style="top:calc((100% - 30px)*${y(media(a)) / 100})"></i><b style="top:calc((100% - 30px)*${y(media(a)) / 100})">${n1(media(a))}</b><small>${n > 7 ? "’" + k.slice(2) : k}</small></button>` : "").join("") + `</div>`);
  }
  function stato() {
    const m = perChiave(L, b => b.st || "Senza stato"), v = [...STATI.filter(s => m.has(s[0])), ...[...m.keys()].filter(k => !STATI.some(s => s[0] === k)).map(k => [k, "var(--tk-line)"])];
    const t = (k, c, x) => `${tasto("stato", k, k, m.get(k), { st: [k === "Senza stato" ? "" : k] })} ${x}="--k:${c}"`;
    return carta("stato", "Stato", L.length && `<div class="j-intera">${v.map(([k, c]) => `<button ${tasto("stato", k, k, m.get(k), { st: [k === "Senza stato" ? "" : k] })} tabindex="-1" style="--k:${c};flex:${m.get(k).length} 0 0"></button>`).join("")}</div>` +
      v.map(([k, c]) => `<button class="j-riga" ${t(k, c, "style")}><span><i></i>${esc(k)}</span><span>${n0(m.get(k).length)}<small>${pct(m.get(k).length, L.length)}%</small></span></button>`).join(""), { c: "terzo" });
  }
  function fisico() {
    const m = [...perChiave(L, b => b.fi.length ? b.fi : "Non indicato")].sort((a, b) => b[1].length - a[1].length);
    return carta("fisico", "Copia fisica", L.length && m.map(([k, a]) => `<button class="j-riga" ${tasto("fisico", k, k, a, { fi: [k === "Non indicato" ? "" : k] })}><span>${esc(k)}</span><span>${n0(a.length)}<small>${pct(a.length, L.length)}%</small></span><span class="j-pista vuota"><i style="width:${Math.max(1.5, a.length / L.length * 100)}%"></i></span></button>`).join(""), { c: "terzo" });
  }
  function disponibili() {
    return carta("disp", "Disponibilità", L.length && [["od", "Su OneDrive"], ["ep", "Con epub"], ["hy", "Hype"]].map(([k, t]) => { const a = L.filter(b => b[k] === "Sì"); return `<button class="j-riga" ${tasto("disp", k, t, a, { [k]: ["Sì"] })}><span>${t}</span><span>${n0(a.length)}<small>${pct(a.length, L.length)}%</small></span><span class="j-pista vuota"><i style="width:${a.length / L.length * 100}%"></i></span></button>`; }).join(""), { c: "terzo" });
  }
  function consigli() {
    const R = L.filter(b => veri(b.co).length);
    let r = voci(R, "co").sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], "it"));
    const tot = r.length, max = r.length ? r[0][1].length : 1;
    if (!aperte.has("fonte")) r = r.slice(0, PRIMI);
    return carta("fonte", "Da chi arrivano i consigli", r.length && `<div class="j-leg">${STATI.map(([k, c]) => `<span><i style="--k:${c}"></i>${k}</span>`).join("")}</div>` + r.map(([k, a, scritte]) => {
      const c = STATI.map(([s, col]) => [a.filter(b => b.st === s).length, col, s]), asc = c[0][0];
      return `<button class="j-riga" ${tasto("fonte", k, k, a, { co: scritte }, `${k}: ${libri(a.length)}, ${c.filter(x => x[0]).map(x => `${x[0]} ${x[2].toLowerCase()}`).join(", ")}`)}><span>${esc(k)}</span><span>${a.length}<small>${pct(asc, a.length)}% ascoltati</small></span><span class="j-pista">${c.filter(x => x[0]).map(([v, col]) => `<i style="--k:${col};width:${v / max * 100}%"></i>`).join("")}</span></button>`;
    }).join("") + altri("fonte", tot), { c: "tutta", nota: L.length - R.length ? `${libri(L.length - R.length)} senza indicazione.` : "" });
  }

  /** Grafici di ABK Player: solo libri ascoltati. `lettura` = libro scelto, `cambia` = codice del grafico di cui si sta scegliendo il libro. */
  function lettura() {
    const { per, dubbi } = X.letture(), con = A.filter(b => per.has(b.id)).sort((a, b) => per.get(a.id).fine < per.get(b.id).fine ? 1 : -1);
    if (!per.size && !dubbi.length) return "";
    if (!con.some(b => b.id === letto)) letto = con.length ? con[0].id : null;
    const b = con.find(x => x.id === letto), r = b && per.get(b.id);
    const opzione = (x, s) => `<option value="${esc(x.id)}"${s ? " selected" : ""}>${esc(x.t)}</option>`;
    const scegli = x => {
      const vicino = o => o.d != null && Math.abs(o.d - x.durata_min) <= Math.max(5, x.durata_min * .03), T = X.tutti.filter(o => o.st === "Ascoltato" && !/^r\d+$/.test(o.id)).sort((p, q) => p.t.localeCompare(q.t, "it"));
      const v = T.filter(vicino), gruppo = (t, l) => l.length ? `<optgroup label="${t}">${l.map(o => opzione(o)).join("")}</optgroup>` : "";
      return `<div class="j-abbina"><label for="j-libro">Di quale libro è «${esc(x.titolo)}»?</label><select class="tk-input" id="j-libro" data-abbina="${esc(x.libro)}"><option value="">Scegli il libro</option>${gruppo("Durata simile", v)}${gruppo("Tutti gli ascoltati", T.filter(o => !v.includes(o)))}</select><p class="j-nota" id="j-esito" role="status"></p></div>`;
    };
    const corpo = (con.length ? `<label class="j-nascosta" for="j-letto">Libro</label><select class="tk-input" id="j-letto">${con.map(x => opzione(x, x === b)).join("")}</select>${X.grafico(r)}` : "") +
      (cambia && r && cambia === r.libro ? scegli(r) : r ? `<button class="j-altri" type="button" data-cambia="${esc(r.libro)}">Non è questo libro?</button>` : "") + (dubbi.length ? scegli(dubbi[0]) : "");
    return `<section class="j-sez"><h2>Come hai letto</h2><div class="j-griglia">${carta("lettura", "Andamento della lettura", corpo, { c: "tutta", nota: dubbi.length > 1 ? `Altri ${dubbi.length - 1} da abbinare dopo questo.` : "" })}</div></section>`;
  }
  async function cambiato(e) {
    const s = e.target;
    if (s.id === "j-letto") { letto = s.value; cambia = null; ridisegna(); $j("j-letto").focus({ preventScroll: true }); }
    if (s.dataset.abbina && s.value) {
      const id = s.value, esito = s.parentElement.querySelector("[role=status]");
      s.disabled = true; esito.textContent = "Salvo…";
      if (await X.abbina(s.dataset.abbina, id)) { cambia = null; letto = id; ridisegna(); }
      else { s.disabled = false; s.value = ""; esito.textContent = "Non salvato: controlla la connessione e riprova."; }
    }
  }
  const $j = id => document.getElementById(id);

  function ridisegna() {
    gruppi = new Map();
    const Y = anni();
    const sez = (t, dentro, comandi = "") => `<section class="j-sez"><h2>${t}</h2>${comandi}<div class="j-griglia">${dentro}</div></section>`;
    el.innerHTML =
      sez("Quando ascolti", `<div class="j-pila">${perAnno(Y)}${confronto(Y)}</div>${mappa()}`) +
      lettura() +
      sez("Cosa e chi ascolti", classifica("genere", "Generi", "g", "terzo") + classifica("autore", "Autori", "a", "terzo") + classifica("narr", "Narratori", "n", "terzo"),
        `<div class="j-comandi">${seg("gente", [...LO, ["voto", "Voto medio"]], "Misura")}${seg("chi", [["ascoltati", "Ascoltati"], ["tutti", "Tutti i titoli"]], "Quali libri")}</div>`) +
      sez("Quanto ti è piaciuto", voti() + votoAnno(Y)) +
      sez("Il tuo archivio", stato() + fisico() + disponibili() + consigli()) +
      `<div class="j-fine"><button class="tk-btn tk-btn--primary" type="button" data-fai="sync"${X.sync.attivo ? " disabled" : ""}>${X.sync.attivo ? "Sincronizzo…" : "Sincronizza ora"}</button><button class="tk-btn" type="button" data-fai="csv">Esporta ${L.length === 1 ? "1 titolo" : `${n0(L.length)} titoli`} in CSV</button><p id="j-stato" role="status">${esc(X.sync.testo)}</p></div>`;
    X.copertine(scelta && gruppi.has(scelta) ? gruppi.get(scelta).lista.slice(0, 40).map(b => b.file) : []);
  }

  function clic(e) {
    const t = e.target.closest("button");
    if (!t || !el.contains(t)) return;
    const d = t.dataset, fermo = t.closest(".j-card,.j-sez"), alto = fermo && fermo.getBoundingClientRect().top, id = fermo && fermo.id;
    if (d.b) return X.apri(d.b);
    if (d.fai === "griglia" || d.fai === "filtra") { const g = gruppi.get(scelta); scelta = null; return X.filtra(g.filtri, d.fai === "griglia"); }
    if (d.fai === "sync") return X.sincronizza();
    if (d.fai === "csv") return X.esporta(L);
    if (d.j) scelta = scelta === d.j ? null : d.j;
    else if (d.u) { U[d.u] = d.v; if (scelta && !["mese", "anno"].includes(scelta.split("·")[0])) scelta = null; }
    else if (d.cambia) cambia = cambia === d.cambia ? null : d.cambia;
    else if (d.altri) aperte.has(d.altri) ? aperte.delete(d.altri) : aperte.add(d.altri);
    else return;
    const chi = d.j ? `[data-j="${CSS.escape(d.j)}"]` : d.u ? `[data-u="${d.u}"][data-v="${d.v}"]` : d.cambia ? "#j-libro" : `[data-altri="${d.altri}"]`;
    ridisegna();
    const dopo = id && document.getElementById(id);
    if (dopo) scrollBy(0, dopo.getBoundingClientRect().top - alto);   // la scheda toccata non si sposta
    const f = el.querySelector(chi); if (f) f.focus({ preventScroll: true });
  }

  /** Disegna il Journal in `dove` con i libri `lista` (già filtrati; `tutti` = l'archivio intero, per i duplicati); `aiuti` = funzioni dell'app (vedi disegna.journal in app.js). */
  return function (dove, lista, tutti, aiuti) {
    X = aiuti; esc = X.esc; scelta = null;
    if (el !== dove) { el = dove; el.addEventListener("click", clic); el.addEventListener("change", cambiato); }
    const d = new Date(), buoni = senzaDoppi(tutti);
    oggi = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    L = lista.filter(b => buoni.has(b)); A = L.filter(b => b.st === "Ascoltato");
    ridisegna();
  };
})();
