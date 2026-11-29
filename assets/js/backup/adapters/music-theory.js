/**
 * music-theory.js — adattatore del backup globale per Music Theory.
 *
 * Nel backup («music-theory/music-theory.json»): lezioni completate, schede di ripasso e impostazioni
 * (notazione, percorsi sbloccati). Le lezioni stesse non ci sono: sono file nella repo.
 *
 * Il ripristino UNISCE, con le stesse regole della sincronizzazione dell'app:
 *  - lezioni: si aggiungono quelle mancanti; quelle già completate restano come sono;
 *  - schede di ripasso: si aggiungono quelle mancanti; una scheda già presente viene sostituita
 *    solo se nel backup è più recente (un backup vecchio non fa mai tornare indietro i ripassi);
 *  - impostazioni: se non ci sono si riprendono dal backup, altrimenti si aggiungono solo i percorsi sbloccati.
 * Non cancella nulla.
 *
 * Non importa codice di Music Theory (solo le costanti di config.js).
 */
import { APP_VERSION, SCHEMA_VERSION } from '../../../../apps/music-theory/js/config.js';
import { fetchAll, headCount, schemaVersion, stripUser, readJson, plural, dbError, describeError } from '../util.js';

const LESSONS = 'musictheory_lezioni';
const CARDS = 'musictheory_schede';
const SETTINGS = 'musictheory_impostazioni';
const LESSON_COLS = ['lesson_id', 'completed_at', 'updated_at'];
const CARD_COLS = ['card_id', 'lesson_id', 'box', 'due', 'reviews', 'lapses', 'last_review', 'updated_at'];

const summary = c => plural(c.lessons, 'lezione completata', 'lezioni completate') + ', ' + plural(c.cards, 'scheda di ripasso', 'schede di ripasso');
const pick = (r, cols) => Object.fromEntries(cols.filter(k => r[k] !== undefined).map(k => [k, r[k]]));
const time = s => Date.parse(s || 0) || 0;

async function readBackup(folder) {
  const obj = await readJson(folder, 'music-theory.json');
  if (!obj || obj.app !== 'music-theory' || !obj.data || !Array.isArray(obj.data.lessons) || !Array.isArray(obj.data.cards)) {
    throw new Error('Il file di Music Theory nel backup non è valido.');
  }
  if (obj.format !== 1) throw new Error('Il backup di Music Theory è di una versione più recente: aggiorna la pagina e riprova.');
  return obj;
}

/** Cosa manca o è più vecchio nel database rispetto al backup. */
async function plan(ctx, data) {
  const [lez, sch] = await Promise.all([
    fetchAll(ctx.client, LESSONS, 'lesson_id', 'lesson_id'),
    fetchAll(ctx.client, CARDS, 'card_id,updated_at', 'card_id'),
  ]);
  const haveL = new Set(lez.map(r => r.lesson_id));
  const haveC = new Map(sch.map(r => [r.card_id, r.updated_at]));
  const lessons = data.lessons.filter(r => r && r.lesson_id && !haveL.has(r.lesson_id)).map(r => pick(r, LESSON_COLS));
  const cards = data.cards.filter(r => r && r.card_id && r.due && (!haveC.has(r.card_id) || time(r.updated_at) > time(haveC.get(r.card_id))))
    .map(r => pick(r, CARD_COLS));
  return { lessons, cards, newCards: cards.filter(r => !haveC.has(r.card_id)).length };
}

