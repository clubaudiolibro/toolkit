/**
 * total-guitar.js — adattatore del backup globale per Total Guitar.
 *
 * Nel backup («total-guitar/total-guitar.json»): obiettivi, sottobiettivi, catalogo degli esercizi,
 * durate personalizzate delle tablature, sessioni ed esecuzioni. Le tablature e lo storico degli esercizi
 * interattivi sono già nei backup di TabShelf e Guitar Trainer.
 *
 * Il ripristino UNISCE: aggiunge le righe che mancano (stesso id = già presente, resta com'è).
 * Non cancella e non sovrascrive nulla. I collegamenti a tablature che non esistono più vengono tolti.
 *
 * Non importa codice di Total Guitar (solo le costanti di config.js).
 */
import { APP_VERSION, SCHEMA_VERSION, T } from '../../../../apps/total-guitar/js/config.js';
import { fetchAll, headCount, schemaVersion, stripUser, readJson, plural, dbError, describeError } from '../util.js';

/** Chiave nel file → [tabella, colonna chiave, colonna per l'ordinamento]. In ordine di dipendenza. */
const TABLES = {
  obiettivi: [T.obiettivi, 'id', 'created_at'],
  sottobiettivi: [T.sottobiettivi, 'id', 'created_at'],
  esercizi: [T.esercizi, 'id', 'created_at'],
  tab_impostazioni: [T.tabImpostazioni, 'document_id', 'document_id'],
  sessioni: [T.sessioni, 'id', 'created_at'],
  esecuzioni: [T.esecuzioni, 'id', 'creata_il'],
};

const n = (data, k) => (Array.isArray(data[k]) ? data[k].length : 0);
const countsOf = (data) => Object.fromEntries(Object.keys(TABLES).map((k) => [k, n(data, k)]));
const summary = (c) => [
  plural(c.obiettivi, 'obiettivo', 'obiettivi'),
  plural(c.sottobiettivi, 'sottobiettivo', 'sottobiettivi'),
  plural(c.esercizi, 'esercizio', 'esercizi'),
  plural(c.sessioni, 'sessione', 'sessioni'),
].join(', ');

async function readBackup(folder) {
  const obj = await readJson(folder, 'total-guitar.json');
  if (!obj || obj.app !== 'total-guitar' || !obj.data || typeof obj.data !== 'object') throw new Error('Il file di Total Guitar nel backup non è valido.');
  if (obj.format !== 1) throw new Error('Il backup di Total Guitar è di una versione più recente: aggiorna la pagina e riprova.');
  for (const k of Object.keys(TABLES)) {
    if (obj.data[k] != null && !Array.isArray(obj.data[k])) throw new Error('Il backup di Total Guitar è rovinato (sezione «' + k + '»).');
  }
  return obj;
}

/** Righe del backup che mancano nel database. */
async function plan(ctx, data) {
  const docs = new Set((await fetchAll(ctx.client, 'documents', 'id', 'id')).map((r) => r.id));
  const out = {};
  for (const [k, [table, key]] of Object.entries(TABLES)) {
    const have = new Set((await fetchAll(ctx.client, table, key, key)).map((r) => r[key]));
    let rows = (data[k] || []).filter((r) => r && r[key] && !have.has(r[key]));
    if (k === 'tab_impostazioni') rows = rows.filter((r) => docs.has(r.document_id));
    if (k === 'esecuzioni') rows = rows.map((r) => (r.document_id && !docs.has(r.document_id) ? { ...r, document_id: null } : r));
    out[k] = rows.map((r) => { const { user_id, ...rest } = r; return rest; });
  }
  return out;
}

export default {
  id: 'total-guitar',
  title: 'Total Guitar',
  kind: 'merge',
  weight: 1,
  restoreNote: 'Aggiunge obiettivi, esercizi e sessioni che mancano. Non cancella e non modifica nulla.',

  async check(ctx) {
    if (!ctx.client) return { ok: false, reason: 'Non sei collegato a Supabase.' };
    try {
      if ((await schemaVersion(ctx.client, 'totalguitar_schema_version')) == null) {
        return { ok: false, reason: 'Database non ancora preparato (supabase/total-guitar.sql).' };
      }
      const c = {};
      for (const [k, [table]] of Object.entries(TABLES)) c[k] = await headCount(ctx.client, table);
      return { ok: true, summary: summary(c) };
    } catch (e) { return { ok: false, reason: describeError(e) }; }
  },

  async export(ctx, folder, progress) {
    const data = {};
    const keys = Object.keys(TABLES);
    for (let i = 0; i < keys.length; i++) {
      const [table, , order] = TABLES[keys[i]];
      progress(i / keys.length, 'Total Guitar: ' + keys[i].replace('_', ' ') + '…');
      data[keys[i]] = stripUser(await fetchAll(ctx.client, table, '*', order));
      ctx.check();
    }
    const counts = countsOf(data);
    folder.file('total-guitar.json', JSON.stringify({
      app: 'total-guitar', format: 1, created_at: new Date().toISOString(),
      app_version: APP_VERSION, schema_version: SCHEMA_VERSION, counts, data,
    }, null, 1));
    return { summary: summary(counts), counts };
  },

  async prepare(ctx, folder) {
    const b = await readBackup(folder);
    const p = await plan(ctx, b.data);
    return { summary: 'Da aggiungere: ' + summary(countsOf(p)) };
  },

  async restore(ctx, folder, item, progress) {
    const b = await readBackup(folder);
    progress(0.05, 'Total Guitar: controllo i dati già presenti…');
    const p = await plan(ctx, b.data);
    const keys = Object.keys(TABLES);
    for (let i = 0; i < keys.length; i++) {
      const [table, key] = TABLES[keys[i]];
      const rows = p[keys[i]];
      for (let j = 0; j < rows.length; j += 200) {
        ctx.check();
        const onConflict = key === 'id' ? 'id' : 'user_id,document_id';
        const { error } = await ctx.client.from(table).upsert(rows.slice(j, j + 200), { onConflict, ignoreDuplicates: true });
        if (error) throw dbError(error);
      }
      progress(0.1 + 0.9 * ((i + 1) / keys.length), 'Total Guitar: ' + keys[i].replace('_', ' ') + '…');
    }
    return 'Aggiunti ' + summary(countsOf(p)) + '.';
  },
};
