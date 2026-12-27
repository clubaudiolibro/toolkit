/* GuitarSlice — UNICO punto di accesso ai dati.
   Il resto dell'app non sa che dietro c'è Supabase: per cambiare archivio si riscrive solo questo file,
   mantenendo le stesse funzioni (tabelle e spazio file: vedi ../supabase.sql). */

const BUCKET = 'guitarslice';
const T = {
  cartelle: 'guitarslice_cartelle',
  tablature: 'guitarslice_tablature',
  impostazioni: 'guitarslice_impostazioni',
  parti: 'guitarslice_parti',
  sync: 'guitarslice_sync',
};

async function client() {
  const c = await window.Toolbox.getClient();
  if (!c) throw new ErroreDati('config', 'Collegamento non configurato: torna alla Toolbox e accedi.');
  return c;
}

export class ErroreDati extends Error {
  constructor(codice, messaggio) { super(messaggio); this.codice = codice; }
}

/* Errori di Supabase → frasi comprensibili */
function traduci(e) {
  if (e instanceof ErroreDati) return e;
  const m = String((e && e.message) || e || '');
  if (e && (e.code === '42P01' || e.code === 'PGRST205' || /bucket not found/i.test(m)))
    return new ErroreDati('schema', 'Il database non è ancora pronto: esegui lo script di GuitarSlice su Supabase.');
  if (/una cartella non può stare dentro se stessa/.test(m))
    return new ErroreDati('ciclo', 'Una cartella non può stare dentro se stessa.');
  if (!navigator.onLine || /failed to fetch|networkerror|load failed/i.test(m))
    return new ErroreDati('rete', 'Nessuna connessione: riprova tra poco.');
  if (e && (e.code === 'PGRST301' || /jwt/i.test(m)))
    return new ErroreDati('sessione', 'Sessione scaduta: torna alla Toolbox e accedi di nuovo.');
  return new ErroreDati('altro', 'Operazione non riuscita: ' + m);
}
async function esito(promessa) {
  let r;
  try { r = await promessa; } catch (e) { throw traduci(e); }
  if (r.error) throw traduci(r.error);
  return r.data;
}

async function utente() {
  const u = await window.Toolbox.getUser();
  if (!u) throw new ErroreDati('sessione', 'Sessione scaduta: torna alla Toolbox e accedi di nuovo.');
  return u;
}

/* ---------- lettura ---------- */
async function tutte(tabella, colonne = '*', ordine = 'id') {
  const c = await client(), righe = [], passo = 1000;
  for (let da = 0; ; da += passo) {
    const d = await esito(c.from(tabella).select(colonne).order(ordine).range(da, da + passo - 1));
    righe.push(...d);
    if (d.length < passo) return righe;
  }
}

/** Tutta la libreria: cartelle, tablature e parti (sono poche righe: si ordina e filtra in pagina). */
export async function leggiLibreria() {
  await utente();
  const [cartelle, tablature, parti, imp] = await Promise.all([tutte(T.cartelle), tutte(T.tablature), tutte(T.parti),
    tutte(T.impostazioni, 'tablatura_id, dati', 'tablatura_id')]);
  return { cartelle, tablature, parti, daControllare: new Set(imp.flatMap(r => r.dati?.daControllare || [])) };
}

export async function leggiTablatura(id) {
  await utente();
  const c = await client();
  const d = await esito(c.from(T.tablature).select('*').eq('id', id).maybeSingle());
  if (!d) throw new ErroreDati('assente', 'Questo brano non esiste più.');
  return d;
}

export async function scaricaFile(tablatura) {
  const c = await client();
  const blob = await esito(c.storage.from(BUCKET).download(tablatura.file_path));
  return new Uint8Array(await blob.arrayBuffer());
}

/* ---------- cartelle ---------- */
export async function creaCartella(nome, padreId, ordine = 0) {
  const c = await client();
  return esito(c.from(T.cartelle).insert({ nome, padre_id: padreId || null, ordine }).select().single());
}
export async function modificaCartella(id, campi) {
  const c = await client();
  return esito(c.from(T.cartelle).update(campi).eq('id', id).select().single());
}
export async function eliminaCartellaVuota(id) {
  const c = await client();
  await esito(c.from(T.cartelle).delete().eq('id', id));
}

