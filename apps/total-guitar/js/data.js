/**
 * data.js — dati di Total Guitar su Supabase (Path → Esercizi → Task, sessioni) e accesso in sola lettura
 * alle tablature della Libreria (dati di TabShelf) e alle sessioni di Guitar Trainer.
 *
 * Le tabelle sono in supabase/total-guitar.sql. Ogni modifica va subito su Supabase (l'app è pensata per
 * essere online); se il database non è pronto, data.dbMissing = true e le schermate spiegano come prepararlo.
 */
import { T, SCHEMA_VERSION, DURATA, PRIORITA_DEFAULT } from './config.js';
import { progressIndex, pathProgress } from './progress.js';
import { buildCandidates } from './engine.js';
import { keyOf } from './outline.js';
import { ensureLibrary } from './libreria.js';
import { activeDocuments } from '../../tabshelf/js/store.js';
import { docTitle } from '../../tabshelf/js/filter.js';
import * as gtStore from '../../guitar-trainer/js/store.js';

export const data = {
  loaded: false, dbMissing: false, found: null,
  path: [], esercizi: [], pathEsercizi: [], task: [], sessioni: [], esecuzioni: [],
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

/** Carica tutto (una volta; force = di nuovo). Se manca lo schema giusto: data.dbMissing (nessun errore). */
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
  const [pa, es, pe, ta, se, ex] = await Promise.all([
    fetchAll(T.path), fetchAll(T.esercizi), fetchAll(T.pathEsercizi, 'ordine'), fetchAll(T.task, 'ordine'),
    fetchAll(T.sessioni), fetchAll(T.esecuzioni, 'creata_il'),
  ]);
  Object.assign(data, { path: pa, esercizi: es, pathEsercizi: pe, task: ta, sessioni: se, esecuzioni: ex, loaded: true });
  emit();
  return data;
}

/* ================================================================ LETTURA */

const byOrder = (a, b) => (a.ordine - b.ordine) || String(a.created_at).localeCompare(String(b.created_at));
const coll = new Intl.Collator('it', { sensitivity: 'base', numeric: true });

export const paths = () => data.path.filter((p) => !p.deleted_at).sort(byOrder);
export const path = (id) => data.path.find((p) => p.id === id && !p.deleted_at) || null;
export const esercizi = () => data.esercizi.filter((e) => !e.deleted_at).sort((a, b) => coll.compare(a.titolo, b.titolo));
export const esercizio = (id) => data.esercizi.find((e) => e.id === id && !e.deleted_at) || null;

/** Esercizi di un Path, nel loro ordine. */
export function membersOf(pathId) {
  return data.pathEsercizi.filter((l) => l.path_id === pathId).sort((a, b) => a.ordine - b.ordine)
    .map((l) => esercizio(l.esercizio_id)).filter(Boolean);
}
/** Path (non eliminati) di un esercizio. */
export const pathsOf = (esId) => data.pathEsercizi.filter((l) => l.esercizio_id === esId).map((l) => path(l.path_id)).filter(Boolean);
/** Esercizi che non stanno in nessun Path. */
export const loose = () => esercizi().filter((e) => !pathsOf(e.id).length);
/** Task di un esercizio, in ordine. */
export const tasksOf = (esId) => data.task.filter((t) => t.esercizio_id === esId).sort(byOrder);

/* ================================================================ SCRITTURA */

/** Crea o aggiorna una riga con id (kind = path, esercizi, task, sessioni, esecuzioni). */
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

/** Path ed esercizi vanno nel cestino (deleted_at): i dati restano nel database. */
export function trash(kind, row) {
  return save(kind, { ...row, deleted_at: new Date().toISOString() });
}

/** Elimina davvero un task. */
export async function removeTask(id) {
  const c = await getClient();
  check(await c.from(T.task).delete().eq('id', id));
  data.task = data.task.filter((t) => t.id !== id);
  emit();
}

