/**
 * config.js — impostazioni fisse di Guitar Trainer in un unico posto.
 */

/** Versione dell'app: tenerla uguale a quella di "guitar-trainer" in assets/js/apps.js. */
export const APP_VERSION = '2.5';

/** Versione del database (vedi supabase/guitar-trainer.sql, funzione guitartrainer_schema_version). */
export const SCHEMA_VERSION = 1;

/** Tasti del manico: 0–12 di default, configurabile fino a 15. */
export const DEFAULT_FRETS = 12;
export const MAX_FRETS = 15;

/** Gruppi della home e esercizi (l'ordine è quello mostrato). */
export const GROUPS = [
  { id: 'manico', label: 'Fretboard' },
  { id: 'scale', label: 'Scale' },
  { id: 'orecchio', label: 'Orecchio' },
  { id: 'teoria', label: 'Teoria' },
];

export const EXERCISES = [
  { id: 'trova-nota', group: 'manico', title: 'Trova la nota', desc: 'Ti dico una nota e una corda: toccala sul manico o suonala.', icon: 'target' },
  { id: 'che-nota', group: 'manico', title: 'Che nota è', desc: 'Si illumina un punto del manico: scegli il nome della nota.', icon: 'neck' },
  { id: 'trova-gradi', group: 'manico', title: 'Trova gradi', desc: 'Ti dico un grado (es. il 3°): trovane tutte le posizioni sul manico muto.', icon: 'dots' },
  { id: 'suona-brano', group: 'manico', title: 'Suona il brano', desc: '50 canzoni popolari da suonare solo in una zona del manico, toccando o con la chitarra.', icon: 'song' },
  { id: 'scale', group: 'scale', title: 'Scale con metronomo', desc: 'Box, posizioni CAGED o tutto il manico, a tempo.', icon: 'metronome' },
  { id: 'intervalli', group: 'orecchio', title: 'Intervalli', desc: 'Per nome, sul manico o a orecchio.', icon: 'interval', alsoIn: 'teoria' },
  { id: 'accordi-orecchio', group: 'orecchio', title: 'Accordi a orecchio', desc: 'Ascolta un accordo e riconosci il tipo.', icon: 'ear' },
  { id: 'scale-maggiori', group: 'teoria', title: 'Scale maggiori a memoria', desc: 'Flashcard con ripetizione dilazionata.', icon: 'cards' },
  { id: 'costruisci-accordo', group: 'teoria', title: "Costruisci l'accordo", desc: 'Quali note ha A7? Scegli le note.', icon: 'chord' },
  { id: 'gradi', group: 'teoria', title: 'Gradi della tonalità', desc: 'IV e V, accordi sui gradi, blues I-IV-V.', icon: 'degrees' },
];
export const exercise = id => EXERCISES.find(e => e.id === id);
