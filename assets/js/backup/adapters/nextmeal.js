/**
 * nextmeal.js — adattatore del backup globale per NextMeal.
 *
 * Nel file «nextmeal/nextmeal.json» dello zip c'è lo STESSO formato del backup JSON di NextMeal
 * (app 'nextmeal', format 1): si può quindi usare anche con «Impostazioni → Backup → Ripristina» dell'app.
 * Il ripristino passa dalla funzione del database nm_restore(payload): un'unica operazione,
 * se si interrompe non cambia niente. Il peso corporeo non è incluso: si riscrive in Impostazioni.
 *
 * Non importa codice di NextMeal (solo le costanti di config.js). TABLES è lo specchio di quello in
 * apps/nextmeal/js/backup.js: se lì si aggiunge una tabella, va aggiunta anche qui.
 */
import { APP_VERSION, SCHEMA_VERSION } from '../../../../apps/nextmeal/js/config.js';
import { fetchAll, headCount, schemaVersion, stripUser, readJson, plural, dbError, describeError } from '../util.js';

const TABLES = {
  foods: 'nm_foods',
  templates: 'nm_templates',
  meals: 'nm_meals',
};
const SETTINGS_FIELDS = 'sex,birth_year,height_cm,activity,goal,weight_kg,freq,fruit';

const n = (data, k) => (Array.isArray(data[k]) ? data[k].length : 0);
const countsOf = data => ({ foods: n(data, 'foods'), templates: n(data, 'templates'), meals: n(data, 'meals') });
const summary = c => [plural(c.foods, 'cibo', 'cibi'), plural(c.templates, 'pasto tipo', 'pasti tipo'),
  plural(c.meals, 'pasto registrato', 'pasti registrati')].join(', ');

/** Legge e controlla il file «nextmeal/nextmeal.json» (stesse regole dell'app). */
async function readBackup(folder) {
  const obj = await readJson(folder, 'nextmeal.json');
  if (!obj || obj.app !== 'nextmeal' || !obj.data || typeof obj.data !== 'object') throw new Error('Il file di NextMeal nel backup non è valido.');
  if (obj.format !== 1) throw new Error('Il backup di NextMeal è di una versione più recente: aggiorna la pagina e riprova.');
  for (const k of Object.keys(TABLES)) {
    if (obj.data[k] != null && !Array.isArray(obj.data[k])) throw new Error('Il backup di NextMeal è rovinato (sezione «' + k + '»).');
  }
  obj.counts = countsOf(obj.data);
  return obj;
}

export default {
  id: 'nextmeal',
  title: 'NextMeal',
  kind: 'replace',
  weight: 1,
  restoreNote: 'Sostituisce catalogo, pasti tipo, pasti registrati, profilo e frequenze di NextMeal con quelli del backup (se si interrompe non cambia niente).',

  async check(ctx) {
    if (!ctx.client) return { ok: false, reason: 'Non sei collegato a Supabase.' };
    try {
      if ((await schemaVersion(ctx.client, 'nm_schema_version')) == null) {
        return { ok: false, reason: 'Database non ancora preparato (supabase/nextmeal.sql).' };
      }
      const [fo, te, me] = await Promise.all([
        headCount(ctx.client, 'nm_foods'), headCount(ctx.client, 'nm_templates'), headCount(ctx.client, 'nm_meals')]);
      return { ok: true, summary: summary({ foods: fo, templates: te, meals: me }) };
    } catch (e) { return { ok: false, reason: describeError(e) }; }
  },

  async export(ctx, folder, progress) {
    const keys = Object.keys(TABLES);
    const data = {};
    for (let i = 0; i < keys.length; i++) {
      ctx.check();
      progress(i / (keys.length + 1), 'NextMeal: lettura dei dati…');
      data[keys[i]] = stripUser(await fetchAll(ctx.client, TABLES[keys[i]]));
    }
    const { data: rows, error } = await ctx.client.from('nm_settings').select(SETTINGS_FIELDS).limit(1);
    if (error) throw dbError(error);
    data.settings = rows[0] || {};
    const counts = countsOf(data);
    folder.file('nextmeal.json', JSON.stringify({
      app: 'nextmeal', format: 1, created_at: new Date().toISOString(),
      app_version: APP_VERSION, schema_version: SCHEMA_VERSION, counts, data,
    }, null, 1));
    return { summary: summary(counts), counts };
  },

  async prepare(ctx, folder) {
    const b = await readBackup(folder);
    return { summary: summary(b.counts) };
  },

  async restore(ctx, folder, item, progress) {
    const backup = await readBackup(folder);
    ctx.check();
    progress(0.3, 'NextMeal: ripristino in corso…');
    const { error } = await ctx.client.rpc('nm_restore', { payload: backup.data });
    if (error) throw dbError(error);
    return 'Ripristinati ' + summary(backup.counts) + '.';
  },
};
