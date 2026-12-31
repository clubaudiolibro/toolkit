/* Lettore ePub — ricerca nel testo. Ignora maiuscole, accenti, tipo di apostrofo o virgolette, spazi doppi e trattini di sillabazione.
   Il testo di ogni capitolo si prepara alla prima ricerca e resta in memoria finché il libro è aperto. */
const UGUALI = { '’': "'", '‘': "'", 'ʼ': "'", '`': "'", '“': '"', '”': '"', '«': '"', '»': '"', '–': '-', '—': '-', '…': '...' };
const semplice = c => /\s/.test(c) ? ' ' : UGUALI[c] ?? c.normalize('NFD').replace(/[\u0300-\u036f\u00ad\u200b]/g, '').toLowerCase();
const BLOCCO = 'p,h1,h2,h3,h4,h5,h6,li,div,blockquote,dd,dt,td,th,pre,section,article,figcaption';

/** Testo semplificato (t) e, per ogni suo carattere, da dove viene nel capitolo (punti). */
function leggi(doc) {
  const punti = []; let t = '', prima = null;
  const w = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (n.parentElement.closest('script,style,rt,rp')) continue;
    const blocco = n.parentElement.closest(BLOCCO), d = n.data;
    if (blocco !== prima && t && !t.endsWith(' ')) { t += ' '; punti.push(null); }   // tra due paragrafi c'è sempre uno spazio
    prima = blocco;
    for (let i = 0; i < d.length; i++) for (const c of semplice(d[i])) {
      if (c === ' ' && (!t || t.endsWith(' '))) continue;
      t += c; punti.push([n, i]);
    }
  }
  return { t, punti };
}
const pulita = s => [...s].map(semplice).join('').replace(/ +/g, ' ').trim();

export function creaRicerca(vista) {
  const testi = new Map(), sezioni = vista.book.sections;
  /** Un risultato alla volta: { cfi, capitolo, pre, trovato, post } */
  return async function* (frase) {
    const q = pulita(frase);
    if (q.length < 2) return;
    for (let s = 0; s < sezioni.length; s++) {
      if (!sezioni[s].createDocument) continue;
      if (testi.has(s) && !testi.get(s).includes(q)) continue;
      let doc = await sezioni[s].createDocument();
      // capitolo scritto male: foliate lo mostra come HTML, quindi va letto così anche qui o i punti non combaciano
      if (doc?.querySelector('parsererror') && vista.book.loadText) doc = new DOMParser().parseFromString(await vista.book.loadText(sezioni[s].id), 'text/html');
      if (!doc?.body) { testi.set(s, ''); continue; }
      const { t, punti } = leggi(doc);
      testi.set(s, t);
      const pezzo = (a, b) => { let o = '', u; for (let i = Math.max(0, a); i < Math.min(b, t.length); i++) { const p = punti[i]; if (!p) o += ' '; else if (!u || u[0] !== p[0] || u[1] !== p[1]) o += /\s/.test(p[0].data[p[1]]) ? ' ' : p[0].data[p[1]]; u = p; } return o; };
      for (let i = t.indexOf(q); i >= 0; i = t.indexOf(q, i + q.length)) {
        const fine = i + q.length, a = punti[i], b = punti[fine - 1];
        const r = doc.createRange(); r.setStart(a[0], a[1]); r.setEnd(b[0], b[1] + 1);
        yield { cfi: vista.getCFI(s, r), indice: s, capitolo: vista.getProgressOf(s, r).tocItem?.label?.trim() || '',
          pre: i > 45 ? '…' + pezzo(i - 45, i).replace(/^\S+\s(?=.)/, '') : pezzo(0, i), trovato: pezzo(i, fine), post: pezzo(fine, fine + 70) + (fine + 70 < t.length ? '…' : '') };
      }
      await new Promise(ok => setTimeout(ok));   // lascia respirare la pagina tra un capitolo e l'altro
    }
  };
}
