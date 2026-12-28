/* =====================================================================
   AUDIOBOOK CARD — parti comuni a Postcard e Citazioni (apps/postcard-audiolibri, apps/citazioni)
   Una modifica qui vale per tutte e due le sezioni.

   Carta 63×88 mm a 300 dpi (744 × 1039 px al taglio). Dopo la stampa gli angoli si
   arrotondano con una raggiatrice da 4 mm, quindi ogni carta ha una cornice:
     - spessore 2,5 mm (30 px), raggio interno 1,5 mm (= 4 − 2,5: cornice di spessore costante);
     - Postcard: cornice piena nel colore della palette;
     - Citazioni: cornice avorio con un filetto sottile nel colore della palette;
     - colore: quello della palette fissa più vicino alla copertina, o scelto a mano per libro
       (la scelta vale per Postcard e Citazioni dello stesso libro);
     - abbondanza 2 mm (24 px): il colore della cornice esce oltre il taglio.
   Il disegno di ciascuna sezione (copertina, testi, numero) sta nella finestra interna,
   ABCard.WIN = 684 × 979 px.
   ===================================================================== */
(function () {
  'use strict';
  const MM = 300 / 25.4;                                   // pixel per millimetro a 300 dpi
  const CARD = { w: 744, h: 1039 };                        // carta al taglio
  const BORDER = 30, INNER_R = 18, OUTER_R = 47, BLEED = 24;   // 2,5 mm · 1,5 mm · 4 mm · 2 mm
  const LINE = 5;                                          // filetto delle citazioni ≈ 0,4 mm
  const WIN = { w: CARD.w - 2 * BORDER, h: CARD.h - 2 * BORDER };
  const AVORIO = '#ECE2CB';

  /* Palette fissa della cornice: toni medi, che escono bene su qualsiasi stampante.
     ink = colore del testo sopra quel colore (numero, etichette). */
  const PALETTE = [
    { id: 'mattone',  label: 'Mattone',  hex: '#B5483A', ink: '#FFFFFF' },
    { id: 'arancio',  label: 'Arancio',  hex: '#D9822B', ink: '#1E1A16' },
    { id: 'ocra',     label: 'Ocra',     hex: '#D4A72C', ink: '#1E1A16' },
    { id: 'oliva',    label: 'Oliva',    hex: '#5E7A31', ink: '#FFFFFF' },
    { id: 'bosco',    label: 'Bosco',    hex: '#2F6B4F', ink: '#FFFFFF' },
    { id: 'petrolio', label: 'Petrolio', hex: '#1F6F78', ink: '#FFFFFF' },
    { id: 'blu',      label: 'Blu',      hex: '#2E5A9C', ink: '#FFFFFF' },
    { id: 'viola',    label: 'Viola',    hex: '#6B4C8C', ink: '#FFFFFF' },
    { id: 'prugna',   label: 'Prugna',   hex: '#8A3B5C', ink: '#FFFFFF' },
    { id: 'grafite',  label: 'Grafite',  hex: '#4A4A4A', ink: '#FFFFFF' }
  ];
  const DEFAULT_ID = 'petrolio';
  const byId = id => PALETTE.find(p => p.id === id) || null;

  function hexToRgb(hex) {
    const h = String(hex).replace('#', '');
    const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
    return [n >> 16 & 255, n >> 8 & 255, n & 255];
  }
  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b); let h = 0, s = 0; const l = (mx + mn) / 2;
    if (mx !== mn) {
      const d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
      h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h /= 6;
    }
    return [h, s, l];
  }

  /* tinta dominante della copertina (tonalità + saturazione), ignorando grigi, bianchi e neri */
  const domCache = new WeakMap();
  function dominant(img) {
    if (domCache.has(img)) return domCache.get(img);
    const n = 64, c = document.createElement('canvas'); c.width = n; c.height = n;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, n, n);
    const d = x.getImageData(0, 0, n, n).data;
    const bins = Array.from({ length: 36 }, () => ({ w: 0, sx: 0, sy: 0, ss: 0, sl: 0 }));
    let colorful = 0;
    for (let i = 0; i < d.length; i += 4) {
      const [h, s, l] = rgbToHsl(d[i], d[i + 1], d[i + 2]);
      if (s < 0.15 || l < 0.08 || l > 0.94) continue;
      const w = s * (1 - Math.abs(l - 0.5) * 1.3); if (w <= 0) continue;
      colorful++;
      const b = bins[Math.floor(h * 36) % 36];
      b.w += w; b.sx += Math.cos(h * 2 * Math.PI) * w; b.sy += Math.sin(h * 2 * Math.PI) * w; b.ss += s * w; b.sl += l * w;
    }
    let best = -1, bi = 0;
    for (let i = 0; i < 36; i++) { const w = bins[i].w + 0.5 * (bins[(i + 35) % 36].w + bins[(i + 1) % 36].w); if (w > best) { best = w; bi = i; } }
    let res;
    if (colorful / (d.length / 4) < 0.03 || best <= 0) res = null;          // copertina quasi in bianco e nero
    else {
      let sx = 0, sy = 0, ss = 0, sl = 0, w = 0;
      [bins[(bi + 35) % 36], bins[bi], bins[(bi + 1) % 36]].forEach(b => { sx += b.sx; sy += b.sy; ss += b.ss; sl += b.sl; w += b.w; });
      let h = Math.atan2(sy, sx) / (2 * Math.PI); if (h < 0) h += 1;
      res = [h, ss / w, sl / w];
    }
    domCache.set(img, res); return res;
  }

  /* colore della palette più vicino alla copertina */
  function autoId(img) {
    if (!img) return DEFAULT_ID;
    const dom = dominant(img);
    if (!dom || dom[1] < 0.18) return 'grafite';
    let bestId = DEFAULT_ID, bestD = Infinity;
    PALETTE.forEach(p => {
      if (p.id === 'grafite') return;
      const [h, s, l] = rgbToHsl(...hexToRgb(p.hex));
      let dh = Math.abs(h - dom[0]); dh = Math.min(dh, 1 - dh);
      const dist = dh * 4 + Math.abs(l - dom[2]) * 0.8 + Math.abs(s - dom[1]) * 0.3;
      if (dist < bestD) { bestD = dist; bestId = p.id; }
    });
    return bestId;
  }

  /* scelte manuali per libro (chiave = titolo normalizzato), comuni a Postcard e Citazioni */
  const PICK_KEY = 'audiobook-card-cornice';
  const picks = (() => { try { return JSON.parse(localStorage.getItem(PICK_KEY) || '{}') || {}; } catch (e) { return {}; } })();
  const keyOf = title => String(title || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || '_';
  function setPick(title, id) {
    const k = keyOf(title);
    if (id && byId(id)) picks[k] = id; else delete picks[k];
    try { localStorage.setItem(PICK_KEY, JSON.stringify(picks)); } catch (e) {}
  }
  /* colore della cornice di un libro: scelta manuale, altrimenti quello più vicino alla copertina */
  function colorFor(title, img) {
    const manual = byId(picks[keyOf(title)]);
    const auto = byId(autoId(img));
    return Object.assign({}, manual || auto, { manual: !!manual, autoLabel: auto.label });
  }

  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  /* Mette la cornice attorno al disegno della sezione.
     content: canvas della finestra (WIN.w × WIN.h, moltiplicati per scale).
     o.kind: 'postcard' | 'citazione'; o.color: voce della palette; o.bleed: abbondanza 2 mm;
     o.round: angoli arrotondati come dopo la raggiatrice (solo anteprima, mai nei file da stampare). */
  function frame(content, o) {
    const s = o.scale || 1, bl = o.bleed ? BLEED : 0;
    const c = o.canvas || document.createElement('canvas');
    c.width = Math.round((CARD.w + 2 * bl) * s); c.height = Math.round((CARD.h + 2 * bl) * s);
    const x = c.getContext('2d'); x.setTransform(s, 0, 0, s, 0, 0);
    x.clearRect(0, 0, CARD.w + 2 * bl, CARD.h + 2 * bl);
    x.save();
    if (o.round && !bl) { roundRect(x, 0, 0, CARD.w, CARD.h, OUTER_R); x.clip(); }
    x.fillStyle = o.kind === 'citazione' ? AVORIO : o.color.hex;
    x.fillRect(0, 0, CARD.w + 2 * bl, CARD.h + 2 * bl);
    const wx = bl + BORDER, wy = bl + BORDER;
    x.save(); roundRect(x, wx, wy, WIN.w, WIN.h, INNER_R); x.clip();
    x.drawImage(content, wx, wy, WIN.w, WIN.h); x.restore();
    if (o.kind === 'citazione') {
      x.lineWidth = LINE; x.strokeStyle = o.color.hex;
      roundRect(x, wx + LINE / 2, wy + LINE / 2, WIN.w - LINE, WIN.h - LINE, INNER_R - LINE / 2); x.stroke();
    }
    x.restore();
    return c;
  }

  /* Correzione dei toni per la stampa su un canvas già disegnato. g: gamma (> 1 apre le ombre, nero e bianco restano fermi),
     sat: saturazione, con: contrasto attorno al grigio medio (1 = invariato). */
  function tone(canvas, { g = 1, sat = 1, con = 1 }) {
    if (g === 1 && sat === 1 && con === 1) return canvas;
    const x = canvas.getContext('2d'), im = x.getImageData(0, 0, canvas.width, canvas.height), d = im.data;
    const lut = new Float32Array(256); for (let i = 0; i < 256; i++) lut[i] = Math.max(0, Math.min(255, (Math.pow(i / 255, 1 / g) - 0.5) * con * 255 + 127.5));
    for (let i = 0; i < d.length; i += 4) {
      const r = lut[d[i]], v = lut[d[i + 1]], b = lut[d[i + 2]], y = 0.299 * r + 0.587 * v + 0.114 * b;
      d[i] = y + (r - y) * sat; d[i + 1] = y + (v - y) * sat; d[i + 2] = y + (b - y) * sat;   // Uint8Clamped: arrotonda e limita da solo
    }
    x.putImageData(im, 0, 0); return canvas;
  }
  /* sigla piccola al centro della cornice in basso: resta sulla carta anche dopo il taglio (prova colori) */
  function mark(canvas, text, ink) {
    const x = canvas.getContext('2d'); x.save(); x.setTransform(1, 0, 0, 1, 0, 0);
    x.fillStyle = ink; x.font = '700 24px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(text, canvas.width / 2, (canvas.height + CARD.h) / 2 - BORDER / 2); x.restore(); return canvas;
  }

  /* guide a schermo sulla carta con abbondanza: rosa = taglio, azzurro = zona sicura dei testi (5 mm) */
  function guides(canvas, scale) {
    const x = canvas.getContext('2d'), s = scale || 1, line = (inset, color) => {
      x.strokeStyle = color; x.lineWidth = 2; x.setLineDash([10, 6]);
      x.strokeRect((BLEED + inset) * s + 1, (BLEED + inset) * s + 1, (CARD.w - 2 * inset) * s - 2, (CARD.h - 2 * inset) * s - 2);
    };
    x.save(); x.setTransform(1, 0, 0, 1, 0, 0); line(0, '#ff2d95'); line(Math.round(5 * MM), '#00b4e6'); x.restore();
  }

  /* Foglio A4 verticale (2480 × 3508 px a 300 dpi) con 9 carte 3×3 centrate.
     cards: canvas con abbondanza (frame(..., { bleed: true })). Tra una carta e l'altra c'è lo spazio scelto
     (predefinito 4 mm): ogni carta ci porta metà, al massimo i suoi 2 mm di abbondanza, così il colore arriva
     fino a ogni taglio e una lama un po' fuori non lascia bordi bianchi. Segni di taglio nel margine esterno. */
  const A4 = { W: 2480, H: 3508, cols: 3, rows: 3 };
  const GAPS = [0, 2, 3, 4, 5];
  function layout(gapMm) {
    const g = GAPS.includes(+gapMm) ? +gapMm : 4, gap = Math.round(g * MM);
    const gw = A4.cols * CARD.w + (A4.cols - 1) * gap, gh = A4.rows * CARD.h + (A4.rows - 1) * gap;
    return { gap, gapMm: g, bleed: Math.min(BLEED, Math.ceil(gap / 2)), x0: Math.floor((A4.W - gw) / 2), y0: Math.floor((A4.H - gh) / 2), gw, gh };
  }
  function sheet(cards, gapMm) {
    const L = layout(gapMm);
    const c = document.createElement('canvas'); c.width = A4.W; c.height = A4.H; const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, A4.W, A4.H);
    const px = i => L.x0 + i * (CARD.w + L.gap), py = j => L.y0 + j * (CARD.h + L.gap), b = L.bleed;
    cards.forEach((cv, i) => {
      const x = px(i % A4.cols), y = py(Math.floor(i / A4.cols)), extra = (cv.width - CARD.w) / 2;
      ctx.save(); ctx.beginPath(); ctx.rect(x - b, y - b, CARD.w + 2 * b, CARD.h + 2 * b); ctx.clip();
      ctx.drawImage(cv, x - extra, y - extra); ctx.restore();
    });
    const cols = Math.min(A4.cols, cards.length), rows = Math.ceil(cards.length / A4.cols), xs = [], ys = [];
    for (let i = 0; i < cols; i++) xs.push(px(i), px(i) + CARD.w);
    for (let j = 0; j < rows; j++) ys.push(py(j), py(j) + CARD.h);
    /* segni lunghi 4 mm, a 1 mm dall'abbondanza; ai lati (margine stretto) al massimo fino a 2,5 mm dal bordo del foglio */
    ctx.fillStyle = '#333333'; const a = b + Math.round(MM), t = 3, x1 = L.x0 + L.gw, y1 = L.y0 + L.gh, len = Math.round(4 * MM);
    const lenV = Math.max(Math.round(MM), Math.min(len, L.y0 - a - Math.round(2.5 * MM)));
    const lenH = Math.max(Math.round(MM), Math.min(len, L.x0 - a - Math.round(2.5 * MM)));
    xs.forEach(x => { ctx.fillRect(x - 1, L.y0 - a - lenV, t, lenV); ctx.fillRect(x - 1, y1 + a, t, lenV); });
    ys.forEach(y => { ctx.fillRect(L.x0 - a - lenH, y - 1, lenH, t); ctx.fillRect(x1 + a, y - 1, lenH, t); });
    return { canvas: c, layout: L };
  }

  /* ---------- foto 10×15 (laboratori fotografici, es. FreePrints) ----------
     Foto orizzontale 1800 × 1200 px (3:2, 300 dpi) con 2 carte affiancate, segni di taglio e un righello di 50 mm.
     Molti laboratori ingrandiscono un po' la foto per stamparla senza bordi: si misura il righello sulla stampa,
     si scrive il valore e tutto il disegno viene ridotto (o ingrandito) di 50 / misura attorno al centro. */
  const PHOTO = { W: 1800, H: 1200, per: 2, gapMm: 4, ruler: 50, min: 47, max: 53, batch: 45 };
  function photoScale(measured) {
    const m = parseFloat(String(measured).replace(',', '.'));
    return m >= PHOTO.min && m <= PHOTO.max ? PHOTO.ruler / m : 1;
  }
  function photoSheet(cards, measured) {
    const s = photoScale(measured), gap = Math.round(PHOTO.gapMm * MM), b = BLEED;
    const c = document.createElement('canvas'); c.width = PHOTO.W; c.height = PHOTO.H; const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, PHOTO.W, PHOTO.H); x.imageSmoothingQuality = 'high';
    x.translate(PHOTO.W / 2, PHOTO.H / 2); x.scale(s, s); x.translate(-PHOTO.W / 2, -PHOTO.H / 2);
    const x0 = Math.floor((PHOTO.W - 2 * CARD.w - gap) / 2), y0 = Math.floor((PHOTO.H - CARD.h) / 2), y1 = y0 + CARD.h;
    const px = i => x0 + i * (CARD.w + gap), xs = [];
    cards.slice(0, PHOTO.per).forEach((cv, i) => {
      const extra = (cv.width - CARD.w) / 2;
      x.save(); x.beginPath(); x.rect(px(i) - b, y0 - b, CARD.w + 2 * b, CARD.h + 2 * b); x.clip();
      x.drawImage(cv, px(i) - extra, y0 - extra); x.restore();
      xs.push(px(i), px(i) + CARD.w);
    });
    const right = xs[xs.length - 1], a = b + 6, t = 3, lv = 28, lh = Math.round(3.5 * MM);
    x.fillStyle = '#333333';
    xs.forEach(v => { x.fillRect(v - 1, y0 - a - lv, t, lv); x.fillRect(v - 1, y1 + a, t, lv); });
    [y0, y1].forEach(v => { x.fillRect(x0 - a - lh, v - 1, lh, t); x.fillRect(right + a, v - 1, lh, t); });
    /* righello verticale nel margine sinistro: 50 mm tra i bordi esterni delle due tacche lunghe */
    const len = PHOTO.ruler * MM, rx = x0 - b - 14, ry = (PHOTO.H - len) / 2;
    x.fillRect(rx - 3, ry, 3, len);
    for (let mm = 0; mm <= PHOTO.ruler; mm += 5) {
      const l = mm % 50 === 0 ? 34 : mm % 10 === 0 ? 20 : 12, y = mm === 0 ? ry : mm === PHOTO.ruler ? ry + len - 3 : ry + mm * MM - 1.5;
      x.fillRect(rx - l, y, l, 3);
    }
    x.save(); x.translate(rx - 28, PHOTO.H / 2); x.rotate(-Math.PI / 2); x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    x.font = '600 24px sans-serif'; x.fillText('50 mm', 0, 0); x.restore();
    return c;
  }

  /* Riquadro «Foto 10×15» della sezione Stampa, uguale per Postcard e Citazioni. o:
       name   prefisso dei file              all()       indici di tutte le carte numerate, in ordine
       num(i) numero della carta             selected()  indici delle carte spuntate
       ensure(idx, say) copertine da Notion  card(i)     → { c: canvas con abbondanza, over }
       zip(files) → Blob · save(blob, nome) · status(testo, avviso)
     Rende { refresh, run }: refresh va chiamata quando cambiano i dati. */
  const PHOTO_KEY = 'audiobook-card-foto';
  function photoPanel(box, o) {
    const st = (() => { try { return JSON.parse(localStorage.getItem(PHOTO_KEY) || '{}') || {}; } catch (e) { return {}; } })();
    const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
    const field = (text, input) => { const l = el('label', 'f', text); l.appendChild(input); return l; };
    const opt = (sel, v, t) => { const n = el('option', '', t); n.value = v; sel.appendChild(n); };
    const save = () => { try { localStorage.setItem(PHOTO_KEY, JSON.stringify({ ruler: ruler.value, out: out.value })); } catch (e) {} };

    const ruler = el('input'); ruler.type = 'number'; ruler.min = PHOTO.min; ruler.max = PHOTO.max; ruler.step = '0.1'; ruler.inputMode = 'decimal';
    ruler.value = photoScale(st.ruler) !== 1 ? st.ruler : '50';
    const out = el('select'); opt(out, 'zip', 'Un file ZIP (PC)'); opt(out, 'jpg', 'Foto singole (telefono)');
    out.value = st.out || (window.matchMedia && matchMedia('(pointer: coarse)').matches ? 'jpg' : 'zip');
    const batch = el('select'), info = el('p', 'hint');
    const bBatch = el('button', 'btn sm primary', 'Scarica il gruppo'), bSel = el('button', 'btn sm', '10×15 con le selezionate');
    bBatch.type = bSel.type = 'button';
    const row = b => { const d = el('div', 'btns'); d.appendChild(b); return d; };
    box.textContent = '';
    box.append(el('h3', 'abc-sub', 'Foto 10×15'),
      el('p', 'hint', 'Per i laboratori fotografici come FreePrints: 2 carte per foto, segni di taglio e un righello di 50 mm. Scegli carta opaca e controlla che l’app non ritagli la foto.'),
      field('Righello misurato sulla stampa (mm)', ruler), info,
      field('Scarica come', out), field('Gruppi da ' + PHOTO.batch + ' foto (in ordine di numero)', batch), row(bBatch), row(bSel),
      el('p', 'hint', 'Per la prima prova spunta 6–8 carte in elenco e usa «10×15 con le selezionate».'));

    const describe = () => {
      const v = parseFloat(ruler.value), ok = v >= PHOTO.min && v <= PHOTO.max, s = photoScale(ruler.value);
      info.className = ok ? 'hint' : 'hint warn';
      info.textContent = !ok ? 'Scrivi una misura tra ' + PHOTO.min + ' e ' + PHOTO.max + ' mm. Fino ad allora non viene applicata nessuna correzione.'
        : s === 1 ? 'Lascia 50 per la prova. Poi misura il righello sulla foto stampata: se non è 50 mm, scrivi qui il valore e le carte usciranno a misura.'
          : 'Correzione attiva: le carte vengono disegnate al ' + (s * 100).toFixed(1).replace('.', ',') + '%.';
    };
    ruler.addEventListener('input', () => { describe(); save(); }); out.addEventListener('change', save);

    const size = PHOTO.batch * PHOTO.per;
    const groups = () => { const L = o.all(), g = []; for (let k = 0; k < L.length; k += size) g.push(L.slice(k, k + size)); return g; };
    function refresh() {
      const G = groups(), prev = +batch.value || 0; batch.textContent = '';
      if (!G.length) opt(batch, '', 'Nessuna carta disponibile');
      G.forEach((g, k) => opt(batch, k, 'Gruppo ' + (k + 1) + ' · N° ' + o.num(g[0]) + '–' + o.num(g[g.length - 1]) + ' (' + Math.ceil(g.length / PHOTO.per) + ' foto)'));
      if (G.length) batch.value = prev < G.length ? prev : 0;
      bBatch.disabled = !G.length;
    }
    /* x (facoltativo): { ensure: indici per le copertine, card: disegno di un elemento dell'elenco } per elenchi speciali (prova colori) */
    async function run(btn, idx, tag, x = {}) {
      if (!idx || !idx.length) { o.status('Seleziona almeno una carta.', true); return; }
      const label = btn.textContent; bBatch.disabled = bSel.disabled = btn.disabled = true; let over = 0;
      const single = out.value === 'jpg', files = [], n = Math.ceil(idx.length / PHOTO.per);
      try {
        btn.textContent = 'Copertine da Notion…'; await o.ensure(x.ensure || idx, t => { btn.textContent = t; });
        for (let k = 0; k < n; k++) {
          btn.textContent = 'Foto ' + (k + 1) + ' di ' + n + '…';
          const cvs = [];
          for (const i of idx.slice(k * PHOTO.per, (k + 1) * PHOTO.per)) { const r = await (x.card || o.card)(i); if (r.over) over++; cvs.push(r.c); }
          const sc = photoSheet(cvs, ruler.value);
          const blob = await new Promise((ok, no) => sc.toBlob(v => v ? ok(v) : no(new Error('memoria insufficiente')), 'image/jpeg', 0.96));
          const name = o.name + '-10x15-' + tag + String(k + 1).padStart(3, '0') + '.jpg';
          cvs.concat(sc).forEach(c => { c.width = c.height = 0; });          // libera memoria: conta sul telefono
          if (single) { o.save(blob, name); await new Promise(r => setTimeout(r, 400)); }
          else files.push({ name, data: new Uint8Array(await blob.arrayBuffer()) });
        }
        if (!single) o.save(o.zip(files), o.name + '-foto-10x15' + (tag ? '-' + tag.replace(/-$/, '') : '') + '.zip');
        o.status((single ? 'Download completato: ' : 'ZIP scaricato: ') + n + ' foto 10×15 con ' + idx.length + (idx.length === 1 ? ' carta' : ' carte') + '.'
          + (single && n > 1 ? ' Se il browser chiede di scaricare più file, consenti.' : '')
          + (idx.length % PHOTO.per ? ' L’ultima foto ha una carta sola.' : '')
          + (over ? ' ' + over + (over === 1 ? ' carta con testo al limite: controllala.' : ' carte con testo al limite: controllale.') : ''), over);
      } catch (e) { o.status('Esportazione non riuscita: ' + e.message, true); }
      finally { btn.textContent = label; btn.disabled = bSel.disabled = false; bBatch.disabled = !groups().length; }
    }
    bBatch.addEventListener('click', () => { const k = +batch.value || 0; run(bBatch, groups()[k], 'gruppo' + (k + 1) + '-'); });
    bSel.addEventListener('click', () => run(bSel, o.selected(), ''));
    describe(); refresh();
    return { refresh, run: (btn, list, tag, x) => run(btn, list, tag, x) };
  }

  /* Riquadro «Cornice» per il libro corrente: Automatico + i 10 colori della palette.
     get() → { title, img } del libro corrente; onPick() ridisegna l'anteprima. */
  function picker(box, get, onPick) {
    box.textContent = '';
    const st = get(); if (!st || !st.title) { box.textContent = 'Nessun libro selezionato.'; return; }
    const col = colorFor(st.title, st.img), cur = picks[keyOf(st.title)] || '';
    const mk = (id, label, hex, title) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'abc-sw' + ((cur || '') === id ? ' on' : '');
      b.setAttribute('aria-pressed', (cur || '') === id ? 'true' : 'false'); b.title = title || label;
      const i = document.createElement('i'); i.style.background = hex; b.appendChild(i);
      const t = document.createElement('span'); t.textContent = label; b.appendChild(t);
      b.addEventListener('click', () => { setPick(st.title, id); picker(box, get, onPick); onPick(); });
      box.appendChild(b);
    };
    mk('', 'Automatico', byId(autoId(st.img)).hex, 'Il colore della palette più vicino alla copertina: ' + col.autoLabel);
    PALETTE.forEach(p => mk(p.id, p.label, p.hex));
  }

  window.ABCard = { MM, CARD, WIN, BORDER, BLEED, OUTER_R, AVORIO, PALETTE, A4, GAPS, PER_SHEET: A4.cols * A4.rows,
    colorFor, setPick, autoId, frame, guides, layout, sheet, PHOTO, photoSheet, photoPanel, tone, mark, picker };

  /* sezione corrente, per riaprire Audiobook card dove la si era lasciata */
  try { const sec = document.documentElement.getAttribute('data-abc'); if (sec) localStorage.setItem('audiobook-card-sezione', sec); } catch (e) {}
})();
