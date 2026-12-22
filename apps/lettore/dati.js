/* Lettore ePub — dati online (tabella `lettore_libri`, spazio file privato `lettore-epub`: vedi supabase/lettore.sql).
   - I libri restano online solo durante la lettura: «Elimina» toglie file, segnalibri, evidenziazioni e posizione.
   - Punto di lettura, segnalibri ed evidenziazioni si scrivono prima in questo browser e poi online: se la rete manca
     o la pagina si chiude, la modifica resta in attesa e parte alla prima occasione.
   - Ogni evidenziazione di almeno 3 parole entra nell'archivio `citazioni` (origine «epub») e lì resta anche dopo aver
     eliminato il libro. Se la frase c'è già (per esempio dal Kobo) non si aggiunge; al contrario, l'import dal Kobo
     confronta ogni evidenziazione con tutto l'archivio, quindi riconosce anche quelle fatte qui (apps/citazioni/cloud.js). */
const LIBRI = 'lettore_libri', SPAZIO = 'lettore-epub', CITAZIONI = 'citazioni', ATTESA = 'lettore.attesa.';
let client, utente;

/** Lancia un errore con `tipo`: "accesso" | "rete" | "preparare" (script SQL non eseguito) | "altro" */
function errore(tipo, e) { return Object.assign(new Error((e && e.message) || tipo), { tipo }); }
function classifica(e) {
  const m = String((e && e.message) || ''), s = Number(e && (e.status || e.statusCode));
  if (e && e.tipo) return e;
  if (/^(42P01|PGRST205)$/.test((e && e.code) || '') || /bucket not found/i.test(m)) return errore('preparare', e);
  if (s === 401 || /jwt|not authenticated/i.test(m)) return errore('accesso', e);
  if (!navigator.onLine || /fetch|network|load failed/i.test(m)) return errore('rete', e);
  return errore('altro', e);
}
async function chiedi(q) { let r; try { r = await q; } catch (e) { throw classifica(e); } if (r.error) throw classifica(r.error); return r.data; }

export async function collega() {
  try {
    const c = await Toolbox.getClient();
    const stato = c ? await Toolbox.checkSession() : 'config';
    if (stato !== 'ok') throw errore(stato === 'rete' ? 'rete' : 'accesso');
    utente = (await Toolbox.getUser()).id;
    client = c;
  } catch (e) { throw classifica(e); }
}

/* ---------- libri ---------- */
export async function elenco() {
  await svuotaAttese();
  const righe = await chiedi(client.from(LIBRI).select('*').order('aggiunto_il', { ascending: false }));
  righe.forEach(r => Object.assign(r, attesa(r.id)));   // ciò che non è ancora partito vale più della copia online
  const vivi = new Set(righe.map(r => r.id));
  chiaviAttesa().filter(k => !vivi.has(k)).forEach(k => localStorage.removeItem(ATTESA + k));   // libri eliminati altrove
  return righe.sort((a, b) => ((b.letto_il || b.aggiunto_il) > (a.letto_il || a.aggiunto_il) ? 1 : -1));
}
export async function carica(file, { titolo, autore, copertina }) {
  const id = crypto.randomUUID(), percorso = `${utente}/${id}.epub`;
  await chiedi(client.storage.from(SPAZIO).upload(percorso, file, { contentType: 'application/epub+zip' }));
  try {
    return await chiedi(client.from(LIBRI).insert({ id, user_id: utente, titolo, autore, copertina, file: percorso, peso: file.size }).select('*').single());
  } catch (e) { client.storage.from(SPAZIO).remove([percorso]).catch(() => {}); throw e; }
}
export async function scarica(libro) {
  const blob = await chiedi(client.storage.from(SPAZIO).download(libro.file));
  return new File([blob], 'libro.epub', { type: 'application/epub+zip' });
}
export async function elimina(libro) {   // prima il file: se qualcosa va storto il libro resta in elenco e si riprova
  await chiedi(client.storage.from(SPAZIO).remove([libro.file]));
  await chiedi(client.from(LIBRI).delete().eq('id', libro.id));
  localStorage.removeItem(ATTESA + libro.id);
}