export default {
  id: 'music-theory',
  title: 'Music Theory',
  kind: 'merge',
  weight: 1,
  restoreNote: 'Aggiunge le lezioni completate e le schede di ripasso che mancano; una scheda già presente cambia solo se nel backup è più recente. Non cancella nulla.',

  async check(ctx) {
    if (!ctx.client) return { ok: false, reason: 'Non sei collegato a Supabase.' };
    try {
      if ((await schemaVersion(ctx.client, 'musictheory_schema_version')) == null) {
        return { ok: false, reason: 'Database non ancora preparato (supabase/music-theory.sql).' };
      }
      const [l, c] = await Promise.all([headCount(ctx.client, LESSONS), headCount(ctx.client, CARDS)]);
      return { ok: true, summary: summary({ lessons: l, cards: c }) };
    } catch (e) { return { ok: false, reason: describeError(e) }; }
  },

  async export(ctx, folder, progress) {
    progress(0.1, 'Music Theory: lettura dei progressi…');
    const lessons = stripUser(await fetchAll(ctx.client, LESSONS, '*', 'lesson_id'));
    ctx.check();
    const cards = stripUser(await fetchAll(ctx.client, CARDS, '*', 'card_id'));
    ctx.check();
    const { data: rows, error } = await ctx.client.from(SETTINGS).select('dati,updated_at').limit(1);
    if (error) throw dbError(error);
    const counts = { lessons: lessons.length, cards: cards.length };
    folder.file('music-theory.json', JSON.stringify({
      app: 'music-theory', format: 1, created_at: new Date().toISOString(),
      app_version: APP_VERSION, schema_version: SCHEMA_VERSION, counts,
      data: { lessons, cards, settings: rows[0] || null },
    }, null, 1));
    return { summary: summary(counts), counts };
  },

  async prepare(ctx, folder) {
    const b = await readBackup(folder);
    const p = await plan(ctx, b.data);
    const updated = p.cards.length - p.newCards;
    return {
      summary: 'Da aggiungere: ' + plural(p.lessons.length, 'lezione', 'lezioni') + ' e ' + plural(p.newCards, 'scheda', 'schede')
        + (updated ? '; ' + plural(updated, 'scheda da aggiornare', 'schede da aggiornare') : ''),
    };
  },

  async restore(ctx, folder, item, progress) {
    const b = await readBackup(folder);
    progress(0.05, 'Music Theory: controllo i progressi già presenti…');
    const p = await plan(ctx, b.data);
    ctx.check();
    // user_id non c'è: lo mette il database (utente collegato), e le regole RLS valgono comunque
    for (let i = 0; i < p.lessons.length; i += 200) {
      ctx.check();
      const { error } = await ctx.client.from(LESSONS).upsert(p.lessons.slice(i, i + 200), { onConflict: 'user_id,lesson_id', ignoreDuplicates: true });
      if (error) throw dbError(error);
    }
    progress(0.4, 'Music Theory: schede di ripasso…');
    for (let i = 0; i < p.cards.length; i += 200) {
      ctx.check();
      const { error } = await ctx.client.from(CARDS).upsert(p.cards.slice(i, i + 200), { onConflict: 'user_id,card_id' });
      if (error) throw dbError(error);
      progress(0.4 + 0.5 * Math.min(1, (i + 200) / p.cards.length), 'Music Theory: schede di ripasso…');
    }
    // impostazioni
    let note = '';
    const saved = b.data.settings;
    if (saved && saved.dati) {
      const { data: rows, error } = await ctx.client.from(SETTINGS).select('dati').limit(1);
      if (error) throw dbError(error);
      const current = rows[0] ? rows[0].dati || {} : null;
      let dati = null;
      if (!current) dati = saved.dati;
      else {
        const unlocked = [...new Set([...(current.unlocked || []), ...(saved.dati.unlocked || [])])];
        if (unlocked.length !== (current.unlocked || []).length) dati = { ...current, unlocked };
      }
      if (dati) {
        const { error: e2 } = await ctx.client.from(SETTINGS).upsert({ dati, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
        if (e2) throw dbError(e2);
        note = ' Impostazioni aggiornate.';
      }
    }
    const updated = p.cards.length - p.newCards;
    return 'Aggiunte ' + plural(p.lessons.length, 'lezione completata', 'lezioni completate') + ' e ' + plural(p.newCards, 'scheda di ripasso', 'schede di ripasso')
      + (updated ? ', ' + plural(updated, 'scheda aggiornata', 'schede aggiornate') : '') + '.' + note;
  },
};
