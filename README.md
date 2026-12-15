# Toolbox Alessandro

Web app statica (PWA installabile) che raccoglie:

- **Diario degli Audiolibri** — `apps/audiolibri/`
- **Libreria** — `apps/libreria/` (tutti gli audiolibri di Notion da sfogliare per copertina, pensata per il telefono; dati e copertine da Supabase. Vedi «Libreria» più sotto)
- **Citazioni in Immagine** — `apps/citazioni/` (importa le evidenziazioni dal Kobo collegato al PC e le tiene nell'archivio online `citazioni` su Supabase; accetta ancora CSV e Excel .xlsx, template in `apps/citazioni/template-citazioni.xlsx`. Vedi «Citazioni: Kobo e archivio»)
- **Postcard audiolibri** — `apps/postcard-audiolibri/` (all'apertura legge da Supabase l'archivio audiolibri copiato da Notion e mostra l'ultimo ascolto; il CSV manuale resta possibile)
- **GymLog** — `apps/gymlog/` (registro degli allenamenti in palestra, pensato per il telefono; dati su Supabase. Vedi «GymLog» più sotto)
- **NextMeal** — `apps/nextmeal/` (cosa mangiare al prossimo pasto: catalogo dei cibi, pasti registrati a porzioni, piano dei prossimi 3 pasti; dati su Supabase. Vedi «NextMeal» più sotto)
- **FilmShelf** — `apps/filmshelf/` (film visti e watchlist con ricerca su TMDB, pensato per il telefono; dati su Supabase. Vedi «FilmShelf» più sotto)
- **Total Guitar** — `apps/total-guitar/` (tutta la chitarra in un'app: routine di esercizi, percorsi, libreria di tablature ex TabShelf, esercizi interattivi ex Guitar Trainer, progressi; dati su Supabase. Vedi «Total Guitar» più sotto). I vecchi indirizzi `apps/tabshelf/`, `apps/guitar-trainer/` e `apps/music-theory/` portano qui.
- `apps/tablature/` — contiene solo il reindirizzamento a TabShelf della vecchia *Guitar Tab Library* (vedi «Vecchia Guitar Tab Library»)

Nessun build step e nessun framework: HTML, CSS e JavaScript (moduli ES) con percorsi relativi.
Gli strumenti elaborano i file nel browser. I dati online (TabShelf e archivio audiolibri sincronizzato da Notion) stanno nel progetto Supabase personale e si vedono solo dopo il login.

## Accesso (login unico)
- Il login con email e password si fa **una sola volta nella home**; poi tutte le app si aprono senza altre richieste. Se si apre un'app direttamente senza sessione, si viene rimandati alla home e poi riportati all'app.
- Gli utenti sono quelli del progetto Supabase (gli stessi di TabShelf): non si creano account in più. Le nuove registrazioni vanno tenute disattivate.
- `assets/js/toolbox-auth.js` gestisce client e sessione (stessi nomi di memoria di TabShelf, `tabshelf.config` e `tabshelf.auth`); `assets/js/toolbox-guard.js` è il controllo d'ingresso delle singole app.
- URL del progetto e chiave **pubblica** (mai la secret/service_role) si possono scrivere in `assets/js/toolbox-config.js`; se restano vuoti li chiede la schermata di accesso, una volta per dispositivo.
- Il login protegge la navigazione; la protezione vera dei dati è RLS su Supabase (nessun dato sta in questa repo pubblica).

## Archivio audiolibri nel cloud
Ogni notte alle 03:00 la repo privata `dashboard-audiolibri-automation` copia il database Notion nella tabella Supabase `audiolibri`. La Libreria (`apps/libreria/dati.js`), il Diario degli Audiolibri (`apps/audiolibri/cloud.js`) e la Postcard (`apps/postcard-audiolibri/cloud.js`) la leggono all'apertura e usa la stessa importazione del CSV. Se il cloud non risponde restano i dati ricordati nel browser, e il caricamento manuale del CSV funziona sempre.
Preparazione del database: `supabase/audiolibri.sql` (una volta sola, nel SQL Editor di Supabase).

## Pubblicazione su GitHub Pages
1. Carica il contenuto di questa cartella nella root del repository (es. `toolkit`).
2. Settings → Pages → Source: *Deploy from a branch* → branch `main`, cartella `/ (root)`.
3. Apri `https://<utente>.github.io/toolkit/`.

Tutti i percorsi sono relativi: il sito funziona sia nella root del dominio sia in una sottocartella.

## Memoria dei dati
- Diario: l'ultimo CSV caricato viene ricordato in questo browser (opzione «Memorizza il CSV in questo browser», attiva di default, disattivabile dalle Impostazioni del Diario). Un nuovo CSV sostituisce il precedente.
- Citazioni: ricorda nel browser impostazioni, template e copertine; le citazioni stanno nell'archivio online (tabella `citazioni`), oppure si caricano da file a ogni sessione.

## Citazioni: Kobo e archivio
- Preparazione (una volta sola): eseguire `supabase/citazioni.sql` nel SQL Editor di Supabase.
- «Importa dal Kobo» legge nel browser il file `.kobo/KoboReader.sqlite` del Kobo collegato via cavo (libreria sql.js da jsDelivr). Prende le evidenziazioni con testo, esclude note e segnalibri, toglie solo spazi iniziali e finali, scarta i doppioni dello stesso libro (testo uguale o contenuto in uno più lungo) e aggiunge all'archivio solo quelle nuove (`chiave` = libro + testo originale).
- Con Chrome ed Edge la cartella del Kobo viene ricordata; negli altri browser si sceglie a mano il file `KoboReader.sqlite`.
- Scaricare o copiare un'immagine segna la citazione come creata; la casella «Immagine già creata» nell'editor la rimette da creare. Le modifiche al testo, le citazioni aggiunte e quelle eliminate si salvano nell'archivio.
- Il numero nel nome dei file segue l'ordine di creazione (`num_file`): alla prima creazione la citazione prende l'ultimo numero usato + 1, mai meno di 105 (regola del 14/12/2026: «La gente si contorce per il terrore…» di *Un mondo altrove* è la 104), e lo tiene anche se ricreata. Le citazioni create prima, senza `num_file`, usano il `numero` dell'archivio.
- Un CSV caricato a mano resta solo nel browser finché non si preme «Salva questo file nell'archivio online».

## Backup e ripristino globale
Nella home, sezione «Backup e ripristino»: **Esporta tutto** crea un unico file `toolbox-backup-AAAA-MM-GG.zip`, **Ripristina…** lo rilegge.

Contenuto dello zip (si sceglie quali strumenti includere):
```
manifest.json         indice (data, versione, un elemento per strumento)
LEGGIMI.txt
gymlog/gymlog.json    stesso formato del backup di GymLog (usabile anche da «Altro → Backup»)
nextmeal/nextmeal.json   stesso formato del backup di NextMeal (usabile anche da «Impostazioni → Backup»)
filmshelf/filmshelf.json   film e tag (la chiave TMDB NON è inclusa)
tabshelf/             tabshelf.json + documenti/ + miniature/ (il cestino non è incluso)
guitar-trainer/guitar-trainer.json   sessioni degli esercizi, flashcard, impostazioni
audiolibri/, citazioni/, postcard-audiolibri/   impostazioni e template salvati nel browser (+ copertine)
```
Come si comporta il ripristino:
- **GymLog**: sostituisce tutto, in un'unica operazione (se si interrompe non cambia niente).
- **NextMeal**: sostituisce catalogo, pasti tipo, pasti registrati, profilo e frequenze in un'unica operazione (`nm_restore`). Il peso corporeo è quello di GymLog e torna con GymLog.
- **Guitar Trainer**: *integra* come la sincronizzazione dell'app: aggiunge le sessioni che mancano; impostazioni e flashcard cambiano solo se nel backup sono più recenti. Non cancella nulla. (Nei backup fatti prima, la parte di Music Theory viene indicata come «non supportata»: quei dati non esistono più.)
- **FilmShelf** e **TabShelf**: *integrano*, non cancellano e non modificano nulla di ciò che c'è già (film con lo stesso id o id TMDB, categorie/tag con lo stesso nome, tablature con lo stesso id vengono riusati). TabShelf controlla prima lo spazio disponibile (1 GB), carica i file e solo dopo registra la scheda; se qualcosa va storto toglie i file appena caricati. Se si interrompe basta ripetere lo stesso ripristino: riparte dalle tablature che mancano. Ciò che è nel cestino non viene ripristinato.
- **Diario, Citazioni, Postcard**: sostituiscono le impostazioni di *questo browser* (il CSV del Diario non è incluso: arriva ogni notte da Notion).
- Prima di sostituire qualcosa (GymLog, NextMeal, impostazioni) la home scarica una copia di sicurezza `toolbox-prima-del-ripristino-AAAA-MM-GG.zip`; senza quella il ripristino non parte.
- Da PC (Chrome/Edge) lo zip viene scritto direttamente su disco; da telefono TabShelf è proposto disattivato perché i file occupano memoria.

Codice: `assets/js/backup/` (`core.js`, `util.js`, `home-backup.js`, un adattatore per strumento in `adapters/`), stile in `assets/css/backup.css`. Gli adattatori non importano codice delle app (solo le loro costanti `config.js`): **se si aggiunge una tabella a GymLog o FilmShelf va aggiunta anche nel loro adattatore**. Per includere un nuovo strumento: crea un adattatore (modello: `adapters/gymlog.js`) con lo stesso `id` di `apps.js` e aggiungilo a `adapters/index.js`.

## Versioni e registro delle versioni
- Ogni strumento ha una versione (campo `version` in `assets/js/apps.js`), mostrata sulla sua card nella homepage.
- **Regola: ogni aggiornamento di uno strumento deve incrementare la sua versione** (`1.0` → `1.1` per
  modifiche piccole, → `2.0` per cambiamenti grandi) **e aggiungere una riga in cima a `CHANGELOG`**, sempre in
  `assets/js/apps.js` (data, id dello strumento, versione, descrizione brevissima). Le modifiche alla homepage
  stessa usano l'id `toolbox`.
- In fondo alla homepage, «Registro delle versioni» mostra questo storico.
- TabShelf ha la sua versione anche in `apps/total-guitar/js/tabshelf/config.js` (`APP_VERSION`, visibile nelle Impostazioni
  e nei backup): va tenuta uguale a quella di `apps.js`.

## Identità visiva (regole comuni a tutti gli strumenti)
Tutta la Toolbox usa lo stile **«Ciottolo»**: superfici morbide senza bordi, angoli ampi, colore della categoria come velatura e un solo font (Atkinson Hyperlegible Next). Da un'app all'altra cambia solo il colore della categoria.

**Le regole complete sono in [`docs/IDENTITA-VISIVA.md`](docs/IDENTITA-VISIVA.md)** (colori con i contrasti verificati, caratteri, misure, struttura delle schermate, componenti pronti `.tk-*` e checklist): vanno seguite per ogni nuovo strumento.

In breve:
- **Tema:** chiaro di base; lo scuro si attiva con il pulsante luna/sole presente in home e in ogni strumento. La scelta vale per tutta la Toolbox in quel browser (chiave `toolbox.theme`).
- **File comuni:** `assets/css/toolkit.css` (variabili `--tk-*`, colori per categoria, componenti `.tk-*`), `assets/css/app-nav.css` (link «Toolbox») e `assets/js/toolkit-theme.js` (applica il tema subito, gestisce ogni `<button data-tk-theme>`, avvisa le app con l'evento `toolkit:theme`).
- **Colori delle categorie:** quelli di `assets/js/apps.js` (`color`, `text`, `dark`) devono coincidere con quelli di `toolkit.css` e della guida.

## Libreria

Sfoglia tutto il database Notion degli audiolibri (non solo gli ascoltati). Libri e copertine sono in sola lettura; su Supabase scrive solo i preferiti.

- **Preparazione (una volta sola):** eseguire `supabase/libreria.sql` nel SQL Editor di Supabase. Crea la tabella `audiolibri_copertine`
  e lo spazio file privato `copertine-audiolibri` (leggibili solo dopo il login); non tocca la tabella `audiolibri`.
- **Copertine:** i link ai file di Notion scadono dopo un'ora e gli originali sono grandi. Perciò `sync_covers.py` della repo privata
  `dashboard-audiolibri-automation`, dopo la copia dei dati, salva due versioni WebP (`mini/` 240 px, `media/` 720 px) delle sole copertine
  nuove o cambiate e ne calcola il colore principale. Il nome del file contiene l'impronta dell'originale: copertina nuova = file nuovo.
- **Viste:** Sfoglia (carosello), Griglia, Elenco, Scaffali (per serie, anno o genere). Ultima vista, raggruppamento e ordine ricordati in
  `localStorage` (`libreria.*`).
- **Filtri:** solo i 18 campi del database Notion, elencati in `CAMPI` di `app.js`. Dentro un campo vale uno qualsiasi dei valori scelti;
  tra campi diversi devono valere tutti. «Vuoto» = campo vuoto in Notion (o «/»). Toccando autore, narratore, genere ecc. nella scheda si filtra per quel valore.
- **Preferiti:** filtri e «Ordina per» (non la ricerca) salvati con un nome dal pulsante in fondo al pannello Filtri; nella riga in alto
  compaiono i preferiti con il numero di titoli: un tocco lo richiama, un altro lo toglie e
  rimette l'ordine abituale. Stanno in `localStorage` (`libreria.preferiti`) e,
  dopo aver eseguito una volta `supabase/libreria-preferiti.sql`, anche nella tabella `libreria_preferiti`, così sono uguali su ogni dispositivo.
  Senza quella tabella l'app funziona lo stesso, ma i preferiti restano sul dispositivo.
- **Velocità:** `dati.js` tiene sul telefono (IndexedDB `libreria`) l'ultima copia dei libri e le copertine: l'app si apre da lì, anche senza
  rete, e intanto con due richieste minuscole controlla se c'è qualcosa di nuovo. Nel carosello esistono solo le copertine vicine a quella
  centrale e l'inclinazione è un'animazione CSS legata allo scorrimento (`animation-timeline`); dove manca si usa lo stesso calcolo in JavaScript.
- **PWA:** `service-worker.js` mostra prima la copia dei file e scarica la nuova versione per l'apertura successiva. **`CACHE_VERSION` va
  incrementata a ogni modifica dell'app**; se cambiano i file va aggiornato anche l'elenco `CORE`.
- **Backup:** non è nel backup globale: libri e copertine si ricreano da Notion, i preferiti stanno su Supabase.

## Aggiungere un nuovo strumento
1. Crea `apps/<id>/index.html`.
2. Aggiungi una voce in `assets/js/apps.js` (id, title, description, url, icon, tags, version `"1.0"`) e una riga in `CHANGELOG`.
3. Per richiedere l'accesso dalla home, nell'`<head>` aggiungi `<script src="../../assets/js/toolbox-guard.js"></script>`. Se lo strumento ha dati online: crea la tabella in `supabase/<nome>.sql` con RLS attiva, nessun permesso ad `anon` e una policy per `authenticated`; nel frontend usa `await Toolbox.getClient()` (`assets/js/toolbox-auth.js`).
4. Stile comune: segui la checklist di [`docs/IDENTITA-VISIVA.md`](docs/IDENTITA-VISIVA.md) (categoria su `<html data-cat>`, file comuni nell'`<head>`, `.home-link` e pulsante tema nell'header, solo variabili `--tk-*` e componenti `.tk-*`, prova in chiaro e in scuro). Includi anche manifest e icone.

## Total Guitar

Un'unica app per la chitarra (`apps/total-guitar/`) che riunisce TabShelf, Guitar Trainer e, nelle prossime fasi,
la routine di esercizi automatica. Progetto completo e fasi: [`docs/TOTAL-GUITAR.md`](docs/TOTAL-GUITAR.md).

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
- **Stili:** `trainer.css` e `libreria.css` sono **generati** da `tools/build-css.mjs` a partire dagli `styles.css`
  delle due app (le classi con lo stesso nome valgono solo nella loro sezione, grazie a `@scope`).
  **Dopo ogni modifica a `apps/total-guitar/tools/sorgenti/trainer.css` o `apps/total-guitar/tools/sorgenti/tabshelf.css` va rilanciato lo script**
  (istruzioni in testa al file). Le regole proprie sono in `styles.css`.

## TabShelf

> **Dalla versione 1.6 di Total Guitar** TabShelf non è più un'app a parte: le sue schermate sono la **Libreria** di
> Total Guitar e il suo codice è in `apps/total-guitar/js/tabshelf/` (stili sorgente in
> `apps/total-guitar/tools/sorgenti/tabshelf.css`, database in `supabase/tabshelf.sql`). In `apps/tabshelf/` restano solo
> il reindirizzamento (`index.html`) e il service worker che si disattiva. Le note qui sotto descrivono funzioni, dati e
> regole, che non sono cambiati; i dispositivi nuovi si collegano dalla home della Toolbox (login unico).

Libreria di tablature (JPG, PNG, PDF) con tag organizzati in categorie.

- **Gestione** (pensata per il PC): caricamento multiplo con trascinamento, anteprima, rotazione e ritaglio,
  compressione delle immagini nel browser (lato lungo max 2200 px, WebP qualità ~0,85; se il risultato è più
  grande dell'originale resta l'originale), miniature WebP da 400 px (anche per i PDF, prima pagina),
  coda con avanzamento e «Riprova»; «Da classificare»; libreria con ricerca, filtri e azioni in blocco;
  scheda documento; categorie e tag (ordine manuale, colori, unione); cestino.
- **Visualizzazione** (pensata per il tablet): filtri a chip (1 tocco includi, 2 escludi, 3 neutro;
  OR nella stessa categoria, AND tra categorie), stato, voto minimo, ricerca, ordinamenti (anche casuale
  con «Mischia»), raccolte preferite, schermo intero con swipe, zoom, PDF a pagine verticali e schermo
  sempre acceso.

### Sicurezza

- Il repository è **pubblico**: non contiene e non deve contenere URL, chiavi, password o email di Supabase
  (negli esempi si usano solo segnaposto come `https://<id-progetto>.supabase.co`).
- L'app usa solo la chiave **pubblica** (publishable `sb_publishable_…` o, nei progetti vecchi, `anon`).
  La chiave segreta (`sb_secret_…` o `service_role`) non va **mai** usata: l'app la rifiuta.
- I dati sono protetti dalle regole RLS del database (ognuno vede solo le proprie righe) e dalle regole
  del bucket privato `tabshelf` (ognuno accede solo alla cartella `<user_id>/`). Il ruolo `anon`
  (chi non ha fatto login) non ha accesso a nessuna tabella; può solo chiamare `tabshelf_ping()`,
  che non legge né scrive dati (serve al workflow keepalive).
- Login con email e password (Supabase Auth); un solo utente, registrazione disattivata.
- I file si leggono solo tramite URL firmati temporanei (1 ora, rinnovati automaticamente).
- La pagina ha `noindex, nofollow` e non invia il referrer ad altri siti.

### Preparazione di Supabase (una volta sola)

1. Su [supabase.com](https://supabase.com) creare un account gratuito e un nuovo progetto (regione UE).
   Annotare la password del database. Nella sezione *Security*: lasciare attivo *Enable Data API*;
   *Automatically expose new tables* può restare disattivato (i permessi li dà `setup.sql`).
2. **Authentication → Sign In / Providers**: disattivare *Allow new users to sign up* e salvare.
   **Authentication → Users → Add user → Create new user**: email e password, con *Auto Confirm User* attivo.
3. **SQL Editor**: incollare tutto `supabase/tabshelf.sql` ed eseguirlo (*Run*). È rilanciabile
   senza errori e senza perdere dati. Alla fine deve comparire la riga `tabshelf | false | 52428800`
   (bucket privato).
4. Copiare il **Project URL** (Project Settings → Data API; se mostra `…/rest/v1/` l'app lo toglie da sola)
   e la **chiave pubblica** (Project Settings → API Keys → *Publishable key*). I nomi nel pannello di
   Supabase possono cambiare nel tempo.

**Aggiornamenti dello schema:** quando `setup.sql` cambia (la versione è in `tabshelf_schema_version()` e in
`SCHEMA_VERSION` di `apps/total-guitar/js/tabshelf/config.js`), l'app mostra «Database da preparare»: basta rieseguire
il file nel SQL Editor.

### Collegare un dispositivo

- **Primo dispositivo:** aprire `apps/tabshelf/index.html`; nella schermata «Collega TabShelf» incollare
  Project URL e chiave pubblica, poi accedere con email e password. I dati di collegamento restano solo
  in quel browser (localStorage).
- **Altri dispositivi:** in TabShelf → Impostazioni → «Collega un altro dispositivo» c'è un link (con
  pulsante Copia) e un QR code. Il link ha la forma
  `…/apps/tabshelf/index.html#cfg=<base64url di {"url": "...", "key": "..."}>`: la parte dopo `#` non viene
  mai inviata al server; l'app la legge, la salva e la cancella subito dall'indirizzo. Contiene i dati di
  connessione ma **non la password**: condividerlo solo con i propri dispositivi.
- Impostazioni → «Scollega questo dispositivo» cancella dal browser collegamento, sessione e miniature salvate.

### File e cache

- `apps/total-guitar/js/tabshelf/config.js`: tutte le impostazioni (soglie di spazio, dimensioni delle immagini,
  versioni delle librerie). Le librerie arrivano da jsDelivr con versione bloccata: supabase-js 2.119.0,
  PDF.js 6.5.438, jszip 3.10.2, qrcode-generator 2.0.4 (supabase-js anche in `index.html`).
- `apps/total-guitar/js/tabshelf/storage.js`: unico punto di accesso ai file (URL firmati, cache delle miniature).
- **Service worker** (oggi quello di Total Guitar, `apps/total-guitar/service-worker.js`; la descrizione che segue è quella del vecchio service worker di TabShelf): gestiva solo i file dell'app e le librerie
  jsDelivr, mai i dati o i file di Supabase. I file dell'app vengono presi prima dalla rete (gli
  aggiornamenti si vedono subito), la cache serve solo senza connessione. Le cache hanno prefisso
  `tabshelf-app-`. **`CACHE_VERSION`**: incrementarla (es. `tabshelf-app-v5` → `tabshelf-app-v6`) quando si
  aggiungono, rinominano o tolgono file dell'app, aggiornando anche l'elenco `CORE`; all'attivazione le
  vecchie cache `tabshelf-app-*` vengono cancellate.
- Le miniature sono salvate nel browser (Cache API, cache `tabshelf-thumbs-v1`, chiave = percorso del file).

### Spazio e avvisi

Lo spazio occupato (somma di `file_size` e `thumb_size`) è sempre visibile nel Cestino e nelle Impostazioni.
Un banner avvisa quando i documenti nel cestino superano **100 MB** o il totale supera l'**80% di 1 GB**
(soglie in `SPACE` di `js/config.js`). Il cestino non si svuota mai da solo.

### Formato del backup

Impostazioni → «Crea backup» (consigliato dal PC) crea `tabshelf-backup-AAAA-MM-GG.zip`, escluso il cestino:

```
documenti/<titolo, o nome originale senza estensione> - <primi 8 caratteri dell'id>.<estensione>
tabshelf-dati.json
documenti.csv
FILE-MANCANTI.txt     (solo se qualche file non è stato scaricato)
```

`tabshelf-dati.json`:

```json
{
  "app": "TabShelf",
  "app_version": "1.0",
  "schema_version": 2,
  "exported_at": "2026-01-31T10:00:00.000Z",
  "categories":    [{ "id": "…", "name": "Genere", "sort_order": 10, "created_at": "…" }],
  "tags":          [{ "id": "…", "category_id": "…", "name": "Blues", "color": "#2c7fb8", "sort_order": 10, "created_at": "…" }],
  "documents":     [{ "id": "…", "title": "…", "artist": "…", "notes": "…", "original_name": "foto.jpg",
                      "file_type": "image", "file_size": 123456, "status": "da_fare", "mastery": 4,
                      "created_at": "…", "file": "documenti/… - 1a2b3c4d.webp" }],
  "document_tags": [{ "document_id": "…", "tag_id": "…" }],
  "collections":   [{ "id": "…", "name": "…", "created_at": "…",
                      "filter": { "include": ["<tag_id>"], "exclude": [], "status": ["in_corso"], "minMastery": 0, "sort": "title" } }]
}
```

- `status`: `da_fare` | `in_corso` | `completo`; `mastery`: 1–5 oppure `null`; `file_type`: `image` | `pdf`.
- `file` è il percorso del documento dentro lo zip; gli id sono quelli del database.
- `sort` delle raccolte: `title` | `newest` | `oldest` | `random`.
- `documenti.csv`: separatore `;`, UTF-8 con BOM (si apre direttamente in Excel in italiano); colonne
  Titolo, Artista, Tag (`Categoria: tag` separati da ` | `), Stato, Voto, Note, Nome file originale, Tipo,
  Dimensione (KB), Data di caricamento, File nel backup, ID.

Il **ripristino dal backup .zip di TabShelf** (quello di Impostazioni → «Crea backup») non è disponibile nell'app; il ripristino di TabShelf si fa dal backup globale della home (vedi «Backup e ripristino globale»), che ha un formato proprio.

### Limiti del piano gratuito di Supabase

- 500 MB di database, **1 GB di file**, 5 GB di traffico al mese, file singolo max 50 MB.
- Il progetto va **in pausa dopo 7 giorni senza attività** (si riattiva dal pannello di Supabase).
  Per evitarlo c'è il workflow `.github/workflows/supabase-keepalive.yml`: ogni 3 giorni (e a mano dalla
  scheda *Actions*) chiama `tabshelf_ping`. Richiede i secrets del repository `SUPABASE_URL` e
  `SUPABASE_ANON_KEY` (chiave **pubblica**); se mancano termina senza errore.
- **Attenzione:** GitHub disattiva i workflow programmati dopo **60 giorni senza attività** nel repository
  (nessun commit): in quel caso riattivarlo dalla scheda *Actions*.

### Vecchia Guitar Tab Library

`apps/tablature/` contiene solo `index.html`, che reindirizza a `../tabshelf/index.html` (vecchi segnalibri),
e un `service-worker.js` che sostituisce il vecchio service worker cache-first: si attiva subito, cancella
le cache con prefisso `gtl-`, si deregistra e ricarica le schede aperte. I vecchi dati rimasti in IndexedDB
non vengono toccati né importati.

## GymLog

Registro degli allenamenti in palestra (sezione Benessere), pensato prima per il telefono.
Stile comune della Toolbox (vedi «Stile e tema»), accento della categoria Benessere; tema chiaro o scuro dal pulsante in alto a destra.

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
- **Cosa allenare oggi:** l'allenamento che segue, nell'ordine della lista, l'ultimo completato (ciclico);
  le attività non contano.
- **Timer di riposo:** pulsante sempre visibile; il tempo si calcola dall'orario di fine salvato sul telefono
  (`localStorage`, chiave `gymlog.timer`), quindi resta esatto anche se la pagina va in pausa. Preset in
  `gym_settings.timer_presets` (secondi). Nessun suono né vibrazione.
- **Schermo sempre acceso:** Screen Wake Lock API (`js/wakelock.js`) mentre un allenamento o il timer sono aperti.
- **Misure corporee** (Altro → Misure corporee, tabella `gym_measurements`, una riga per giorno): peso in kg e
  circonferenze in cm del lato destro (vita, spalle, petto, bicipite, coscia, polpaccio), tutti i campi facoltativi.
  Il form ha una sagoma SVG con i punti di misura e una «i» per ciascuno con le istruzioni; un solo grafico a linea
  (il peso è la media settimanale), storico modificabile. Promemoria in Oggi e in Altro se il peso manca da più di
  15 giorni o le circonferenze da più di 30 (`MEASURE_REMIND` in `config.js`). Incluse in backup JSON e CSV; il ripristino
  di un backup senza misure (fatto prima della v1.5) non le tocca.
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
  - Avviso in Oggi e in Altro se l'ultimo backup ha più di 30 giorni o non è mai stato fatto (e ci sono dati).
- `APP_VERSION` in `apps/gymlog/js/config.js` va tenuta uguale alla versione di `gymlog` in `assets/js/apps.js`.

## NextMeal

Suggerisce cosa mangiare nei prossimi pasti (sezione Benessere), pensato prima per il telefono.
Si registra a porzioni (piccola, normale, abbondante), mai a grammi; l'app stima calorie e macronutrienti
e propone i prossimi 3 pranzi o cene scegliendo **solo tra i cibi del catalogo**.

- **Database:** `supabase/nextmeal.sql` (una volta sola nel SQL Editor; rilanciabile senza perdere dati).
  Tabelle con prefisso `nm_` (`nm_foods`, `nm_templates`, `nm_meals`, `nm_settings`), RLS attiva, nessun accesso
  per `anon`. Versione dello schema in `nm_schema_version()` e in `SCHEMA_VERSION` di `apps/nextmeal/js/config.js`
  (attuale: 1): se il database è più vecchio l'app mostra «Database da aggiornare».
- **Accesso:** login unico della Toolbox (`Toolbox.getClient()`), nessun dato di collegamento duplicato.
- **Catalogo:** ogni cibo ha categoria e valori di una porzione normale (kcal, proteine, carboidrati, grassi;
  facoltativi grammi e valori per 100 g, con cui i valori si ricalcolano cambiando i grammi). Tre modi per aggiungerlo:
  - *Cibi comuni*: tabella di circa 200 cibi in `js/data/generic-foods.js` (valori indicativi per 100 g dalle tabelle
    di composizione CREA, integrate con USDA; porzioni standard delle linee guida italiane). Ricerca immediata, nessun servizio esterno.
    L'`id` di ogni riga non va mai cambiato (è salvato in `nm_foods.source_ref`).
  - *Prodotto di marca*: Open Food Facts (gratuito, senza chiave, licenza ODbL), `js/off.js`. Ricerca per nome su
    search.openfoodfacts.org con ripiego su `cgi/search.pl`, solo premendo «Cerca» (limite del servizio: 10 ricerche al minuto);
    codice a barre su `/api/v2/product/<codice>.json`. La categoria viene indovinata dal nome e si può cambiare.
  - *Codice a barre*: `js/scanner.js` usa `BarcodeDetector` del browser; dove manca (iPhone) carica
    `barcode-detector@3.2.5` (ZXing in WebAssembly, MIT) da jsDelivr. Il codice si può sempre scrivere a mano.
  - *A mano*, anche copiando i valori da un cibo comune. Al primo avvio l'app inserisce i pasti fuori casa
    (Pizza, Ristorante, Mensa, Pasto libero) con valori stimati e modificabili.
  - Archivio: un cibo archiviato non compare più nei suggerimenti; si ripristina o si elimina dall'archivio.
- **Pasti registrati** (`nm_meals`): ogni voce conserva nome, categoria, porzione e valori del momento, così lo storico non
  cambia se poi si modifica il cibo. A pranzo e cena c'è in automatico un cucchiaio d'olio (`OIL` in `config.js`, 90 kcal),
  disattivabile pasto per pasto; non c'è nei pasti con un pasto fuori casa.
- **Fabbisogno:** Mifflin-St Jeor con sesso, anno di nascita e altezza (Impostazioni) e peso, × livello di attività
  (predefinito 1,375). Obiettivi: mantenimento (calorie = fabbisogno, proteine 1,6 g/kg), perdita di peso (−15%, 2,0 g/kg),
  massa (+10%, 1,8 g/kg); grassi al 28% delle calorie, carboidrati il resto. Profilo, altezza e anno di nascita stanno solo
  nel database, mai nella repo.
- **Peso:** è quello di GymLog (ultima riga con peso di `gym_measurements`); salvarlo da NextMeal scrive la riga di oggi
  di GymLog. Se GymLog non è preparato, il peso va in `nm_settings.weight_kg`.
- **Piano** (`js/engine/planner.js`, funzione pura): prossimi 3 pranzi o cene non registrati (oggi il pranzo si salta dopo le 16,
  la cena dopo le 22). Per ogni pasto:
  1. fonte proteica: categoria scelta con le frequenze settimanali (ultimi 7 giorni, pasti già pianificati compresi):
     prima quelle sotto il minimo, mai oltre il massimo se c'è altro, mai la stessa del pasto prima; dentro la categoria
     il cibo non mangiato da più tempo;
  2. carboidrato e verdura a rotazione (diversi dal pasto prima); frutta se nella giornata non si è arrivati al minimo;
  3. porzioni di proteina e carboidrato scelte per avvicinare calorie e proteine a quanto manca alla giornata, diviso tra
     i pranzi/cene ancora da fare, tenendo da parte la quota di colazione (20%) e spuntino (10%) se non registrati.
     Se ieri pranzo e cena erano registrati e si è andati oltre (o sotto) del 10%, oggi si corregge di metà della
     differenza, al massimo il 10%.
  Le scelte manuali («Proponi un altro», «Scegli dal catalogo», porzione, «Prova qualcosa di nuovo», «Cambia pasto»)
  stanno solo nel telefono (`localStorage`, chiave `nextmeal.overrides`) e si cancellano da sole il giorno dopo o
  quando il pasto viene registrato. «Prova qualcosa di nuovo» propone cibi della tabella generica non presenti nel catalogo.
- **Frequenze settimanali** (Impostazioni → Frequenze, `nm_settings.freq` e `fruit`): predefinite pesce, carne bianca e
  legumi 2–3, uova e formaggi 1–2, carne rossa e salumi al massimo 1 su 14 pranzi e cene; frutta 2–3 al giorno.
- **Diario:** calendario (punto per pasto, colorato rispetto all'obiettivo), elenco delle giornate e vista settimanale
  (`js/engine/stats.js`): fonti proteiche rispetto alle frequenze, pasti con verdura, frutta e calorie medie sui giorni
  con pranzo e cena registrati.
- **Backup** (Impostazioni → Backup, `js/backup.js`): JSON `{ app: 'nextmeal', format: 1, … data: { foods, templates, meals, settings } }`;
  il ripristino chiama `nm_restore(payload)` in un'unica transazione, dopo una copia di sicurezza dei dati attuali.
  Avviso in Oggi e nel Diario se l'ultimo backup ha più di 30 giorni (se non è mai stato fatto, dopo la prima settimana di pasti registrati). Incluso anche nel backup globale della home.
- **Installazione (PWA):** `manifest.json` + `service-worker.js` (cache `nextmeal-app-*`, prima la rete; non tocca mai
  Supabase né Open Food Facts). **`CACHE_VERSION`** va incrementata quando si aggiungono, rinominano o tolgono file.
- **Test:** `node --test apps/nextmeal/test/*.test.mjs` (tabella dei cibi, fabbisogno, piano, vista settimanale);
  li esegue anche l'Action «NextMeal — test» a ogni pull request che tocca l'app.
- `APP_VERSION` in `apps/nextmeal/js/config.js` va tenuta uguale alla versione di `nextmeal` in `assets/js/apps.js`.

## FilmShelf

Database personale dei film visti e della watchlist (sezione Film), pensato prima per il telefono.
Stile comune della Toolbox (vedi «Stile e tema»), accento della categoria Film; tema chiaro o scuro dal pulsante in alto a destra. Stessa struttura di GymLog.

- **Database:** `supabase/filmshelf.sql` (una volta sola nel SQL Editor; rilanciabile senza perdere dati).
  Tabelle con prefisso `filmshelf_`, RLS attiva (ognuno vede solo le proprie righe), nessun accesso per `anon`.
  - `filmshelf_film`: una riga per film (una sola visione: se lo si rivede si aggiornano data e voto).
    `tmdb_id` unico per utente; `stato` `visto` | `watchlist`; `voto` 1–10 a passi di 0,5; `luoghi` = i **tag**
    (nell'app si chiamano «tag»; liberi, nessun vincolo: all'inizio `Cinema`, `The Space Pass`, `Casa`); `aggiornato_il` si aggiorna da solo.
  - `filmshelf_impostazioni`: la chiave TMDB e `tag_elenco` (elenco dei tag disponibili; null = i tre di partenza), una riga per utente. I tag si creano col «+» nel modulo Visto (`js/tags.js`).
  - Versione dello schema in `filmshelf_schema_version()` e in `SCHEMA_VERSION` di `apps/filmshelf/js/config.js` (attuale: 2).
- **Chiave TMDB:** non è mai nel codice. La prima volta l'app la chiede (Aggiungi o Altro), la prova su TMDB e la
  salva in `filmshelf_impostazioni`; dopo il login la legge e chiama TMDB direttamente dal browser.
  Vanno bene sia la «Chiave API» (32 caratteri, inviata come `api_key`) sia il «Token di accesso in lettura»
  (`eyJ…`, inviato come `Authorization: Bearer`).
- **TMDB** (`js/tmdb.js`): lingua `it-IT`; ricerca `search/movie` mentre si scrive (attesa 300 ms); dettagli
  `movie/{id}` con `append_to_response=translations` (trama inglese se manca quella italiana). Tutte le chiamate
  passano da una coda con almeno 260 ms tra l'una e l'altra (limite TMDB ≈ 40 ogni 10 s); su 429 aspetta e riprova.
- **Locandine:** si salva solo `poster_path`; l'immagine si carica da `image.tmdb.org` (`w185` elenchi, `w500` scheda)
  con lazy loading. Senza rete compare un riquadro con l'icona della pellicola.
- **Elenchi** (`js/views/films.js`, uguali per visti e watchlist): tre modalità — griglia di copertine, lista compatta,
  schede — scelte con il selettore in alto a destra (ultima scelta in `localStorage`, chiave `filmshelf.view`).
  Ricerca su titolo italiano e originale (senza badare ad accenti e maiuscole) e ordinamento sempre in cima:
  visti per data di visione, voto, titolo, anno; watchlist per data di aggiunta, titolo, anno, durata; un tasto
  inverte il verso; i valori mancanti vanno sempre in fondo (scelta ricordata in `filmshelf.sort.<stato>`).
- **Scheda del film** (`#/film/<id>`, `js/views/film.js`): tutti i dati, «Modifica» (data, voto, tag, note),
  «Elimina» con conferma, «Sposta in watchlist»; per la watchlist «Segna come visto».
- **Statistiche** (`js/views/stats.js`, grafici in HTML/CSS senza librerie, un solo colore con i valori scritti):
  numeri principali (film visti, ore, voto medio), film per anno e per mese (scelta dell'anno; i film senza data non
  contano), generi più visti, distribuzione dei voti (19 gradini), film visti per tag (numero e quota) e ore per tag
  (un film con più tag conta per ciascuno, più «Senza tag»), watchlist (numero, durata media e totale).
- **Esporta CSV** (Altro, `js/export.js`): `filmshelf-AAAA-MM-GG.csv` con tutti i film e tutte le colonne della
  tabella (separatore `;`, UTF-8 con BOM, voto con la virgola, generi e tag separati da ` | `; la colonna dei tag si chiama ancora `luoghi` per compatibilità coi backup).
- **Import da Letterboxd** (Altro → «Importa da Letterboxd», `#/altro/importa-letterboxd`). **Sezione isolata** nella
  cartella `apps/filmshelf/import-letterboxd/`: per toglierla si cancella la cartella, le due righe segnate
  «import Letterboxd» in `app.js`, il blocco con lo stesso commento in `js/views/altro.js` e i suoi file
  dall'elenco `CORE` del service worker.
  - Si caricano lo zip dell'export o `watched.csv` (base), `ratings.csv` (voti), `diary.csv` (date); lettura solo nel
    browser. Valgono solo i file con quei nomi nella cartella principale (watchlist.csv, likes/, deleted/ e orphaned/
    hanno le stesse colonne ma vengono ignorati). Collegamento tra i file per titolo + anno.
  - Voto ×2 (½–5 stelle → 1–10; se manca in ratings si usa quello del diario); data = visione più recente nel diario,
    altrimenti vuota; luoghi vuoti.
  - Per ogni film: ricerca TMDB con titolo e anno (se non trova nulla, senza anno). Abbinamento automatico solo se
    c'è esattamente un risultato con lo stesso anno e lo stesso titolo (originale o italiano, senza accenti e
    punteggiatura); altrimenti «Da rivedere», dove si sceglie tra i candidati, si cerca un altro titolo o si salta.
  - Avanzamento salvato nel browser dopo ogni film (`filmshelf.import.letterboxd`): si può mettere in pausa, chiudere
    e riprendere. Mai duplicati (controllo su `tmdb_id`): un film già visto resta com'è, uno in watchlist passa tra
    i visti con data e voto. Barra di avanzamento; le chiamate TMDB passano dalla coda da 260 ms.
- **Senza rete:** una copia dei film è salvata nel browser (`localStorage`, chiave `filmshelf.cache`) e viene mostrata
  in sola lettura.
- **Crediti:** Altro → «Crediti e informazioni», con logo TMDB e la dicitura richiesta.
- **Installazione (PWA):** `manifest.json` + `service-worker.js` (cache `filmshelf-app-*`, prima la rete; non tocca
  mai Supabase né TMDB). **`CACHE_VERSION`** va incrementata quando si aggiungono, rinominano o tolgono file,
  aggiornando l'elenco `CORE`.
- `APP_VERSION` in `apps/filmshelf/js/config.js` va tenuta uguale alla versione di `filmshelf` in `assets/js/apps.js`.

## Guitar Trainer

> **Dalla versione 1.6 di Total Guitar** Guitar Trainer non è più un'app a parte: i suoi esercizi sono la scheda
> **Esercizi** di Total Guitar, i suoi progressi sono in Progressi → «Esercizi del tool». Il codice è in
> `apps/total-guitar/js/trainer/`, i test in `apps/total-guitar/test/trainer/`, gli stili sorgente in
> `apps/total-guitar/tools/sorgenti/trainer.css`. In `apps/guitar-trainer/` restano solo il reindirizzamento e il
> service worker che si disattiva. Le note qui sotto descrivono funzioni e dati, che non sono cambiati.

Palestra di esercizi brevi (2–5 minuti) per la chitarra, pensata per tablet Android e telefono (sezione Chitarra). Ha sostituito Music Theory (lezioni e percorsi): il vecchio indirizzo `apps/music-theory/` è solo un reindirizzamento, che toglie anche la vecchia app installata.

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
- **Test:** `node --test apps/total-guitar/test/trainer/*.test.mjs` (teoria, posizioni sul manico, domande, flashcard, record e rilevamento della nota con segnali sintetici). Girano anche su GitHub (`.github/workflows/guitar-trainer.yml`).
- **Audio:** tutto sintetizzato nel browser (corda pizzicata Karplus-Strong in `js/audio.js`; clic del metronomo in `js/metronome.js`, programmato con l'orologio di Web Audio e lookahead). **Microfono:** `js/mic.js`; se il permesso è negato l'esercizio prosegue a tocco con un messaggio.
- **Database:** `supabase/guitar-trainer.sql` (una volta sola nel SQL Editor; rilanciabile). Tabelle `guitartrainer_sessioni` (una riga per sessione: esercizio, impostazioni, metriche, dettagli) e `guitartrainer_stato` (impostazioni, ultime impostazioni degli esercizi, flashcard) con RLS: ognuno vede e scrive solo le proprie righe, nessun accesso per `anon`. Versione dello schema in `guitartrainer_schema_version()` e in `SCHEMA_VERSION` di `js/config.js` (attuale: 1). Le vecchie tabelle `musictheory_*` si cancellano con `supabase/music-theory-rimozione.sql`.
- **Sincronizzazione** (`js/store.js`): ogni modifica va prima nel browser (`localStorage`, chiave `guitartrainer.v1.<id utente>`) e poi su Supabase (subito, al ritorno della rete, quando l'app torna in primo piano e ogni minuto). Le sessioni si sommano tra dispositivi; per lo stato vince la modifica più recente.
- **Backup globale:** incluso nel backup della home (`assets/js/backup/adapters/guitar-trainer.js`). **Se si aggiunge una tabella va aggiunta anche nell'adattatore.**
- **Installazione (PWA):** `manifest.json` + `service-worker.js` (cache `guitartrainer-app-*`, prima la rete; non tocca mai Supabase). **`CACHE_VERSION`** va incrementata quando si aggiungono, rinominano o tolgono file del codice.
- `APP_VERSION` in `apps/total-guitar/js/trainer/config.js` va tenuta uguale alla versione di `guitar-trainer` in `assets/js/apps.js`.
