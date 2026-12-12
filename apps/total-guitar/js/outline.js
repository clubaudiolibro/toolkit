/**
 * outline.js — Path, esercizi e task scritti come testo (per crearne tanti in una volta e per copiarli).
 * Nessun DOM, testabile.
 *
 * Formato (una riga = una cosa; righe vuote ignorate):
 *   # Nome del Path              un Path
 *   testo                        subito sotto un Path: la sua descrizione
 *   ## Titolo dell'esercizio     un esercizio (nel Path sopra; prima di ogni # resta senza Path)
 *   - task                       un task dell'esercizio ( «- [x] task» = già fatto )
 *   Etichetta: https://…         un link (YouTube, siti…); anche solo l'indirizzo
 *   > testo  (o testo semplice)  note dell'esercizio
 * Lo stesso titolo di esercizio in più Path = lo stesso esercizio (in tutti quei Path).
 */

const URL_RE = /(https?:\/\/[^\s<>"]+)/i;
export const keyOf = (s) => String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();

/**
 * Legge il testo. Restituisce { paths: [{ nome, descrizione, esercizi: [chiave] }],
 *   esercizi: [{ key, titolo, note, tasks: [{ titolo, fatto }], links: [{ url, etichetta }] }], errors: [string] }
 */
export function parseOutline(text) {
  const paths = [];
  const esercizi = new Map();
  const errors = [];
  let path = null, es = null;
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  lines.forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    let m;
    if ((m = line.match(/^##\s*(.+)$/))) {
      const titolo = m[1].trim().slice(0, 160);
      const key = keyOf(titolo);
      if (!esercizi.has(key)) esercizi.set(key, { key, titolo, note: '', tasks: [], links: [] });
      es = esercizi.get(key);
      if (path && !path.esercizi.includes(key)) path.esercizi.push(key);
      return;
    }
    if ((m = line.match(/^#\s*(.+)$/))) {
      const nome = m[1].trim().slice(0, 120);
      path = paths.find((p) => keyOf(p.nome) === keyOf(nome)) || null;
      if (!path) { path = { nome, descrizione: '', esercizi: [] }; paths.push(path); }
      es = null;
      return;
    }
    if ((m = line.match(/^[-*•]\s*(?:\[( |x|X)\]\s*)?(.+)$/)) && !URL_RE.test(m[2])) {
      if (!es) { errors.push(`Riga ${i + 1}: il task «${m[2].trim()}» non è sotto un esercizio (##).`); return; }
      const titolo = m[2].trim().slice(0, 200);
      if (!es.tasks.some((t) => keyOf(t.titolo) === keyOf(titolo))) es.tasks.push({ titolo, fatto: /x/i.test(m[1] || '') });
      return;
    }
    if ((m = line.match(URL_RE))) {
      if (!es) { errors.push(`Riga ${i + 1}: il link non è sotto un esercizio (##).`); return; }
      const url = m[1].replace(/[).,;]+$/, '');
      const etichetta = line.slice(0, m.index).replace(/^[-*•>\s]+/, '').replace(/[\s:–—-]+$/, '').trim().slice(0, 80);
      if (!es.links.some((l) => l.url === url)) es.links.push({ url, etichetta });
      return;
    }
    const txt = line.replace(/^>\s?/, '');
    if (es) es.note = (es.note ? es.note + '\n' : '') + txt;
    else if (path) path.descrizione = (path.descrizione ? path.descrizione + '\n' : '') + txt;
    else errors.push(`Riga ${i + 1}: «${txt}» non è sotto un Path (#) né sotto un esercizio (##).`);
  });
  return { paths, esercizi: [...esercizi.values()], errors };
}

/**
 * Scrive Path, esercizi e task come testo (stesso formato). I collegamenti a drill e tablature non hanno
 * una forma testuale e non vengono scritti.
 *   paths: [{ id, nome, descrizione }] in ordine; members: Map(pathId → [esercizio] in ordine);
 *   loose: esercizi senza Path; tasksOf(id) → [task] in ordine
 */
export function toOutline({ paths, members, loose = [], tasksOf }) {
  const out = [];
  const writeEs = (e) => {
    out.push('## ' + e.titolo);
    for (const line of String(e.note || '').split('\n')) if (line.trim()) out.push('> ' + line.trim());
    for (const l of (e.collegamenti || []).filter((x) => x && x.tipo === 'url')) out.push((l.etichetta ? l.etichetta + ': ' : '') + l.url);
    for (const t of tasksOf(e.id)) out.push(`- [${t.fatto ? 'x' : ' '}] ${t.titolo}`);
  };
  for (const e of loose) { writeEs(e); out.push(''); }
  for (const p of paths) {
    out.push('# ' + p.nome);
    for (const line of String(p.descrizione || '').split('\n')) if (line.trim()) out.push(line.trim());
    out.push('');
    for (const e of members.get(p.id) || []) { writeEs(e); out.push(''); }
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

/** Testo di esempio mostrato nella schermata «Importa da testo». */
export const ESEMPIO = `# Improvvisare con il CAGED
Muoversi su tutto il manico con le cinque forme.

## Studio delle forme
Lezione sulle forme: https://www.youtube.com/watch?v=xxxxxxxxxxx
- Forma E a 80 BPM
- Forma A a 80 BPM
- Tutte e cinque di fila

## Posizione delle note
> 10 minuti al giorno, una corda alla volta

# Canzoni
## Wish You Were Here
Tab: https://www.songsterr.com/esempio
- Impara la canzone
- Registrati
- Carica su YouTube
`;
