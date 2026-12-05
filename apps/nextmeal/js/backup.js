/**
 * backup.js — esportazione e ripristino dei dati di NextMeal.
 *
 * File JSON: { app: 'nextmeal', format: 1, created_at, app_version, schema_version, counts, data }
 * con data = { foods, templates, meals, settings } (id originali, senza user_id).
 * Il ripristino passa per la funzione del database nm_restore(payload): un'unica operazione,
 * se si interrompe non cambia niente. Il peso corporeo sta in GymLog e non è incluso.
 * TABLES è lo specchio di quello in assets/js/backup/adapters/nextmeal.js: se si aggiunge una tabella,
 * va aggiunta anche lì.
 */
import { run, fetchAll, uid } from './db.js';
import { APP_VERSION, SCHEMA_VERSION, BACKUP_MAX_DAYS } from './config.js';
import { state, loadAll } from './store.js';
import { fmtDate, todayIso } from './ui.js';
import { isIOS, isStandalone } from './install.js';

export const TABLES = {
  foods: 'nm_foods',
  templates: 'nm_templates',
  meals: 'nm_meals',
};
export const SETTINGS_FIELDS = 'sex,birth_year,height_cm,activity,goal,weight_kg,freq,fruit';

/* ---------------------------------------------------------------------
   Data dell'ultimo backup e avviso
   --------------------------------------------------------------------- */

export const lastBackupAt = () => (state.settings && state.settings.last_backup_at) || null;

export function daysSinceBackup() {
  const t = lastBackupAt();
  if (!t) return null;
  return Math.floor((Date.now() - new Date(t).getTime()) / 86400000);
}

/**
 * Serve l'avviso? Se il backup è più vecchio di 30 giorni; se non è mai stato fatto, solo quando
 * il primo pasto registrato ha più di una settimana (i primi giorni non si disturba).
 */
export function backupOverdue() {
  if (!state.meals.length) return false;
  const d = daysSinceBackup();
  if (d != null) return d > BACKUP_MAX_DAYS;
  const first = state.meals.reduce((m, x) => (x.day < m ? x.day : m), state.meals[0].day);
  return (Date.now() - new Date(first + 'T12:00:00').getTime()) / 86400000 > 7;
}

export function backupStatusText() {
  const t = lastBackupAt();
  if (!t) return 'Nessun backup fatto finora';
  const d = daysSinceBackup();
  const ago = d <= 0 ? 'oggi' : d === 1 ? 'ieri' : d + ' giorni fa';
  return 'Ultimo backup: ' + fmtDate(t) + ' (' + ago + ')';
}

/* ---------------------------------------------------------------------
   Creazione del file
   --------------------------------------------------------------------- */

const stripUser = rows => rows.map(r => { const { user_id, ...rest } = r; return rest; });

export function countsOf(data) {
  const n = k => (Array.isArray(data[k]) ? data[k].length : 0);
  return { foods: n('foods'), templates: n('templates'), meals: n('meals') };
}

/** Legge tutti i dati dal database (non dalla memoria) e costruisce l'oggetto del backup. */
export async function buildBackup() {
  const keys = Object.keys(TABLES);
  const lists = await Promise.all(keys.map(k => fetchAll(TABLES[k])));
  const settingsRows = await run(c => c.from('nm_settings').select(SETTINGS_FIELDS).limit(1), { action: 'il backup' });
  const data = {};
  keys.forEach((k, i) => { data[k] = stripUser(lists[i]); });
  data.settings = settingsRows[0] || {};
  return {
    app: 'nextmeal', format: 1, created_at: new Date().toISOString(),
    app_version: APP_VERSION, schema_version: SCHEMA_VERSION, counts: countsOf(data), data,
  };
}

const stamp = () => fmtDate(todayIso()).replace(/\./g, '-');

/** Salva un file. Su iPhone con l'app sulla Home si passa dal foglio «Condividi» (Salva su File). */
async function saveFile(name, blob) {
  if (isIOS() && isStandalone() && navigator.canShare) {
    const file = new File([blob], name, { type: blob.type });
    if (navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: name }); return true; }
      catch (e) { if (e && e.name === 'AbortError') return false; }
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return true;
}

export function saveBackupFile(backup, prefix = 'nextmeal-backup') {
  const blob = new Blob([JSON.stringify(backup, null, 1)], { type: 'application/json' });
  return saveFile(prefix + '-' + stamp() + '.json', blob);
}

export async function markBackupDone() {
  const t = new Date().toISOString();
  await run(c => c.from('nm_settings').update({ last_backup_at: t, updated_at: t }).eq('user_id', uid()),
    { action: 'il salvataggio della data del backup' });
  if (state.settings) state.settings.last_backup_at = t;
}

/** Esporta: legge tutto, scarica il JSON e registra la data. */
export async function exportBackup() {
  const backup = await buildBackup();
  const saved = await saveBackupFile(backup);
  if (!saved) return null;
  await markBackupDone();
  return backup;
}

/* ---------------------------------------------------------------------
   Ripristino
   --------------------------------------------------------------------- */

export async function readBackupFile(file) {
  if (!file) throw new Error('Nessun file scelto.');
  let obj;
  try { obj = JSON.parse(await file.text()); }
  catch (e) { throw new Error('Il file non è un backup di NextMeal (non si riesce a leggerlo).'); }
  if (!obj || obj.app !== 'nextmeal' || !obj.data || typeof obj.data !== 'object') throw new Error('Il file non è un backup di NextMeal.');
  if (obj.format !== 1) throw new Error('Questo backup è stato creato da una versione di NextMeal più recente: aggiorna la pagina e riprova.');
  for (const k of Object.keys(TABLES)) {
    if (obj.data[k] != null && !Array.isArray(obj.data[k])) throw new Error('Il file di backup è rovinato (sezione «' + k + '»).');
  }
  obj.counts = countsOf(obj.data);
  return obj;
}

export async function restoreBackup(backup) {
  await run(c => c.rpc('nm_restore', { payload: backup.data }), { action: 'il ripristino' });
  await loadAll();
}
