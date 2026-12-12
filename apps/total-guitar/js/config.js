/**
 * config.js — impostazioni fisse di Total Guitar in un unico posto.
 */

/** Versione dell'app: tenerla uguale a quella di "total-guitar" in assets/js/apps.js. */
export const APP_VERSION = '1.3';

/** Versione del database (vedi supabase/total-guitar.sql, funzione totalguitar_schema_version). */
export const SCHEMA_VERSION = 2;

/** Tabelle Supabase di Total Guitar (struttura Path → Esercizi → Task). */
export const T = {
  path: 'totalguitar_path',
  esercizi: 'totalguitar_esercizi',
  pathEsercizi: 'totalguitar_path_esercizi',
  task: 'totalguitar_task',
  sessioni: 'totalguitar_sessioni',
  esecuzioni: 'totalguitar_esecuzioni',
};

/** Durata di default di un esercizio nuovo (minuti). */
export const DURATA = { min: 5, max: 15 };

/** Priorità di default (1–5): quanto spesso un esercizio esce nella routine. */
export const PRIORITA_DEFAULT = 3;

/** BPM obiettivo di default per «Scale con metronomo». */
export const BPM_OBIETTIVO_DEFAULT = 100;
