# Toolbox Alessandro

Web app statica (PWA installabile) che raccoglie strumenti personali. Online: `https://<utente>.github.io/toolkit/`.
Nessun build step e nessun framework: HTML, CSS e JavaScript (moduli ES) con percorsi relativi.
I dati online stanno nel progetto Supabase personale e si vedono solo dopo il login.

## Strumenti

| Categoria | Strumento | Cartella | Guida | Database |
|---|---|---|---|---|
| Audiolibri | **Diario degli Audiolibri** — statistiche, grafici e filtri sull'archivio | `apps/audiolibri/` | [audiolibri.md](docs/strumenti/audiolibri.md) | `audiolibri.sql`, `audiolibri-sync.sql` |
| Audiolibri | **Libreria** — tutti gli audiolibri da sfogliare per copertina, con i grafici del Journal | `apps/libreria/` | [libreria](docs/strumenti/libreria.md) | `libreria.sql`, `libreria-preferiti.sql` |
| Audiolibri | **Audiobook card** — carte collezionabili 63×88 mm con cornice, in due sezioni: **Postcard** (cartoline degli ascolti) e **Citazioni** (dalle evidenziazioni del Kobo o da CSV/Excel). Parti comuni (cornice, palette, fogli A4) in `assets/js/audiobook-card.js` e `assets/css/audiobook-card.css` | `apps/audiobook-card/` (ingresso), `apps/postcard-audiolibri/`, `apps/citazioni/` | [citazioni](docs/strumenti/citazioni.md); Postcard: «Archivio audiolibri nel cloud» qui sotto | `audiolibri.sql`, `citazioni.sql` |
| Chitarra | **Total Guitar** — routine, percorsi, tablature, esercizi, progressi | `apps/total-guitar/` | [total-guitar](docs/strumenti/total-guitar.md), con [tabshelf](docs/strumenti/tabshelf.md) e [guitar-trainer](docs/strumenti/guitar-trainer.md) | `total-guitar.sql`, `tabshelf.sql`, `guitar-trainer.sql` |
| Utility | **Lettore ePub** — lettura nel browser, con segnalibri e citazioni | `apps/lettore/` | [lettore](docs/strumenti/lettore.md) | `lettore.sql`, `citazioni.sql` |
| Benessere | **NextMeal** — cosa mangiare al prossimo pasto | `apps/nextmeal/` | [nextmeal](docs/strumenti/nextmeal.md) | `nextmeal.sql` |

## Struttura della repo

```
index.html, manifest.webmanifest   la home
service-worker.js                  copia della home per aprirla anche senza rete (elenco CORE da aggiornare se si aggiungono file)
apps/<strumento>/                  uno strumento per cartella, autonomo
apps/tabshelf/, apps/guitar-trainer/   solo reindirizzamento a Total Guitar (vecchie icone sui dispositivi)
apps/gymlog/                       solo avviso: strumento ritirato (vecchie icone sui dispositivi)
apps/filmshelf/                    solo avviso: FilmShelf è ora un'app Android (vecchie icone sui dispositivi)
assets/                            file comuni: stile, tema, login, elenco delle app, backup globale
docs/IDENTITA-VISIVA.md            regole grafiche comuni
docs/BACKUP.md                     backup e ripristino globale
docs/TOTAL-GUITAR.md               progetto di Total Guitar
docs/strumenti/                    una guida per strumento
supabase/                          script del database, uno per strumento (si eseguono nel SQL Editor)
.github/workflows/                 test automatici e richiesta periodica che tiene attivo Supabase
```

## Accesso (login unico)

- Il login con email e password si fa **una sola volta nella home**; poi tutte le app si aprono senza altre richieste. Se si apre un'app direttamente senza sessione, si viene rimandati alla home e poi riportati all'app.
- Gli utenti sono quelli del progetto Supabase (gli stessi di TabShelf): non si creano account in più. Le nuove registrazioni vanno tenute disattivate.
- `assets/js/toolbox-auth.js` gestisce client e sessione (stessi nomi di memoria di TabShelf, `tabshelf.config` e `tabshelf.auth`); `assets/js/toolbox-guard.js` è il controllo d'ingresso delle singole app.
- URL del progetto e chiave **pubblica** (mai la secret/service_role) si possono scrivere in `assets/js/toolbox-config.js`; se restano vuoti li chiede la schermata di accesso, una volta per dispositivo.
- Il login protegge la navigazione; la protezione vera dei dati è RLS su Supabase (nessun dato sta in questa repo pubblica).

## Archivio audiolibri nel cloud