/** Mette l'esercizio esattamente nei Path indicati (aggiunge in fondo ai nuovi, toglie dagli altri). */
export async function setPaths(esId, pathIds) {
  const c = await getClient();
  const want = new Set(pathIds);
  const have = data.pathEsercizi.filter((l) => l.esercizio_id === esId);
  for (const l of have) {
    if (want.has(l.path_id)) continue;
    check(await c.from(T.pathEsercizi).delete().eq('path_id', l.path_id).eq('esercizio_id', esId));
    data.pathEsercizi = data.pathEsercizi.filter((x) => !(x.path_id === l.path_id && x.esercizio_id === esId));
  }
  for (const pid of want) {
    if (have.some((l) => l.path_id === pid)) continue;
    const ordine = data.pathEsercizi.filter((l) => l.path_id === pid).length;
    const row = { path_id: pid, esercizio_id: esId, ordine };
    check(await c.from(T.pathEsercizi).upsert(row, { onConflict: 'path_id,esercizio_id' }));
    data.pathEsercizi.push(row);
  }
  emit();
}

/** Nuovo ordine degli esercizi di un Path. */
export async function reorderMembers(pathId, esIds) {
  const c = await getClient();
  for (let i = 0; i < esIds.length; i++) {
    const l = data.pathEsercizi.find((x) => x.path_id === pathId && x.esercizio_id === esIds[i]);
    if (!l || l.ordine === i) continue;
    check(await c.from(T.pathEsercizi).update({ ordine: i }).eq('path_id', pathId).eq('esercizio_id', esIds[i]));
    l.ordine = i;
  }
  emit();
}

/** Nuovo ordine di una lista con campo «ordine» (Path o task). */
export async function reorder(kind, rows) {
  for (let i = 0; i < rows.length; i++) if (rows[i].ordine !== i) await save(kind, { ...rows[i], ordine: i });
}

/** Nuovo esercizio con i valori di base. */
export function newExercise(fields = {}) {
  return {
    titolo: '', note: '', priorita: PRIORITA_DEFAULT, durata_min: DURATA.min, durata_max: DURATA.max,
    stato: 'attivo', completato_il: null, progresso_manuale: null, collegamenti: [], metronomo_bpm: null, ...fields,
  };
}

/** Spunta o toglie la spunta a un task (subito su Supabase). */
export function toggleTask(t, fatto) {
  return save('task', { ...t, fatto, fatto_il: fatto ? new Date().toISOString() : null });
}

/* ================================================================ LIBRERIA E PROGRESSO */

/** Carica la Libreria; false se non è disponibile (allora le tablature collegate non si vedono). */
export async function loadLibrary() {
  try { await ensureLibrary(); return true; } catch (e) { console.warn('Libreria non disponibile', e); return false; }
}

/** Tablature della Libreria (per collegarle), in ordine di titolo. */
export function libraryTabs() {
  return activeDocuments().map((d) => ({ id: d.id, title: docTitle(d), doc: d })).sort((a, b) => coll.compare(a.title, b.title));
}
export const documentById = (id) => activeDocuments().find((d) => d.id === id) || null;

/** Progresso e ultima volta di ogni esercizio, con i dati di adesso (js/progress.js). */
export function progressNow() {
  return progressIndex({
    esercizi: data.esercizi.filter((e) => !e.deleted_at),
    tasks: data.task,
    docs: new Map(activeDocuments().map((d) => [d.id, d])),
    trainerSessions: gtStore.sessions(),
    esecuzioni: data.esecuzioni,
  });
}

/** Candidati per la routine (js/engine.js). */
export function candidatesNow(index = progressNow()) {
  return buildCandidates({ paths: data.path, links: data.pathEsercizi, esercizi: data.esercizi, index });
}

/** Progresso di un Path (media degli esercizi attivi e completati; null se vuoto). */
export function pathProgressOf(pathId, index = progressNow()) {
  return pathProgress(membersOf(pathId).map((e) => e.id), index);
}

