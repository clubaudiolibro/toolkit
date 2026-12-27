/* GuitarSlice — PDF e immagine PNG dello spartito (sempre su fondo bianco) e scaricamento dei file.
   Lo spartito si ridisegna a parte, su tela, con una larghezza fissa: il risultato non dipende dallo schermo. */
import { tagli, impagina, creaPdf, nomeFile } from './pdf.js';
import { leggiSpartito, preparaRighi, disegnaPerStampa } from './spartito.js';

const LARGHEZZA = 1800, MARGINE = 90, MASSIMA_PNG = 14000;
const PAGINA_L = LARGHEZZA + MARGINE * 2, PAGINA_A = Math.round(PAGINA_L * 842 / 595);
const CARATTERE = '"Atkinson Hyperlegible Next", sans-serif';

function tela(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff';
  g.fillRect(0, 0, w, h);
  return [c, g];
}

/** Copia sul foglio la fascia da..a dello spartito disegnato a pezzi. */
function copia(g, disegno, da, a, x, y, scala = 1) {
  g.save();
  g.beginPath();
  g.rect(x, y, LARGHEZZA * scala, (a - da) * scala);
  g.clip();
  for (const p of disegno.pezzi) {
    if (p.y + p.tela.height <= da || p.y >= a) continue;
    g.drawImage(p.tela, x + p.x * scala, y + (p.y - da) * scala, p.tela.width * scala, p.tela.height * scala);
  }
  g.restore();
}

function posizioniDiTaglio(disegno) {
  const [, g] = tela(LARGHEZZA, 1);
  const vuota = y => {
    if (y <= 0 || y >= disegno.altezza) return false;
    g.fillStyle = '#fff'; g.fillRect(0, 0, LARGHEZZA, 1);
    copia(g, disegno, y, y + 1, 0, 0);
    const d = g.getImageData(0, 0, LARGHEZZA, 1).data;
    for (let i = 0; i < d.length; i += 4) if (d[i] < 250 || d[i + 1] < 250 || d[i + 2] < 250) return false;
    return true;
  };
  return tagli(disegno.righe, disegno.altezza, vuota);
}

/** Titolo, artista e (per parti e loop) quali battute. → altezza occupata */
function intestazione(g, { titolo, artista, sotto }, y) {
  g.fillStyle = '#111';
  g.textAlign = 'center';
  g.textBaseline = 'top';
  let alto = y;
  const riga = (testo, peso, misura, colore) => {
    if (!testo) return;
    g.font = `${peso} ${misura}px ${CARATTERE}`;
    g.fillStyle = colore;
    g.fillText(testo, PAGINA_L / 2, alto, LARGHEZZA);
    alto += Math.round(misura * 1.4);
  };
  riga(titolo, 800, 56, '#111');
  riga(artista, 400, 34, '#444');
  riga(sotto, 400, 28, '#666');
  return alto - y + 24;
}

/**
 * formato: 'pdf' | 'png'
 * cosa: { bytes, titolo, artista, sotto, traccia, pentagramma, intervallo: {da, a} | null }
 * → { nome, blob, pagine }
 */
export async function esporta(formato, cosa) {
  const score = leggiSpartito(cosa.bytes);       // una copia a sé: quella che suona non si tocca
  preparaRighi(score, cosa.pentagramma);
  const disegno = await disegnaPerStampa(score, LARGHEZZA, cosa);
  const nome = nomeFile(cosa.titolo, cosa.artista, cosa.sotto?.replace(/·/g, '-'), formato);

  if (formato === 'png') {
    const [, prova] = tela(1, 1);
    const testa = intestazione(prova, cosa, 0);
    const alta = MARGINE * 2 + testa + disegno.altezza, scala = Math.min(1, MASSIMA_PNG / alta);
    const [c, g] = tela(Math.round(PAGINA_L * scala), Math.round(alta * scala));
    g.scale(scala, scala);
    intestazione(g, cosa, MARGINE);
    copia(g, disegno, 0, disegno.altezza, MARGINE, MARGINE + testa);
    const blob = await new Promise(ok => c.toBlob(ok, 'image/png'));
    if (!blob) throw new Error('L’immagine è troppo grande per questo dispositivo: prova con il PDF.');
    return { nome, blob, pagine: 1 };
  }

  const [, prova] = tela(1, 1);
  const testa = intestazione(prova, cosa, 0);
  const spazio = PAGINA_A - MARGINE * 2 - 40;             // in fondo c'è il numero di pagina
  const parti = impagina(posizioniDiTaglio(disegno), spazio - testa, spazio);
  const pagine = [];
  for (const [i, { da, a }] of parti.entries()) {
    const [c, g] = tela(PAGINA_L, PAGINA_A);
    const sopra = MARGINE + (i ? 0 : intestazione(g, cosa, MARGINE));
    const scala = Math.min(1, (i ? spazio : spazio - testa) / (a - da));
    copia(g, disegno, da, a, MARGINE + LARGHEZZA * (1 - scala) / 2, sopra, scala);
    if (parti.length > 1) {
      g.fillStyle = '#666'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.font = `400 28px ${CARATTERE}`;
      g.fillText(`${i + 1} di ${parti.length}`, PAGINA_L / 2, PAGINA_A - MARGINE / 2);
    }
    const url = c.toDataURL('image/jpeg', 0.92);
    pagine.push({ jpeg: Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), x => x.charCodeAt(0)), w: c.width, h: c.height });
    c.width = c.height = 0;                                // libera subito la memoria (tablet)
  }
  return { nome, blob: new Blob([creaPdf(pagine)], { type: 'application/pdf' }), pagine: pagine.length };
}

export function scarica(nome, blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nome;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