Ogni notte alle 03:00 la repo privata `dashboard-audiolibri-automation` copia il database Notion nella tabella Supabase `audiolibri`. La Libreria (`apps/libreria/dati.js`), il Diario degli Audiolibri (`apps/audiolibri/cloud.js`) e la Postcard (`apps/postcard-audiolibri/cloud.js`) la leggono all'apertura; Diario e Postcard usano la stessa importazione del CSV. Se il cloud non risponde restano i dati ricordati nel browser, e il caricamento manuale del CSV funziona sempre.
Preparazione del database: `supabase/audiolibri.sql` (una volta sola, nel SQL Editor di Supabase).
L'orario di GitHub è solo indicativo (spesso parte ore dopo): `supabase/audiolibri-sync.sql` aggiunge l'avvio puntuale alle 03:00 e il pulsante «Sincronizza ora» del Diario e del Journal nella Libreria. Guida: `docs/strumenti/audiolibri.md`.

## Pubblicazione su GitHub Pages

1. Carica il contenuto di questa cartella nella root del repository (es. `toolkit`).
2. Settings → Pages → Source: *Deploy from a branch* → branch `main`, cartella `/ (root)`.
3. Apri `https://<utente>.github.io/toolkit/`.

Tutti i percorsi sono relativi: il sito funziona sia nella root del dominio sia in una sottocartella.

## Memoria dei dati

- Diario: l'ultimo CSV caricato viene ricordato in questo browser (opzione «Memorizza il CSV in questo browser», attiva di default, disattivabile dalle Impostazioni del Diario). Un nuovo CSV sostituisce il precedente.
- Citazioni: ricorda nel browser impostazioni, template e copertine; le citazioni stanno nell'archivio online (tabella `citazioni`), oppure si caricano da file a ogni sessione.

## Versioni e registro delle versioni

- Ogni strumento ha una versione (campo `version` in `assets/js/apps.js`), mostrata sulla sua card nella homepage.
- **Regola: ogni aggiornamento di uno strumento deve incrementare la sua versione** (`1.0` → `1.1` per
  modifiche piccole, → `2.0` per cambiamenti grandi) **e aggiungere una riga in cima a `CHANGELOG`**, sempre in
  `assets/js/apps.js` (data, id dello strumento, versione, descrizione brevissima). Le modifiche alla homepage
  stessa usano l'id `toolbox`.
- In fondo alla homepage, «Registro delle versioni» mostra questo storico.
- Alcuni strumenti hanno la versione anche in un `APP_VERSION` nel loro `config.js`: va tenuta uguale a quella di `apps.js`.

## Identità visiva (regole comuni a tutti gli strumenti)

Tutta la Toolbox usa lo stile **«Ciottolo»**: superfici morbide senza bordi, angoli ampi, colore della categoria come velatura e un solo font (Atkinson Hyperlegible Next). Da un'app all'altra cambia solo il colore della categoria.

**Le regole complete sono in [`docs/IDENTITA-VISIVA.md`](docs/IDENTITA-VISIVA.md)** (colori con i contrasti verificati, caratteri, misure, struttura delle schermate, componenti pronti `.tk-*` e checklist): vanno seguite per ogni nuovo strumento.

In breve:
- **Tema:** chiaro di base; lo scuro si attiva con il pulsante luna/sole presente in home e in ogni strumento. La scelta vale per tutta la Toolbox in quel browser (chiave `toolbox.theme`).
- **File comuni:** `assets/css/toolkit.css` (variabili `--tk-*`, colori per categoria, componenti `.tk-*`), `assets/css/app-nav.css` (link «Toolbox») e `assets/js/toolkit-theme.js` (applica il tema subito, gestisce ogni `<button data-tk-theme>`, avvisa le app con l'evento `toolkit:theme`).
- **Colori delle categorie:** quelli di `assets/js/apps.js` (`color`, `text`, `dark`) devono coincidere con quelli di `toolkit.css` e della guida.

## Aggiungere un nuovo strumento

1. Crea `apps/<id>/index.html`.
2. Aggiungi una voce in `assets/js/apps.js` (id, title, description, url, icon, tags, version `"1.0"`) e una riga in `CHANGELOG`.
3. Per richiedere l'accesso dalla home, nell'`<head>` aggiungi `<script src="../../assets/js/toolbox-guard.js"></script>`. Se lo strumento ha dati online: carica `toolbox-config.js` prima di `toolbox-auth.js` (senza, sui dispositivi nuovi non si collega); crea la tabella in `supabase/<nome>.sql` con RLS attiva, nessun permesso ad `anon` e una policy per `authenticated`; nel frontend usa `await Toolbox.getClient()` (`assets/js/toolbox-auth.js`).
4. Stile comune: segui la checklist di [`docs/IDENTITA-VISIVA.md`](docs/IDENTITA-VISIVA.md) (categoria su `<html data-cat>`, file comuni nell'`<head>`, `.home-link` e pulsante tema nell'header, solo variabili `--tk-*` e componenti `.tk-*`, prova in chiaro e in scuro). Includi anche manifest e icone.
5. Aggiungi lo strumento alla tabella in cima a questo file e scrivi la sua guida in `docs/strumenti/<id>.md`.
