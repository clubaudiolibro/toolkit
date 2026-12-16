# Total Guitar

Un'unica app per la chitarra (`apps/total-guitar/`) che riunisce TabShelf, Guitar Trainer e
la routine di esercizi automatica. Progetto completo e fasi: [`docs/TOTAL-GUITAR.md`](../TOTAL-GUITAR.md).

- **Schede:** Oggi (si apre qui), Esercizi (interattivi + «I miei esercizi»), Libreria, Percorsi, Progressi, Impostazioni.
  Esercizi interattivi, Progressi e Impostazioni sono le schermate di Guitar Trainer (`apps/total-guitar/js/trainer`),
  la Libreria quelle di TabShelf (`apps/total-guitar/js/tabshelf`), importate così come sono: stessi dati e stesse tabelle.
  Dalla 1.5 TabShelf e Guitar Trainer non sono più in home (`hidden: true` in `apps.js`, nascosti da `home.js`): i loro
  `index.html` reindirizzano a Total Guitar (stesso `#/…`) e i loro service worker si disattivano. Dalla 1.6 il loro
  codice sta qui: `js/tabshelf/` e `js/trainer/` (usati così come sono), test in `test/trainer/`, stili sorgente in
  `tools/sorgenti/`.
- **Progressi (1.5):** «Riepilogo» (`js/stats.js` con test, `js/tg-charts.js`, `js/views/statistiche.js`, `#/statistiche`)
  ed «Esercizi del tool» (i progressi di Guitar Trainer, `#/progressi`).
- **Database:** `supabase/total-guitar.sql` (schema versione 2; da eseguire una volta, poi si può rilanciare senza perdere
  nulla). Tabelle `totalguitar_path`, `_esercizi`, `_path_esercizi`, `_task`, `_sessioni`, `_esecuzioni`. Se trova le
  tabelle della versione 1 (obiettivi, sottobiettivi) le cancella. Senza, la scheda Percorsi spiega come prepararlo.
- **Percorsi (versione 1.3):** Path → Esercizi → Task. Un esercizio può stare in più Path; ha priorità, durata, stato
  (attivo/completato), progresso a mano, collegamenti (`collegamenti` jsonb: drill di Guitar Trainer con preset, tab
  della Libreria, url) e metronomo; i task sono una checklist. Si definiscono ad albero (`js/views/percorsi.js`,
  `path.js`, `esercizio.js`) o da testo (`js/outline.js`, `js/views/testo.js`: `#` Path, `##` esercizio, `-` task).
- **Progresso** (`js/progress.js`): media di drill collegati, task fatti e voto delle tab collegate; senza fonti, quello a mano.
- **Oggi e sessione:** `js/engine.js` sceglie gli esercizi dei Path attivi (priorità × attesa × lacuna × caso, durata
  media, massimo un esercizio nuovo se c'è altro). La sessione in corso è in `js/session.js`: resta nel browser
  (localStorage `totalguitar.sessione.v2`) e ogni passo va su Supabase. Nella sessione si vedono note, link, task
  (si spuntano subito), tablature (visualizzatore di TabShelf), metronomo e drill di Guitar Trainer (girano nella pagina).
- **Indirizzi:** quelli di Guitar Trainer (`#/`, `#/es/<esercizio>`, `#/progressi`, `#/impostazioni`…), quelli di TabShelf
  (`#/visualizza`, `#/carica`, `#/da-classificare`, `#/libreria`, `#/tag`, `#/cestino`; `#/lib` apre la Libreria,
  `#/libreria-impostazioni` le sue impostazioni) e quelli propri (`#/oggi`, `#/sessione`, `#/catalogo`, `#/percorsi`, `#/percorsi/testo`, `#/path/…`, `#/ex/…`, `#/tg-database`).
- **Codice proprio:** `app.js` (navigazione), `js/libreria.js`, `js/data.js` (dati su Supabase), `js/outline.js`,
  `js/presets.js`, `js/engine.js`, `js/progress.js` (logica pura, con test in `test/`, es. `node apps/total-guitar/test/engine.test.mjs`),
  `js/session.js`, `js/views/`.
- **Accesso:** quello unico della home (`Toolbox.getClient()`); backup globale: `assets/js/backup/adapters/total-guitar.js`
  (unisce, non cancella).
- **Stili:** `trainer.css` e `libreria.css` sono **generati** da `tools/build-css.mjs` a partire dai
  due sorgenti in `tools/sorgenti/` (le classi con lo stesso nome valgono solo nella loro sezione, grazie a `@scope`).
  **Dopo ogni modifica a `apps/total-guitar/tools/sorgenti/trainer.css` o `apps/total-guitar/tools/sorgenti/tabshelf.css` va rilanciato lo script**
  (istruzioni in testa al file). Le regole proprie sono in `styles.css`.