/* ================================================================ IMPORTA DA TESTO */

/**
 * Cosa farebbe l'importazione di un testo già letto (js/outline.js), senza salvare nulla.
 * Path ed esercizi con lo stesso nome/titolo di quelli esistenti vengono riusati.
 */
export function importPlan(parsed) {
  const pathByKey = new Map(paths().map((p) => [keyOf(p.nome), p]));
  const esByKey = new Map(esercizi().map((e) => [keyOf(e.titolo), e]));
  const n = { newPaths: 0, newEs: 0, reusedEs: 0, tasks: 0, links: 0, memberships: 0 };
  for (const p of parsed.paths) if (!pathByKey.has(keyOf(p.nome))) n.newPaths++;
  for (const e of parsed.esercizi) {
    const old = esByKey.get(e.key);
    if (old) n.reusedEs++; else n.newEs++;
    const oldTasks = old ? tasksOf(old.id).map((t) => keyOf(t.titolo)) : [];
    n.tasks += e.tasks.filter((t) => !oldTasks.includes(keyOf(t.titolo))).length;
    const oldUrls = old ? (old.collegamenti || []).filter((l) => l.tipo === 'url').map((l) => l.url) : [];
    n.links += e.links.filter((l) => !oldUrls.includes(l.url)).length;
  }
  for (const p of parsed.paths) {
    const old = pathByKey.get(keyOf(p.nome));
    for (const k of p.esercizi) {
      const es = esByKey.get(k);
      if (!old || !es || !data.pathEsercizi.some((l) => l.path_id === old.id && l.esercizio_id === es.id)) n.memberships++;
    }
  }
  return n;
}

/** Esegue l'importazione. Aggiunge soltanto: non cancella e non modifica i titoli esistenti. */
export async function importOutline(parsed) {
  const pathByKey = new Map(paths().map((p) => [keyOf(p.nome), p]));
  const esByKey = new Map(esercizi().map((e) => [keyOf(e.titolo), e]));
  for (const p of parsed.paths) {
    if (!pathByKey.has(keyOf(p.nome))) {
      pathByKey.set(keyOf(p.nome), await save('path', { nome: p.nome, descrizione: p.descrizione, attivo: true, ordine: paths().length }));
    }
  }
  for (const e of parsed.esercizi) {
    let es = esByKey.get(e.key);
    if (!es) {
      es = await save('esercizi', newExercise({ titolo: e.titolo, note: e.note, collegamenti: e.links.map((l) => ({ tipo: 'url', ...l })) }));
      esByKey.set(e.key, es);
    } else {
      const urls = (es.collegamenti || []).filter((l) => l.tipo === 'url').map((l) => l.url);
      const add = e.links.filter((l) => !urls.includes(l.url)).map((l) => ({ tipo: 'url', ...l }));
      const note = e.note && !String(es.note || '').includes(e.note) ? (es.note ? es.note + '\n' : '') + e.note : es.note;
      if (add.length || note !== es.note) es = await save('esercizi', { ...es, note, collegamenti: [...(es.collegamenti || []), ...add] });
    }
    const old = tasksOf(es.id);
    let ordine = old.length;
    for (const t of e.tasks) {
      if (old.some((x) => keyOf(x.titolo) === keyOf(t.titolo))) continue;
      await save('task', { esercizio_id: es.id, titolo: t.titolo, fatto: t.fatto, fatto_il: t.fatto ? new Date().toISOString() : null, ordine: ordine++ });
    }
  }
  for (const p of parsed.paths) {
    const pr = pathByKey.get(keyOf(p.nome));
    for (const k of p.esercizi) {
      const es = esByKey.get(k);
      const current = pathsOf(es.id).map((x) => x.id);
      if (!current.includes(pr.id)) await setPaths(es.id, [...current, pr.id]);
    }
  }
}
