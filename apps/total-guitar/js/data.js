/**
 * data.js — dati propri di Total Guitar (obiettivi, sottobiettivi, esercizi) su Supabase,
 * più l'accesso in sola lettura a tag e tablature della Libreria (dati di TabShelf).
 *
 * Le tabelle sono in supabase/total-guitar.sql. Ogni modifica va subito su Supabase (l'app è pensata
 * per essere online); se il database non è ancora preparato, data.dbMissing = true e le schermate
 * mostrano come prepararlo.
 */
import { T, SCHEMA_VERSION, DURATE, SOGLIA_DEFAULT } from './config.js';
import { membersOf } from './match.js';
import { CAGED_PROPOSTA } from './presets.js';
import { ensureLibrary } from './libreria.js';
import { activeTags, activeCategories, activeDocuments, docActiveTagIds, compareTags } from '../../tabshelf/js/store.js';
import { docTitle } from '../../tabshelf/js/filter.js';
import * as gtStore from '../../guitar-trainer/js/store.js';
import { progressIndex, groupProgress } from './progress.js';
import { buildCandidates } from './engine.js';

export const data = {
  loaded: false, dbMissing: false, found: null,
  obiettivi: [], sottobiettivi: [], esercizi: [], tabImpostazioni: [], sessioni: [], esecuzioni: [],
};

let client = null;
let loading = null;
const listeners = new Set();
export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit() { for (const fn of listeners) { try { fn(); } catch (e) { console.error(e); } } }

function check({ data: d, error }) { if (error) throw error; return d; }

async function getClient() {
  if (client) return client;
  client = window.Toolbox ? await window.Toolbox.getClient() : null;
  if (!client) throw new Error('Collegamento a Supabase non configurato: apri la home della Toolbox e accedi.');
  return client;
}

async function fetchAll(table, order = 'created_at') {
  const c = await getClient();
  const out = [];
  for (let from = 0; ; from += 1000) {
    const rows = check(await c.from(table).select('*').order(order).range(from, from + 999));
    out.push(...rows);
    if (rows.length < 1000) break;
  }
  return out;
}

/** Carica tutto (una volta; force = di nuovo). Non lancia errori se manca solo lo schema: data.dbMissing. */
export function load(force = false) {
  if (data.loaded && !force) return Promise.resolve(data);
  if (!loading) loading = doLoad().finally(() => { loading = null; });
  return loading;
}

async function doLoad() {
  const c = await getClient();
  const v = await c.rpc('totalguitar_schema_version');
  if (v.error || Number(v.data) < SCHEMA_VERSION) {
    data.dbMissing = true;
    data.found = v.error ? null : Number(v.data);
    data.loaded = false;
    return data;
  }
  data.dbMissing = false;
  const [ob, so, es, ti, se, ex] = await Promise.all([
    fetchAll(T.obiettivi), fetchAll(T.sottobiettivi), fetchAll(T.esercizi), fetchAll(T.tabImpostazioni, 'document_id'),
    fetchAll(T.sessioni), fetchAll(T.esecuzioni, 'creata_il'),
  ]);
  Object.assign(data, { obiettivi: ob, sottobiettivi: so, esercizi: es, tabImpostazioni: ti, sessioni: se, esecuzioni: ex, loaded: true });
  emit();
  return data;
}

/* ================================================================ LETTURA */

const byOrder = (a, b) => (a.ordine - b.ordine) || String(a.created_at).localeCompare(String(b.created_at));
const coll = new Intl.Collator('it', { sensitivity: 'base', numeric: true });

export const obiettivi = () => data.obiettivi.filter((o) => !o.deleted_at).sort(byOrder);
export const obiettivo = (id) => data.obiettivi.find((o) => o.id === id && !o.deleted_at) || null;
export const sottobiettiviOf = (obId) => data.sottobiettivi.filter((s) => s.obiettivo_id === obId && !s.deleted_at).sort(byOrder);
export const sottobiettivo = (id) => data.sottobiettivi.find((s) => s.id === id && !s.deleted_at) || null;
export const esercizi = () => data.esercizi.filter((e) => !e.deleted_at).sort((a, b) => coll.compare(a.titolo, b.titolo));
export const esercizio = (id) => data.esercizi.find((e) => e.id === id && !e.deleted_at) || null;

/* ================================================================ SCRITTURA */

/** Crea o aggiorna una riga (kind = chiave di T). Restituisce la riga salvata. */
export async function save(kind, row) {
  const c = await getClient();
  const r = { ...row };
  if (!r.id) r.id = crypto.randomUUID();
  delete r.user_id;
  const saved = check(await c.from(T[kind]).upsert(r, { onConflict: 'id' }).select().single());
  const list = data[kind];
  const i = list.findIndex((x) => x.id === saved.id);
  if (i >= 0) list[i] = saved; else list.push(saved);
  emit();
  return saved;
}

/** Mette nel cestino (deleted_at): i dati restano nel database. */
export function trash(kind, row) {
  return save(kind, { ...row, deleted_at: new Date().toISOString() });
}

