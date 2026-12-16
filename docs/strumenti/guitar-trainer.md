# Guitar Trainer

> **Dalla versione 1.6 di Total Guitar** Guitar Trainer non è più un'app a parte: i suoi esercizi sono la scheda
> **Esercizi** di Total Guitar, i suoi progressi sono in Progressi → «Esercizi del tool». Il codice è in
> `apps/total-guitar/js/trainer/`, i test in `apps/total-guitar/test/trainer/`, gli stili sorgente in
> `apps/total-guitar/tools/sorgenti/trainer.css`. In `apps/guitar-trainer/` restano solo il reindirizzamento e il
> service worker che si disattiva. Le note qui sotto descrivono funzioni e dati, che non sono cambiati.

Palestra di esercizi brevi (2–5 minuti) per la chitarra, pensata per tablet Android e telefono (sezione Chitarra). Ha sostituito Music Theory (lezioni e percorsi).

- **Esercizi** (home dell'app, raggruppati; ogni card mostra il record):
  - *Fretboard* — **Trova la nota** (tocco o microfono; si passa alla domanda dopo solo con la nota giusta) e **Che nota è** (12 pulsanti da A a G#/Ab). Impostazioni: corde (6 5 4 3 2 1), tasti, numero di domande (25, 50 o a scelta, in tutti gli esercizi). Le posizioni deboli (errori e lentezza) escono più spesso; la mappa dei punti deboli è condivisa dai due esercizi.
  - **Trova gradi** (v2.5): sul manico muto si trovano, suonando o toccando, tutte le posizioni di un grado della scala (tonalità, scala, shape o tutto il manico; gradi 1–7, spenti quelli che la scala non ha). Con le shape i doppioni (stessa altezza) si segnano insieme; con «Tutto il manico» si suonano in ordine dalla corda grave alla più acuta. Record: miglior tempo ed errori per tonalità + scala + zona.
  - **Feedback senza spostamenti** (`js/feedback.js`): in tutti gli esercizi giusto/sbagliato è un bordo colorato con ✓/✗ in sovrapposizione e i messaggi stanno in uno spazio a altezza fissa; niente box che compaiono nel flusso. Rispetta `prefers-reduced-motion`.
  - *Scale* — **Scale con metronomo**: pentatonica minore e maggiore, blues (5 forme: E, D, C, A, G shape), maggiore e minore naturale (5 posizioni CAGED) o tutto il manico; nomi o gradi; metronomo 40–220 BPM con clic uguale su ogni beat, «Note per beat» (1 o 2), ±5, tap tempo e nota evidenziata a tempo. «Pulita» salva il BPM per scala + posizione + note per beat (la tonica non conta).
  - *Orecchio* — **Intervalli** (per nome, sul manico, a orecchio; sottoinsieme a scelta) e **Accordi a orecchio** (3 livelli, tabella delle confusioni).
  - *Teoria* — **Scale maggiori a memoria** (flashcard Leitner a 5 livelli, contate a sessioni), **Costruisci l'accordo**, **Gradi della tonalità**.
- **Progressi:** per ogni esercizio record, grafico dello storico e dettagli (mappa del manico, precisione per intervallo e per tipo di accordo, confusioni, livelli delle flashcard). Nessun contatore di giorni consecutivi.
- **Impostazioni:** notazione (C D E di default, oppure Do Re Mi), volume, tasti (0–12, fino a 15), orientamento del manico sul telefono, sensibilità del microfono, prova del microfono (accordatore).
- **Motore separato dall'interfaccia:** `js/engine/` (nessun DOM) — `theory.js` (note, intervalli, scale, accordi, tonalità, gradi, spelling enarmonico: F# maggiore contiene E#, A7 = A C# E G), `neck.js` (box e posizioni CAGED), `pitch.js` (rilevamento della nota con l'algoritmo YIN; nota accettata se ferma ~150 ms entro ±50 cent), `quiz.js` (domande e controllo delle risposte), `leitner.js`, `weak.js` (punti deboli), `stats.js` (record e storico, ricalcolati sempre dalle sessioni).
- **Test:** `node --test apps/total-guitar/test/trainer/*.test.mjs` (teoria, posizioni sul manico, domande, flashcard, record e rilevamento della nota con segnali sintetici). Girano anche su GitHub (`.github/workflows/total-guitar.yml`).
- **Audio:** tutto sintetizzato nel browser (corda pizzicata Karplus-Strong in `js/audio.js`; clic del metronomo in `js/metronome.js`, programmato con l'orologio di Web Audio e lookahead). **Microfono:** `js/mic.js`; se il permesso è negato l'esercizio prosegue a tocco con un messaggio.
- **Database:** `supabase/guitar-trainer.sql` (una volta sola nel SQL Editor; rilanciabile). Tabelle `guitartrainer_sessioni` (una riga per sessione: esercizio, impostazioni, metriche, dettagli) e `guitartrainer_stato` (impostazioni, ultime impostazioni degli esercizi, flashcard) con RLS: ognuno vede e scrive solo le proprie righe, nessun accesso per `anon`. Versione dello schema in `guitartrainer_schema_version()` e in `SCHEMA_VERSION` di `js/config.js` (attuale: 1). Le vecchie tabelle `musictheory_*` si cancellano con `supabase/music-theory-rimozione.sql`.
- **Sincronizzazione** (`js/store.js`): ogni modifica va prima nel browser (`localStorage`, chiave `guitartrainer.v1.<id utente>`) e poi su Supabase (subito, al ritorno della rete, quando l'app torna in primo piano e ogni minuto). Le sessioni si sommano tra dispositivi; per lo stato vince la modifica più recente.
- **Backup globale:** incluso nel backup della home (`assets/js/backup/adapters/guitar-trainer.js`). **Se si aggiunge una tabella va aggiunta anche nell'adattatore.**
- **Installazione (PWA):** quella di Total Guitar.
- `APP_VERSION` in `apps/total-guitar/js/trainer/config.js` va tenuta uguale alla versione di `guitar-trainer` in `assets/js/apps.js`.
