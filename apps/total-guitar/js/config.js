/**
 * config.js — impostazioni fisse di Total Guitar in un unico posto.
 */

/** Versione dell'app: tenerla uguale a quella di "total-guitar" in assets/js/apps.js. */
export const APP_VERSION = '1.2';

/** Versione del database (vedi supabase/total-guitar.sql, funzione totalguitar_schema_version). */
export const SCHEMA_VERSION = 1;

/** Tabelle Supabase di Total Guitar. */
export const T = {
  obiettivi: 'totalguitar_obiettivi',
  sottobiettivi: 'totalguitar_sottobiettivi',
  esercizi: 'totalguitar_esercizi',
  tabImpostazioni: 'totalguitar_tab_impostazioni',
  sessioni: 'totalguitar_sessioni',
  esecuzioni: 'totalguitar_esecuzioni',
};

/** Durate di default (minuti) per variante; ogni esercizio può cambiarle. */
export const DURATE = {
  interattivo: { min: 3, max: 10 },
  tablatura: { min: 5, max: 15 },
  libero: { min: 5, max: 15 },
};

export const VARIANTI = {
  interattivo: 'Interattivo',
  libero: 'Libero',
  tablatura: 'Tablatura',
};

/** Come si misura un esercizio libero (gli interattivi si misurano da soli: 'auto'). */
export const MISURE = {
  auto: 'Automatica',
  bpm: 'BPM',
  voto: 'Voto da 1 a 5',
  livelli: 'Livelli',
};

/** Soglia di raggiungimento di un sottobiettivo (percentuale di progresso). */
export const SOGLIA_DEFAULT = 80;
/** BPM obiettivo di default per gli esercizi a metronomo. */
export const BPM_OBIETTIVO_DEFAULT = 100;