/* ---------- tablature ---------- */
/** Carica il file e crea la riga; se la riga non si crea, il file viene tolto. */
export async function creaTablatura({ bytes, estensione, titolo, artista, cartellaId, battute }) {
  const u = await utente(), c = await client();
  const percorso = `${u.id}/${crypto.randomUUID()}.${estensione}`;
  await esito(c.storage.from(BUCKET).upload(percorso, new Blob([bytes], { type: 'application/octet-stream' }),
    { contentType: 'application/octet-stream', upsert: false }));
  try {
    return await esito(c.from(T.tablature).insert({
      titolo, artista, cartella_id: cartellaId || null, file_path: percorso, peso: bytes.length, battute,
    }).select().single());
  } catch (e) {
    await c.storage.from(BUCKET).remove([percorso]).catch(() => {});
    throw e;
  }
}
export async function modificaTablatura(id, campi) {
  const c = await client();
  return esito(c.from(T.tablature).update(campi).eq('id', id).select().single());
}
/** Prima la riga (parti, sync e impostazioni se ne vanno con lei), poi il file. */
export async function eliminaTablatura(tablatura) {
  const c = await client();
  await esito(c.from(T.tablature).delete().eq('id', tablatura.id));
  await c.storage.from(BUCKET).remove([tablatura.file_path]).catch(() => {});
}
export async function segnaAperta(id) {
  const c = await client();
  await esito(c.from(T.tablature).update({ aperta_il: new Date().toISOString() }).eq('id', id));
}

/* ---------- memoria del brano ---------- */
export async function leggiImpostazioni(tablaturaId) {
  const c = await client();
  const d = await esito(c.from(T.impostazioni).select('dati, note').eq('tablatura_id', tablaturaId).maybeSingle());
  return d || { dati: {}, note: '' };
}
export async function salvaImpostazioni(tablaturaId, dati, note) {
  const c = await client();
  await esito(c.from(T.impostazioni).upsert(
    { tablatura_id: tablaturaId, dati, note, aggiornato_il: new Date().toISOString() }, { onConflict: 'tablatura_id' }));
}

/* ---------- parti ---------- */
export async function leggiParti(tablaturaId) {
  const c = await client();
  return esito(c.from(T.parti).select('*').eq('tablatura_id', tablaturaId).order('battuta_inizio').order('creata_il'));
}
export async function creaParte(campi) {
  const c = await client();
  return esito(c.from(T.parti).insert(campi).select().single());
}
export async function modificaParte(id, campi) {
  const c = await client();
  return esito(c.from(T.parti).update(campi).eq('id', id).select().single());
}
export async function eliminaParte(id) {
  const c = await client();
  await esito(c.from(T.parti).delete().eq('id', id));
}
/** Ciò che va ricontrollato dopo un file sostituito (parti, sincronizzazione) sta fra le impostazioni del brano. */
export async function segnaDaControllare(tablaturaId, ids, sync) {
  const { dati, note } = await leggiImpostazioni(tablaturaId);
  await salvaImpostazioni(tablaturaId, { ...dati, daControllare: ids, ...(sync === undefined ? {} : { syncDaControllare: sync }) }, note);
}

/* ---------- sincronizzazione con il video ---------- */
/** → { video_id, punti } oppure null */
export async function leggiSync(tablaturaId) {
  const c = await client();
  return esito(c.from(T.sync).select('video_id, punti').eq('tablatura_id', tablaturaId).maybeSingle());
}
export async function salvaSync(tablaturaId, videoId, punti) {
  const c = await client();
  await esito(c.from(T.sync).upsert(
    { tablatura_id: tablaturaId, video_id: videoId, punti, aggiornato_il: new Date().toISOString() }, { onConflict: 'tablatura_id' }));
}
export async function eliminaSync(tablaturaId) {
  const c = await client();
  await esito(c.from(T.sync).delete().eq('tablatura_id', tablaturaId));
}

/** Il file vecchio si toglie solo quando il nuovo è caricato e la riga aggiornata. */
export async function sostituisciFile(tablatura, { bytes, estensione, battute }) {
  const u = await utente(), c = await client();
  const percorso = `${u.id}/${crypto.randomUUID()}.${estensione}`;
  await esito(c.storage.from(BUCKET).upload(percorso, new Blob([bytes], { type: 'application/octet-stream' }),
    { contentType: 'application/octet-stream', upsert: false }));
  let nuova;
  try {
    nuova = await modificaTablatura(tablatura.id, { file_path: percorso, peso: bytes.length, battute });
  } catch (e) {
    await c.storage.from(BUCKET).remove([percorso]).catch(() => {});
    throw e;
  }
  await c.storage.from(BUCKET).remove([tablatura.file_path]).catch(() => {});
  return nuova;
}
