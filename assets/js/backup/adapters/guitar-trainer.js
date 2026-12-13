/**
 * guitar-trainer.js — adattatore del backup globale per Guitar Trainer.
 *
 * Nel backup («guitar-trainer/guitar-trainer.json»): le sessioni degli esercizi (da cui si ricalcolano
 * record e storico) e lo stato (impostazioni, ultime impostazioni degli esercizi, livello delle flashcard).
 *
 * Il ripristino UNISCE, con le stesse regole della sincronizzazione dell'app:
 *  - sessioni: si aggiungono quelle mancanti (stesso id = già presente, resta com'è);
 *  - stato: una voce si aggiunge se manca, e sostituisce quella presente solo se nel backup è più recente.
 * Non cancella nulla.
 *
 * Non importa codice di Guitar Trainer (solo le costanti di config.js).
 */
import { APP_VERSION, SCHEMA_VERSION } from '../../../../apps/total-guitar/js/trainer/config.js';
import { fetchAll, headCount, schemaVersion, stripUser, readJson, plural, dbError, describeError } from '../util.js';

const SESSIONS = 'guitartrainer_sessioni';
const STATE = 'guitartrainer_stato';
const SESSION_COLS = ['id', 'esercizio', 'config', 'impostazioni', 'metriche', 'dettagli', 'creata_il'];
const STATE_COLS = ['chiave', 'dati', 'updated_at'];

const summary = c => plural(c.sessions, 'sessione', 'sessioni') + ', ' + plural(c.state, 'voce di stato', 'voci di stato');
const pick = (r, cols) => Object.fromEntries(cols.filter(k => r[k] !== undefined).map(k => [k, r[k]]));
const time = s => Date.parse(s || 0) || 0;

async function readBackup(folder) {
  const obj = await readJson(folder, 'guitar-trainer.json');
  if (!obj || obj.app !== 'guitar-trainer' || !obj.data || !Array.isArray(obj.data.sessions) || !Array.isArray(obj.data.state)) {
    throw new Error('Il file di Guitar Trainer nel backup non è valido.');
  }
  if (obj.format !== 1) throw new Error('Il backup di Guitar Trainer è di una versione più recente: aggiorna la pagina e riprova.');
  return obj;
}

/** Cosa manca o è più vecchio nel database rispetto al backup. */
async function plan(ctx, data) {
  const [ses, sta] = await Promise.all([
    fetchAll(ctx.client, SESSIONS, 'id', 'id'),
    fetchAll(ctx.client, STATE, 'chiave,updated_at', 'chiave'),
  ]);
  const haveS = new Set(ses.map(r => r.id));
  const haveT = new Map(sta.map(r => [r.chiave, r.updated_at]));
  const sessions = data.sessions.filter(r => r && r.id && r.esercizio && !haveS.has(r.id)).map(r => pick(r, SESSION_COLS));
  const state = data.state.filter(r => r && r.chiave && (!haveT.has(r.chiave) || time(r.updated_at) > time(haveT.get(r.chiave)))).map(r => pick(r, STATE_COLS));
  return { sessions, state };
}

export default {
  id: 'guitar-trainer',
  title: 'Guitar Trainer',
  kind: 'merge',
  weight: 1,
  restoreNote: 'Aggiunge le sessioni che mancano; impostazioni e flashcard cambiano solo se nel backup sono più recenti. Non cancella nulla.',

  async check(ctx) {
    if (!ctx.client) return { ok: false, reason: 'Non sei collegato a Supabase.' };
    try {
      if ((await schemaVersion(ctx.client, 'guitartrainer_schema_version')) == null) {
        return { ok: false, reason: 'Database non ancora preparato (supabase/guitar-trainer.sql).' };
      }
      const [s, t] = await Promise.all([headCount(ctx.client, SESSIONS), headCount(ctx.client, STATE)]);
      return { ok: true, summary: summary({ sessions: s, state: t }) };
    } catch (e) { return { ok: false, reason: describeError(e) }; }
  },

  async export(ctx, folder, progress) {
    progress(0.1, 'Guitar Trainer: lettura delle sessioni…');
    const sessions = stripUser(await fetchAll(ctx.client, SESSIONS, '*', 'id'));
    ctx.check();
    const state = stripUser(await fetchAll(ctx.client, STATE, '*', 'chiave'));
    ctx.check();
    const counts = { sessions: sessions.length, state: state.length };
    folder.file('guitar-trainer.json', JSON.stringify({
      app: 'guitar-trainer', format: 1, created_at: new Date().toISOString(),
      app_version: APP_VERSION, schema_version: SCHEMA_VERSION, counts,
      data: { sessions, state },
    }, null, 1));
    return { summary: summary(counts), counts };
  },

  async prepare(ctx, folder) {
    const b = await readBackup(folder);
    const p = await plan(ctx, b.data);
    return { summary: 'Da aggiungere o aggiornare: ' + summary({ sessions: p.sessions.length, state: p.state.length }) };
  },

  async restore(ctx, folder, item, progress) {
    const b = await readBackup(folder);
    progress(0.05, 'Guitar Trainer: controllo i dati già presenti…');
    const p = await plan(ctx, b.data);
    ctx.check();
    // user_id non c'è: lo mette il database (utente collegato), e le regole RLS valgono comunque
    for (let i = 0; i < p.sessions.length; i += 200) {
      ctx.check();
      const { error } = await ctx.client.from(SESSIONS).upsert(p.sessions.slice(i, i + 200), { onConflict: 'user_id,id', ignoreDuplicates: true });
      if (error) throw dbError(error);
      progress(0.05 + 0.6 * Math.min(1, (i + 200) / p.sessions.length), 'Guitar Trainer: sessioni…');
    }
    for (let i = 0; i < p.state.length; i += 200) {
      ctx.check();
      const { error } = await ctx.client.from(STATE).upsert(p.state.slice(i, i + 200), { onConflict: 'user_id,chiave' });
      if (error) throw dbError(error);
    }
    return 'Aggiunte ' + plural(p.sessions.length, 'sessione', 'sessioni') + '; ' + plural(p.state.length, 'voce di stato aggiornata', 'voci di stato aggiornate') + '.';
  },
};
