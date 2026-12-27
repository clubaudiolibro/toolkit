/* GuitarSlice — funzioni pure su cartelle, brani e file (senza pagina né rete: hanno i loro test). */

export const ESTENSIONI = ['gp', 'gpx', 'gp3', 'gp4', 'gp5'];
export const PESO_MASSIMO = 20 * 1024 * 1024;

export function estensione(nomeFile) {
  const m = /\.([a-z0-9]+)$/i.exec(nomeFile || '');
  const e = m ? m[1].toLowerCase() : '';
  return ESTENSIONI.includes(e) ? e : null;
}
export const titoloDaFile = nome => nome.replace(/\.[a-z0-9]+$/i, '').replace(/[_]+/g, ' ').trim() || 'Senza titolo';

export const senzaAccenti = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const perNome = (a, b) => a.localeCompare(b, 'it', { sensitivity: 'base', numeric: true });
export const ordinaCartelle = lista => [...lista].sort((a, b) => (a.ordine - b.ordine) || perNome(a.nome, b.nome));
export const ordinaBrani = lista => [...lista].sort((a, b) => perNome(a.titolo, b.titolo) || perNome(a.artista, b.artista));

/** Tutte le parole cercate devono comparire in titolo o artista. */
export function cerca(tablature, testo) {
  const parole = senzaAccenti(testo).split(/\s+/).filter(Boolean);
  return tablature.filter(t => { const s = senzaAccenti(t.titolo + ' ' + t.artista); return parole.every(p => s.includes(p)); });
}
export const recenti = (tablature, quante = 20) =>
  tablature.filter(t => t.aperta_il).sort((a, b) => Date.parse(b.aperta_il) - Date.parse(a.aperta_il)).slice(0, quante);

/** Cartelle in ordine ad albero: [{cartella, livello}] */
export function albero(cartelle, padre = null, livello = 0, visti = new Set()) {
  return ordinaCartelle(cartelle.filter(c => (c.padre_id || null) === padre)).flatMap(c => {
    if (visti.has(c.id)) return [];
    visti.add(c.id);
    return [{ cartella: c, livello }, ...albero(cartelle, c.id, livello + 1, visti)];
  });
}
/** La cartella e tutte le sue sottocartelle, dalle più profonde alla radice del ramo. */
export function ramo(cartelle, id) {
  return [...cartelle.filter(c => c.padre_id === id).flatMap(c => ramo(cartelle, c.id)), id];
}
/** Dove si può spostare una cartella: ovunque tranne dentro se stessa. */
export function destinazioni(cartelle, idDaSpostare = null) {
  const vietate = new Set(idDaSpostare ? ramo(cartelle, idDaSpostare) : []);
  return albero(cartelle).filter(v => !vietate.has(v.cartella.id));
}
export function percorso(cartelle, id) {
  const per = new Map(cartelle.map(c => [c.id, c])), su = [];
  for (let c = per.get(id); c && !su.includes(c); c = per.get(c.padre_id)) su.unshift(c);
  return su;
}

export function orologio(ms) {
  const s = Math.max(0, Math.floor((ms || 0) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
