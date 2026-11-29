/**
 * config.js — TUTTE le regole di Music Theory in un unico posto.
 * Si può modificare senza toccare il resto del codice.
 */

/** Versione dell'app: tenerla uguale a quella di "music-theory" in assets/js/apps.js. */
export const APP_VERSION = '1.4';

/** Versione del database (vedi supabase/music-theory.sql, funzione musictheory_schema_version). */
export const SCHEMA_VERSION = 1;

/**
 * Sblocco dei percorsi. Gli id sono quelli di lezioni/manifest.json.
 * Ogni percorso elenca le condizioni (tutte necessarie): percentuale minima di lezioni completate
 * in un altro percorso, calcolata sulle lezioni pubblicate. [] = disponibile da subito.
 * Una volta sbloccato, un percorso resta sbloccato anche se in seguito si pubblicano altre lezioni.
 */
export const UNLOCK = {
  fondamenti: [],
  orecchio: [],
  accordi: [],          // prima: [{ path: 'fondamenti', percent: 35 }]
  improvvisazione: [],  // prima: [{ path: 'fondamenti', percent: 50 }, { path: 'accordi', percent: 25 }]
};

/**
 * Lezioni libere: true = ogni lezione si apre subito, in qualsiasi ordine.
 * L'ordine del percorso e i "requires" restano solo un consiglio (Oggi propone la prima lezione non completata).
 * false = una lezione si apre solo dopo la precedente del percorso e dopo i suoi "requires".
 */
export const FREE_ORDER = true;

/** Ripasso a scatole: giorni di attesa per scatola 1, 2, 3… Risposta giusta: scatola dopo; sbagliata: prima scatola. */
export const REVIEW_INTERVALS = [1, 3, 7, 21, 60, 120];

/** Ripassi mostrati al massimo in una sessione (gli altri restano in attesa: si possono chiedere ancora). */
export const REVIEW_SESSION = 10;

/** Fretboard: numero di tasti. */
export const FRET_COUNT = 15;
