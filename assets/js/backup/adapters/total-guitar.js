/**
 * total-guitar.js — adattatore del backup globale per Total Guitar.
 *
 * Nel backup («total-guitar/total-guitar.json», formato 2): Path, esercizi, legami Path–esercizio, task,
 * sessioni ed esecuzioni. Le tablature e lo storico degli esercizi del tool sono già nei backup di TabShelf
 * e Guitar Trainer.
 *
 * Il ripristino UNISCE: aggiunge le righe che mancano (stessa chiave = già presente, resta com'è).
 * Non cancella e non sovrascrive nulla.
 *
 * Non importa codice di Total Guitar (solo le costanti di config.js).
 */
import { APP_VERSION, SCHEMA_VERSION, T } from '../../../../apps/total-guitar/js/config.js';
import { fetchAll, headCount, schemaVersion, stripUser, readJson, plural, dbError, describeError } from '../util.js';

/** Chiave nel file → [tabella, colonne chiave, colonna per l'ordinamento]. In ordine di dipendenza. */
const TABLES = {
  path: [T.path, ['id'], 'created_at'],
  esercizi: [T.esercizi, ['id'], 'created_at'],
  path_esercizi: [T.pathEsercizi, ['path_id', 'esercizio_id'], 'ordine'],
  task: [T.task, ['id'], 'created_at'],
  sessioni: [T.sessioni, ['id'], 'created_at'],
  esecuzioni: [T.esecuzioni, ['id'], 'creata_il'],
};
const keyOf = (r, cols) => cols.map((c) => r[c]).join('|');

const n = (data, k) => (Array.isArray(data[k]) ? data[k].length : 0);
const countsOf = (data) => Object.fromEntries(Object.keys(TABLES).map((k) => [k, n(data, k)]));
const summary = (c) => [
  plural(c.path, 'Path', 'Path'),
  plural(c.esercizi, 'esercizio', 'esercizi'),
  plural(c.task, 'task', 'task'),
  plural(c.sessioni, 'sessione', 'sessioni'),
].join(', ');

async function readBackup(folder) {
  const obj = await readJson(folder, 'total-guitar.json');
  if (!obj || obj.app !== 'total-guitar' || !obj.data || typeof obj.data !== 'object') throw new Error('Il file di Total Guitar nel backup non è valido.');
  if (obj.format === 1) throw new Error('Questo backup di Total Guitar è della versione precedente (obiettivi e catalogo), che non esiste più: non si può ripristinare.');
  if (obj.format !== 2) throw new Error('Il backup di Total Guitar è di una versione più recente: aggiorna la pagina e riprova.');
  for (const k of Object.keys(TABLES)) {
    if (obj.data[k] != null && !Array.isArray(obj.data[k])) throw new Error('Il backup di Total Guitar è rovinato (sezione «' + k + '»).');
  }
  return obj;
}

/** Righe del backup che mancano nel database. */
async function plan(ctx, data) {
  const out = {};
  const ids = {};
  for (const [k, [table, cols]] of Object.entries(TABLES)) {
    const have = new Set((await fetchAll(ctx.client, table, cols.join(','), cols[0])).map((r) => keyOf(r, cols)));
    ids[k] = new Set([...have, ...(data[k] || []).map((r) => keyOf(r, cols))]);
    let rows = (data[k] || []).filter((r) => r && cols.every((c) => r[c]) && !have.has(keyOf(r, cols)));
    if (k === 'path_esercizi') rows = rows.filter((r) => ids.path.has(r.path_id) && ids.esercizi.has(r.esercizio_id));
    if (k === 'task') rows = rows.filter((r) => ids.esercizi.has(r.esercizio_id));
    if (k === 'esecuzioni') rows = rows.map((r) => (r.esercizio_id && !ids.esercizi.has(r.esercizio_id) ? { ...r, esercizio_id: null } : r))
      .filter((r) => !r.sessione_id || ids.sessioni.has(r.sessione_id));
    out[k] = rows.map((r) => { const { user_id, ...rest } = r; return rest; });
  }
  return out;
}

export default {
  id: 'total-guitar',
  title: 'Total Guitar',
  kind: 'merge',
  weight: 1,
  restoreNote: 'Aggiunge Path, esercizi, task e sessioni che mancano. Non cancella e non modifica nulla.',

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
      app: 'total-guitar', format: 2, created_at: new Date().toISOString(),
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
        const onConflict = key.join(',');
        const { error } = await ctx.client.from(table).upsert(rows.slice(j, j + 200), { onConflict, ignoreDuplicates: true });
        if (error) throw dbError(error);
      }
      progress(0.1 + 0.9 * ((i + 1) / keys.length), 'Total Guitar: ' + keys[i].replace('_', ' ') + '…');
    }
    return 'Aggiunti ' + summary(countsOf(p)) + '.';
  },
};
