/* Libreria — andamento delle letture: i grafici dei libri finiti, ridisegnati dai punti che manda ABK Player
   (tabella `andamento_letture`, vedi supabase/andamento-letture.sql).
   L'app non conosce la pagina Notion del libro: qui lo si riconosce da titolo, durata e giorno di fine.
   Nel dubbio non si indovina: il libro si sceglie una volta dal Journal e la scelta resta su Supabase. */
"use strict";
window.Andamento = (function () {
  const parole = s => Dati.senzaAccenti(String(s || "")).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const simile = (a, b, quota) => a > 0 && b > 0 && Math.abs(a - b) <= Math.max(3, b * quota);
  const giorni = (a, b) => a && b ? Math.abs(Date.parse(a) - Date.parse(b)) / 864e5 : Infinity;

  /** Il libro di una lettura, o null se non ce n'è uno solo che corrisponde. */
  function riconosci(r, libri) {
    const t = parole(r.titolo), dentro = (a, b) => !!a && !!b && ` ${a} `.includes(` ${b} `);
    const solo = a => a.length === 1 ? a[0] : null;
    const durata = (a, q) => a.filter(b => simile(r.durata_min, b.d, q));
    const uguali = libri.filter(b => parole(b.t) === t);
    if (uguali.length) return solo(uguali) || solo(durata(uguali, .03)) || solo(uguali.filter(b => giorni(b.f, r.fine) <= 2));
    const parenti = durata(libri.filter(b => dentro(t, parole(b.t)) || dentro(parole(b.t), t)), .03);
    return solo(parenti) || solo(durata(libri.filter(b => giorni(b.f, r.fine) <= 1), .01));
  }

  /** → { per: Map(id del libro → lettura), dubbi: [letture senza libro] }. Lo stesso libro due volte: vale l'ultima lettura. */
  function abbina(letture, libri) {
    const perId = new Map(libri.map(b => [b.id, b])), per = new Map(), dubbi = [];
    letture.forEach(r => {
      if (!Array.isArray(r.punti) || r.punti.length < 2) return;
      const b = perId.get(r.pagina_id) || riconosci(r, libri);
      if (!b) { dubbi.push(r); return; }
      const o = per.get(b.id);
      if (!o || String(r.fine) > String(o.fine)) per.set(b.id, r);
    });
    return { per, dubbi };
  }

  /* ---------- grafico ---------- */
  const ora = s => Date.parse(s + "Z");   // ora locale del telefono, senza conversioni
  const dire = (t, a_ore) => new Date(t).toLocaleString("it-IT", { timeZone: "UTC", ...(a_ore ? { hour: "2-digit", minute: "2-digit" } : { day: "numeric", month: "short" }) });
  const perc = v => `${Math.round(v)}%`;

  function html(r) {
    const P = r.punti.map(([t, v]) => [ora(t), +v]), da = P[0][0], a = Math.max(P.at(-1)[0], da + 6e4);
    const x = t => (t - da) / (a - da) * 100, d = P.map(([t, v], i) => `${i ? "L" : "M"}${x(t).toFixed(2)} ${(100 - v).toFixed(1)}`).join("");
    const n = P.length, quante = r.a_ore ? 3 : Math.min(4, n);
    const date = [...new Set(Array.from({ length: quante }, (_, i) => r.a_ore ? da + (a - da) * i / (quante - 1) : P[Math.round(i * (n - 1) / (quante - 1))][0]))];
    const passi = r.a_ore ? 0 : P.filter(([, v], i) => i && v > P[i - 1][1]).length;
    const nota = r.a_ore ? `Letto in un giorno, il ${dire(da)}.` : `${passi} ${passi === 1 ? "giorno" : "giorni"} di ascolto su ${n - 1}.`;
    return `<div class="andamento" data-punti='${JSON.stringify(P)}' data-ore="${r.a_ore ? 1 : ""}" role="img" aria-label="Andamento della lettura, dal ${dire(da)} al ${dire(a)}. ${nota}">` +
      `<div class="a-area">${[100, 50, 0].map(v => `<hr style="top:${100 - v}%"><em style="top:${100 - v}%">${v}%</em>`).join("")}` +
      `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="sotto" d="${d}L100 100L0 100Z"/><path class="linea" d="${d}"/></svg>` +
      (!r.a_ore && n <= 45 ? P.map(([t, v]) => `<i style="left:${x(t).toFixed(2)}%;top:${(100 - v).toFixed(1)}%"></i>`).join("") : "") +
      `<span class="a-segno" hidden><b></b></span></div>` +
      `<div class="a-date">${date.map((t, i) => `<small style="left:${x(t).toFixed(2)}%"${i === 0 ? ' class="primo"' : i === date.length - 1 ? ' class="ultimo"' : ""}>${dire(t, r.a_ore)}</small>`).join("")}</div></div>` +
      `<p class="a-nota">${nota}</p>`;
  }

  /** Dito o mouse sul grafico: giorno e percentuale del punto più vicino. */
  function mostra(e) {
    const area = e.target.closest && e.target.closest(".a-area");
    if (!area) return;
    const g = area.parentElement, P = g._p ||= JSON.parse(g.dataset.punti), q = area.getBoundingClientRect();
    const da = P[0][0], a = Math.max(P.at(-1)[0], da + 6e4), t = da + (e.clientX - q.left) / q.width * (a - da);
    const p = P.reduce((m, y) => Math.abs(y[0] - t) < Math.abs(m[0] - t) ? y : m), s = area.querySelector(".a-segno"), x = (p[0] - da) / (a - da) * 100;
    s.hidden = false; s.style.left = x + "%"; s.style.setProperty("--y", 100 - p[1] + "%");
    s.firstChild.textContent = `${dire(p[0], g.dataset.ore)}: ${perc(p[1])}`;
    s.className = "a-segno" + (x > 65 ? " a-sinistra" : x < 35 ? " a-destra" : "");
  }
  document.addEventListener("pointerdown", mostra);
  document.addEventListener("pointermove", mostra);
  document.addEventListener("pointerout", e => { const a = e.target.closest && e.target.closest(".a-area"); if (a && !a.contains(e.relatedTarget)) a.querySelector(".a-segno").hidden = true; });

  return { abbina, html };
})();
