# GymLog

Registro degli allenamenti in palestra (sezione Benessere), pensato prima per il telefono.
Stile comune della Toolbox (vedi [`docs/IDENTITA-VISIVA.md`](../IDENTITA-VISIVA.md)), accento della categoria Benessere; tema chiaro o scuro dal pulsante in alto a destra.

- **Database:** `supabase/gymlog.sql` (una volta sola nel SQL Editor; rilanciabile senza perdere dati).
  Tutte le tabelle hanno il prefisso `gym_`, RLS attiva (ognuno vede solo le proprie righe) e nessun
  accesso per `anon`. La versione dello schema è in `gym_schema_version()` e in `SCHEMA_VERSION` di
  `apps/gymlog/js/config.js`: se il database è più vecchio l'app mostra «Database da aggiornare» (versione attuale: 4).
- **Voci predefinite** (gruppi muscolari e attrezzi): le inserisce l'app al primo avvio.
- **Accesso:** usa il login unico (`Toolbox.getClient()`), nessun dato di collegamento duplicato.
- **Salvataggio:** ogni modifica va subito su Supabase; se manca la rete compare un avviso e la modifica
  non viene salvata (non c'è una coda offline).
- **Valori:** serie, ripetizioni e peso valgono per l'esercizio dentro un gruppo (`gym_group_items`, condivisi da
  tutti gli allenamenti che usano il gruppo) o come esercizio singolo dentro un allenamento (`gym_workout_items`).
  Ogni casella si salva da sola; se manca la rete resta bordata di rosso e riprova appena la rete torna.
- **Esecuzione:** le spunte dell'allenamento in corso stanno solo nel telefono (`localStorage`, chiave
  `gymlog.progress`); «Allenamento completato» registra la voce nel diario con la data di oggi e le azzera.
- **Diario:** `gym_diary` conserva il nome al momento e il tipo (`kind`: `workout` | `activity`, schema v2),
  così le voci restano leggibili e del colore giusto anche dopo un'eliminazione definitiva.
- **Timer di riposo:** pulsante sempre visibile; il tempo si calcola dall'orario di fine salvato sul telefono
  (`localStorage`, chiave `gymlog.timer`), quindi resta esatto anche se la pagina va in pausa. Preset in
  `gym_settings.timer_presets` (secondi). Nessun suono né vibrazione.
- **Schermo sempre acceso:** Screen Wake Lock API (`js/wakelock.js`) mentre un allenamento o il timer sono aperti.
- **Peso corporeo** (Altro → Peso corporeo, tabella `gym_measurements`, una riga per giorno): peso in kg, grafico con la
  media settimanale, storico modificabile, promemoria dopo 15 giorni (`MEASURE_REMIND` in `config.js`). Le colonne delle vecchie
  circonferenze restano nel database ma l'app non le usa più. Il ripristino di un backup senza misure non le tocca.
- **Installazione (PWA):** `apps/gymlog/manifest.json` + `service-worker.js` (cache `gymlog-app-*`, prima la rete;
  non tocca mai i dati di Supabase). **`CACHE_VERSION`** va incrementata quando si aggiungono, rinominano o
  tolgono file dell'app, aggiornando l'elenco `CORE`.
- **Statistiche:** allenamenti del mese, media a settimana delle ultime 4 settimane, media stelline degli
  ultimi 30 giorni (le attività non contano).
- **Trascinamento:** SortableJS 1.15.7 (MIT) copiato in `apps/gymlog/vendor/`, si trascina solo dalla maniglia.
- **Cestino:** esercizi, gruppi, allenamenti, attività eliminati restano con `deleted_at` e si possono
  ripristinare; si svuota solo a mano.
- **Backup** (Altro → Backup, `js/backup.js` + `js/views/backup.js`):
  - *Esporta* scarica `gymlog-backup-gg-mm-aa.json` con tutte le tabelle (cestino compreso, id originali, senza
    `user_id`) in `{ app: 'gymlog', format: 1, created_at, app_version, schema_version, counts, data }` e salva
    `gym_settings.last_backup_at`. A parte si può scaricare un CSV per Excel (`;`, UTF-8 con BOM, pesi con la
    virgola): diario, esercizi, gruppi, allenamenti. Il CSV non serve per il ripristino.
  - *Ripristina* accetta solo il JSON, mostra un riepilogo e chiede conferma; prima scarica una copia di sicurezza
    dei dati attuali (`gymlog-prima-del-ripristino-…json`), poi chiama `gym_restore(payload)` (schema v3): cancella
    e reinserisce tutto in un'unica transazione (se fallisce non cambia niente), con `security invoker` (vale RLS)
    e `user_id` sempre dell'utente collegato. Delle impostazioni ripristina solo i preset del timer.
  - Su iPhone con l'app installata sulla Home i file si salvano dal foglio «Condividi» (Salva su File).
  - Avviso nel Diario e in Altro se l'ultimo backup ha più di 30 giorni o non è mai stato fatto (e ci sono dati).
- `APP_VERSION` in `apps/gymlog/js/config.js` va tenuta uguale alla versione di `gymlog` in `assets/js/apps.js`.
