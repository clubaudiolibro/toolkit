/**
 * config.js — TUTTE le regole di Teoria Chitarra in un unico posto.
 * Si può modificare senza toccare il resto del codice.
 */

/** Versione dell'app: tenerla uguale a quella di "teoria-chitarra" in assets/js/apps.js. */
export const APP_VERSION = '1.0';

/** Versione del database (vedi supabase/teoria-chitarra.sql, funzione teoria_schema_version). */
export const SCHEMA_VERSION = 1;

/** Lezioni NUOVE al massimo per settimana (da lunedì a domenica). Le quote non usate non si accumulano. */
export const WEEKLY_QUOTA = 3;

/**
 * Sblocco dei percorsi. Gli id sono quelli di lezioni/manifest.json.
 * Ogni percorso elenca le condizioni (tutte necessarie): percentuale minima di lezioni completate
 * in un altro percorso, calcolata sulle lezioni pubblicate. [] = disponibile da subito.
 * Una volta sbloccato, un percorso resta sbloccato anche se in seguito si pubblicano altre lezioni.
 */
export const UNLOCK = {
  fondamenti: [],
  orecchio: [],
  accordi: [{ path: 'fondamenti', percent: 35 }],
  improvvisazione: [{ path: 'fondamenti', percent: 50 }, { path: 'accordi', percent: 25 }],
};

/** Ripasso a scatole: giorni di attesa per scatola 1, 2, 3… Risposta giusta: scatola dopo; sbagliata: prima scatola. */
export const REVIEW_INTERVALS = [1, 3, 7, 21, 60, 120];

/** Ripassi mostrati al massimo in una sessione (gli altri restano in attesa: si possono chiedere ancora). */
export const REVIEW_SESSION = 10;

/** Manico: numero di tasti. */
export const FRET_COUNT = 15;
