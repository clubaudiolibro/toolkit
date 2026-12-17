/**
 * libreria.js — adattatore del backup globale per Libreria.
 *
 * Nel backup («libreria/libreria.json») ci sono solo i preferiti (filtri e ordine salvati con un nome).
 * Libri e copertine non servono: si ricreano da Notion.
 *
 * I preferiti stanno nella tabella `libreria_preferiti` e, in copia, nel browser (`libreria.preferiti`): vedi
 * apps/libreria/dati.js. Ogni voce è { id, nome, filtri, ordine, m }, con m = ora dell'ultima modifica;
 * { id, m, via: true } = eliminata. Nel backup le eliminate non ci sono.
 *
 * Il ripristino UNISCE: rimette i preferiti che mancano (anche quelli eliminati dopo il backup), gli altri restano come sono.
 */
import { tableMissing, readJson, plural, dbError, describeError } from '../util.js';

const TABLE = 'libreria_preferiti';
const LS_KEY = 'libreria.preferiti';
const summary = n => plural(n, 'preferito', 'preferiti');

const valid = a => (Array.isArray(a) ? a : []).filter(p => p && p.id && p.m && (p.via || (p.nome && p.filtri && typeof p.filtri === 'object')));
const live = a => a.filter(p => !p.via);

/** Stessa regola dell'app: voce per voce vince la modifica più recente. */
function merge(a, b) {
  const m = new Map();
  [...a, ...b].forEach(p => { const x = m.get(p.id); if (!x || p.m > x.m) m.set(p.id, p); });
  return [...m.values()].sort((x, y) => (x.id < y.id ? -1 : 1));
}

const readLocal = () => { try { return valid(JSON.parse(localStorage.getItem(LS_KEY))); } catch (e) { return []; } };

/** Preferiti attuali, browser + database. table = false se la tabella non è stata creata. */
async function current(ctx) {
  const { data, error } = await ctx.client.from(TABLE).select('elenco').maybeSingle();
  if (error) {
    if (tableMissing(error)) return { list: readLocal(), table: false };
    throw dbError(error);
  }
  return { list: merge(readLocal(), valid(data && data.elenco)), table: true };
}

async function readBackup(folder) {
  const obj = await readJson(folder, 'libreria.json');
  if (!obj || obj.app !== 'libreria' || !Array.isArray(obj.data)) throw new Error('Il file della Libreria nel backup non è valido.');
  if (obj.format !== 1) throw new Error('Il backup della Libreria è di una versione più recente: aggiorna la pagina e riprova.');
  return live(valid(obj.data));
}

const missing = (data, list) => { const have = new Set(live(list).map(p => p.id)); return data.filter(p => !have.has(p.id)); };

export default {
  id: 'libreria',
  title: 'Libreria',
  kind: 'merge',
  weight: 1,
  restoreNote: 'Aggiunge i preferiti che mancano. Non cancella e non modifica nulla.',

  async check(ctx) {
    if (!ctx.client) return { ok: false, reason: 'Non sei collegato a Supabase.' };
    try {
      const n = live((await current(ctx)).list).length;
      return n ? { ok: true, summary: summary(n) } : { ok: false, reason: 'Nessun preferito salvato.' };
    } catch (e) { return { ok: false, reason: describeError(e) }; }
  },

  async export(ctx, folder, progress) {
    progress(0.1, 'Libreria: preferiti…');
    const data = live((await current(ctx)).list);
    const counts = { favorites: data.length };
    folder.file('libreria.json', JSON.stringify({ app: 'libreria', format: 1, created_at: new Date().toISOString(), counts, data }, null, 1));
    return { summary: summary(data.length), counts };
  },

  async prepare(ctx, folder) {
    const data = await readBackup(folder);
    return { summary: 'Da aggiungere: ' + summary(missing(data, (await current(ctx)).list).length) + ' su ' + data.length };
  },

  async restore(ctx, folder, item, progress) {
    const data = await readBackup(folder);
    progress(0.2, 'Libreria: preferiti…');
    const { list, table } = await current(ctx);
    const now = Date.now();
    // l'ora nuova fa vincere la voce rimessa anche su un'eliminazione registrata su un altro dispositivo
    const add = missing(data, list).map(p => ({ ...p, m: Math.max(now, (list.find(x => x.id === p.id) || { m: 0 }).m + 1) }));
    if (add.length) {
      const elenco = merge(list, add);
      if (table) {
        const { error } = await ctx.client.from(TABLE).upsert({ user_id: ctx.userId, elenco, aggiornato_il: new Date().toISOString() });
        if (error) throw dbError(error);
      }
      try { localStorage.setItem(LS_KEY, JSON.stringify(elenco)); }
      catch (e) { if (!table) throw new Error('Memoria del browser piena: impossibile salvare i preferiti.'); }
    }
    return (add.length === 1 ? 'Aggiunto ' : 'Aggiunti ') + summary(add.length) + '.';
  },
};