/* ---------- salvataggi: prima qui, poi online ---------- */
const attesa = id => { try { return JSON.parse(localStorage.getItem(ATTESA + id)) || {}; } catch (e) { return {}; } };
const chiaviAttesa = () => Object.keys(localStorage).filter(k => k.startsWith(ATTESA)).map(k => k.slice(ATTESA.length));
let fila = Promise.resolve(), timer;
export function salva(id, patch) {
  try { localStorage.setItem(ATTESA + id, JSON.stringify({ ...attesa(id), ...patch })); } catch (e) {}
  clearTimeout(timer);
  timer = setTimeout(svuotaAttese, 1500);
}
/** Manda online tutto ciò che è in attesa. Se fallisce resta in attesa. */
export function svuotaAttese() {
  clearTimeout(timer);
  return fila = fila.then(async () => {
    if (!client) return;
    for (const id of chiaviAttesa()) {
      const testo = localStorage.getItem(ATTESA + id);
      try {
        await chiedi(client.from(LIBRI).update(JSON.parse(testo)).eq('id', id));
        if (localStorage.getItem(ATTESA + id) === testo) localStorage.removeItem(ATTESA + id);   // cambiato nel frattempo: resta
      } catch (e) { console.warn('[lettore] salvataggio in attesa', e); timer = setTimeout(svuotaAttese, 20000); return; }
    }
  });
}
addEventListener('online', svuotaAttese);
document.addEventListener('visibilitychange', () => { if (document.hidden) svuotaAttese(); });

/* ---------- citazioni ----------
   Stesse impronte di apps/citazioni/cloud.js (slugT, normQ, keyOf): se cambiano lì vanno cambiate anche qui. */
const slugT = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const normQ = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
export const troppoBreve = q => q.split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w)).length < 3;
/** Stessa frase: uguale; oppure, se abbastanza lunga da non essere un caso, contenuta nell'altra o con 40 caratteri di inizio o fine in comune. */
export function stessaFrase(a, b) {
  a = normQ(a); b = normQ(b);
  if (!a || !b) return false;
  if (a === b) return true;
  const min = Math.min(a.length, b.length);
  if (min < 20) return false;
  return a.includes(b) || b.includes(a) || (min >= 40 && [[a, b], [b, a]].some(([x, y]) => x.includes(y.slice(0, 40)) || x.includes(y.slice(-40))));
}
/** → { cit: id } aggiunta | { cit: null } c'era già */
export async function aggiungiCitazione(libro, ev) {
  const passo = 1000, tutte = [];
  for (;;) {
    const d = await chiedi(client.from(CITAZIONI).select('id,testo,origine').order('numero').range(tutte.length, tutte.length + passo - 1));
    tutte.push(...d);
    if (d.length < passo) break;
  }
  const c = tutte.filter(r => stessaFrase(r.testo, ev.testo));
  if (c.some(r => r.origine !== 'scartata')) return { cit: null };
  const riga = { titolo: libro.titolo, autore: libro.autore, testo: ev.testo, origine: 'epub', ordine: ev.ordine, evidenziata_il: ev.il };
  if (c.length) {   // era stata scartata: evidenziarla di nuovo la rimette in archivio
    await chiedi(client.from(CITAZIONI).update(riga).eq('id', c[0].id));
    return { cit: c[0].id };
  }
  const d = await chiedi(client.from(CITAZIONI).upsert({ user_id: utente, chiave: slugT(libro.titolo) + '|' + normQ(ev.testo), ...riga },
    { onConflict: 'user_id,chiave', ignoreDuplicates: true }).select('id'));
  return { cit: d.length ? d[0].id : null };
}
/** Evidenziazione tolta: via anche la citazione nata da lì, ma non se la carta è già stata creata. → true se tolta */
export async function togliCitazione(id) {
  return (await chiedi(client.from(CITAZIONI).delete().eq('id', id).eq('origine', 'epub').eq('creata', false).select('id'))).length > 0;
}