/** Nuovo ordine per una lista (ordine = posizione). */
export async function reorder(kind, rows) {
  for (let i = 0; i < rows.length; i++) if (rows[i].ordine !== i) await save(kind, { ...rows[i], ordine: i });
}

/* ================================================================ LIBRERIA (TabShelf) */

/** Carica la Libreria; false se non è disponibile (in quel caso tag e tablature restano vuoti). */
export async function loadLibrary() {
  try { await ensureLibrary(); return true; } catch (e) { console.warn('Libreria non disponibile', e); return false; }
}

/** Categorie con i loro tag (solo quelli non eliminati), in ordine. */
export function tagGroups() {
  const tags = activeTags().slice().sort(compareTags);
  return activeCategories()
    .map((c) => ({ ...c, tags: tags.filter((t) => t.category_id === c.id) }))
    .filter((c) => c.tags.length);
}

export const tagCatMap = () => new Map(activeTags().map((t) => [t.id, t.category_id]));
export const tagById = (id) => activeTags().find((t) => t.id === id) || null;

/** Tablature della Libreria con i loro tag. */
export function tabs() {
  return activeDocuments().map((d) => ({ id: d.id, tagIds: docActiveTagIds(d.id), doc: d }));
}

/** Esercizi e tablature di un sottobiettivo: { esercizi: [id], tabs: [id] }. */
export function members(sotto) {
  return membersOf(sotto, { esercizi: data.esercizi, tabs: tabs(), tagCat: tagCatMap() });
}

/** Sottobiettivi (attivi o no) in cui compare un esercizio. */
export function sottobiettiviWith(esId) {
  return data.sottobiettivi.filter((s) => !s.deleted_at && members(s).esercizi.includes(esId));
}

/* ================================================================ PROGRESSI E ROUTINE */

/** Progresso e ultima volta di ogni elemento, con i dati di adesso (vedi js/progress.js). */
export function progressNow() {
  return progressIndex({
    esercizi: data.esercizi,
    docs: new Map(activeDocuments().map((d) => [d.id, d])),
    trainerSessions: gtStore.sessions(),
    esecuzioni: data.esecuzioni,
  });
}

/** Durata di una tablatura: quella personalizzata o quella di default. */
export function durataTab(docId) {
  const r = data.tabImpostazioni.find((x) => x.document_id === docId);
  return r ? { min: r.durata_min, max: r.durata_max } : { min: DURATE.tablatura.min, max: DURATE.tablatura.max };
}

/** Candidati per la routine (js/engine.js). */
export function candidatesNow(index = progressNow()) {
  return buildCandidates({
    obiettivi: data.obiettivi, sottobiettivi: data.sottobiettivi, esercizi: data.esercizi,
    tabs: activeDocuments().map((d) => ({ id: d.id, title: docTitle(d), tagIds: docActiveTagIds(d.id) })),
    tagCat: tagCatMap(), index, durataTab,
  });
}

/** Progresso di un sottobiettivo (0…1, null se vuoto). */
export function subgoalProgress(sotto, index = progressNow()) {
  const m = members(sotto);
  return groupProgress([...m.esercizi.map((id) => 'e:' + id), ...m.tabs.map((id) => 't:' + id)], index);
}

/** Documento della Libreria (o null). */
export const documentById = (id) => activeDocuments().find((d) => d.id === id) || null;

/* ================================================================ OBIETTIVO PROPOSTO */

/** Crea l'obiettivo CAGED proposto con i suoi sottobiettivi ed esercizi. */
export async function createCagedProposal() {
  const p = CAGED_PROPOSTA;
  const ob = await save('obiettivi', { nome: p.nome, descrizione: p.descrizione, attivo: true, ordine: obiettivi().length });
  const lick = activeTags().find((t) => /lick/i.test(t.name));
  for (let i = 0; i < p.sottobiettivi.length; i++) {
    const s = p.sottobiettivi[i];
    const extra = [];
    for (const e of s.esercizi) {
      const d = DURATE[e.variante];
      const saved = await save('esercizi', {
        titolo: e.titolo, variante: e.variante, drill: e.drill || null, preset: e.preset || {},
        istruzioni: e.istruzioni || '', misura: e.misura || 'auto', obiettivo_bpm: e.obiettivo_bpm || null, livelli: null,
        durata_min: e.durata_min || d.min, durata_max: e.durata_max || d.max, tag_ids: [], prerequisiti: [],
      });
      extra.push({ tipo: 'esercizio', id: saved.id });
    }
    await save('sottobiettivi', {
      obiettivo_id: ob.id, nome: s.nome, descrizione: s.descrizione, peso: s.peso,
      filtro: s.lickTag && lick ? { include: [lick.id], exclude: [] } : { include: [], exclude: [] },
      extra, soglia: SOGLIA_DEFAULT, stato: 'attivo', ordine: i,
    });
  }
  return ob;
}
