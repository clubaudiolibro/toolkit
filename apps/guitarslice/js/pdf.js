/* GuitarSlice — funzioni pure per l'esportazione: dove tagliare, come impaginare, come scrivere il PDF. */

/**
 * Dove tagliare fra una riga di spartito e l'altra (mai dentro una riga).
 * righe: [{ y, h }] dall'alto; vuota(y) dice se quella linea di pixel è tutta bianca.
 * → posizioni [0, …, altezza]
 */
export function tagli(righe, altezza, vuota = () => true) {
  const t = [0];
  for (let i = 1; i < righe.length; i++) {
    const sopra = righe[i - 1].y + righe[i - 1].h, sotto = righe[i].y, meta = Math.round((sopra + sotto) / 2);
    const margine = Math.round(Math.abs(sotto - sopra) / 2) + 40;
    let scelto = meta;
    for (let d = 0; d <= margine; d++) {
      if (vuota(meta - d)) { scelto = meta - d; break; }
      if (vuota(meta + d)) { scelto = meta + d; break; }
    }
    if (scelto > t[t.length - 1] && scelto < altezza) t.push(scelto);
  }
  t.push(altezza);
  return t;
}

/** Raccoglie le fasce in pagine intere. → [[{ da, a }]] (una fascia per pagina; se è troppo alta sta da sola e si rimpicciolisce) */
export function impagina(posizioni, prima, altre) {
  const pagine = [];
  let da = posizioni[0];
  while (da < posizioni[posizioni.length - 1]) {
    const spazio = pagine.length ? altre : prima;
    const dopo = posizioni.filter(p => p > da);
    const a = [...dopo].reverse().find(p => p - da <= spazio) ?? dopo[0];
    pagine.push({ da, a });
    da = a;
  }
  return pagine;
}

export function nomeFile(titolo, artista, aggiunta, estensione) {
  const base = [titolo, artista, aggiunta].filter(Boolean).join(' - ')
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
  return (base || 'tablatura') + '.' + estensione;
}

/** PDF in formato A4 con un'immagine JPEG a pagina intera per ogni pagina. pagine: [{ jpeg: Uint8Array, w, h }] */
export function creaPdf(pagine) {
  const testo = new TextEncoder(), pezzi = [], posizioni = [];
  let lunghezza = 0;
  const scrivi = x => { const b = typeof x === 'string' ? testo.encode(x) : x; pezzi.push(b); lunghezza += b.length; };
  const oggetto = (n, ...parti) => { posizioni[n] = lunghezza; scrivi(`${n} 0 obj\n`); parti.forEach(scrivi); scrivi('\nendobj\n'); };
  const n = pagine.length;
  scrivi('%PDF-1.4\n%âãÏÓ\n');
  oggetto(1, '<< /Type /Catalog /Pages 2 0 R >>');
  oggetto(2, `<< /Type /Pages /Count ${n} /Kids [${pagine.map((p, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`);
  pagine.forEach((p, i) => {
    const pagina = 3 + i * 3, disegno = 'q 595 0 0 842 0 0 cm /I Do Q';
    oggetto(pagina, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /I ${pagina + 2} 0 R >> >> /Contents ${pagina + 1} 0 R >>`);
    oggetto(pagina + 1, `<< /Length ${disegno.length} >>\nstream\n${disegno}\nendstream`);
    oggetto(pagina + 2, `<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`, p.jpeg, '\nendstream');
  });
  const tabella = lunghezza, quanti = 3 + n * 3;
  scrivi(`xref\n0 ${quanti}\n0000000000 65535 f \n`);
  for (let i = 1; i < quanti; i++) scrivi(String(posizioni[i]).padStart(10, '0') + ' 00000 n \n');
  scrivi(`trailer\n<< /Size ${quanti} /Root 1 0 R >>\nstartxref\n${tabella}\n%%EOF\n`);
  const tutto = new Uint8Array(lunghezza);
  let o = 0;
  for (const b of pezzi) { tutto.set(b, o); o += b.length; }
  return tutto;
}
