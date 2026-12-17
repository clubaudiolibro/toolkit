/**
 * citazioni.js — adattatore del backup globale per Citazioni in Immagine.
 *
 * Due parti, nella stessa cartella dello zip:
 *   citazioni/citazioni.json      l'archivio online: testi, stato «creata» e numero nel nome dei file (num_file)
 *   citazioni/impostazioni.json   impostazioni, template e copertine di questo browser (vedi local-apps.js)
 *
 * Ripristino:
 *   - archivio online: UNISCE. Aggiunge le citazioni che mancano (stesso id o stessa chiave = già presente,
 *     resta com'è); non cancella e non modifica nulla;
 *   - parte del browser: sostituisce, come per gli altri strumenti che salvano nel browser.
 * I backup fatti prima di questo adattatore hanno solo la seconda parte e restano validi.
 *
 * `numero` è assegnato dal database e non si può scrivere: nel file c'è solo come riferimento. Le righe si
 * inseriscono nell'ordine di `numero`, così l'ordine resta lo stesso anche in un database nuovo.
 */
import { citazioniBrowser } from './local-apps.js';
import { fetchAll, tableMissing, stripUser, readJson, plural, dbError, describeError } from '../util.js';

const TABLE = 'citazioni';
const FILE = 'citazioni.json';
const quotes = n => plural(n, 'citazione', 'citazioni');
const join = (...parts) => parts.filter(Boolean).join(' · ');

/** Quante citazioni. Non si usa headCount: con una richiesta HEAD il codice «tabella mancante» non arriva. */
const countRows = async client => (await fetchAll(client, TABLE, 'id', 'numero')).length;

/** Esegue fn; se la tabella non è ancora stata creata restituisce null. */
async function ifTable(fn) {
  try { return await fn(); } catch (e) { if (tableMissing(e)) return null; throw e; }
}

/** Citazioni nel backup; null se è un backup vecchio, senza archivio. */
async function readBackup(folder) {
  if (!folder.file(FILE)) return null;
  const obj = await readJson(folder, FILE);
  if (!obj || obj.app !== 'citazioni' || !Array.isArray(obj.data)) throw new Error('L’archivio delle citazioni nel backup non è valido.');
  if (obj.format !== 1) throw new Error('Il backup delle Citazioni è di una versione più recente: aggiorna la pagina e riprova.');
  return obj.data;
}

/** Righe del backup che mancano nel database, pronte da inserire. */
async function plan(ctx, data) {
  const cur = await fetchAll(ctx.client, TABLE, 'id,chiave', 'numero');
  const ids = new Set(cur.map(r => r.id));
  const keys = new Set(cur.map(r => r.chiave));
  return data
    .filter(r => r && r.id && r.chiave && !ids.has(r.id) && !keys.has(r.chiave))
    .sort((a, b) => (a.numero || 0) - (b.numero || 0))
    .map(r => { const { numero, user_id, ...rest } = r; return rest; });
}

export default {
  id: 'citazioni',
  title: citazioniBrowser.title,
  kind: 'overwrite',
  weight: 1,
  restoreNote: 'Aggiunge all’archivio le citazioni che mancano, senza cancellare né modificare le altre. ' + citazioniBrowser.restoreNote,

  async check(ctx) {
    const local = await citazioniBrowser.check(ctx);
    if (!ctx.client) {
      return local.ok ? { ok: true, summary: 'Solo ' + local.summary.toLowerCase() + ': per le citazioni serve il collegamento a Supabase' } : local;
    }
    try {
      const n = await ifTable(() => countRows(ctx.client));
      if (!n && !local.ok) return { ok: false, reason: n == null ? 'Archivio non ancora preparato (supabase/citazioni.sql).' : 'Nessuna citazione e nessuna impostazione salvata.' };
      return { ok: true, summary: join(quotes(n || 0), local.ok && local.summary) };
    } catch (e) { return { ok: false, reason: describeError(e) }; }
  },

  async export(ctx, folder, progress) {
    let rows = null;
    if (ctx.client) {
      progress(0.1, 'Citazioni: lettura dell’archivio…');
      rows = await ifTable(() => fetchAll(ctx.client, TABLE, '*', 'numero'));
      ctx.check();
    }
    if (rows) {
      folder.file(FILE, JSON.stringify({
        app: 'citazioni', format: 1, created_at: new Date().toISOString(), counts: { quotes: rows.length }, data: stripUser(rows),
      }, null, 1));
    }
    const local = await citazioniBrowser.export(ctx, folder, f => progress(0.5 + f / 2, 'Citazioni: impostazioni e copertine…'));
    return {
      summary: join(rows && quotes(rows.length), local.summary),
      counts: { quotes: rows ? rows.length : 0, ...local.counts },
      warning: rows ? null : 'L’archivio delle citazioni non è incluso: ' + (ctx.client ? 'non è ancora stato preparato.' : 'non sei collegato a Supabase.'),
    };
  },

  async prepare(ctx, folder) {
    const data = await readBackup(folder);
    const local = await citazioniBrowser.prepare(ctx, folder);
    if (!data) return { summary: local.summary, warning: 'Backup creato prima dell’inclusione dell’archivio: i testi delle citazioni non ci sono.' };
    if (!ctx.client) return { summary: local.summary, blocked: true, reason: 'Non sei collegato a Supabase: serve per ripristinare le citazioni.' };
    const todo = await ifTable(() => plan(ctx, data));
    if (!todo) return { summary: local.summary, blocked: true, reason: 'Archivio non ancora preparato: esegui prima supabase/citazioni.sql.' };
    return { summary: join('Da aggiungere: ' + quotes(todo.length) + ' su ' + data.length, local.summary) };
  },

  async restore(ctx, folder, item, progress) {
    const data = await readBackup(folder);
    let text = '';
    if (data) {
      progress(0.05, 'Citazioni: controllo l’archivio…');
      const todo = await plan(ctx, data);
      for (let i = 0; i < todo.length; i += 200) {
        ctx.check();
        const { error } = await ctx.client.from(TABLE).insert(todo.slice(i, i + 200));
        if (error) throw dbError(error);
        progress(0.1 + 0.5 * Math.min(1, (i + 200) / todo.length), 'Citazioni: archivio…');
      }
      text = (todo.length === 1 ? 'Aggiunta ' : 'Aggiunte ') + quotes(todo.length) + '. ';
    }
    return text + await citazioniBrowser.restore(ctx, folder, item, f => progress(0.6 + 0.4 * f, 'Citazioni: impostazioni e copertine…'));
  },
};
