# TabShelf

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

## Sicurezza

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

## Preparazione di Supabase (una volta sola)

1. Su [supabase.com](https://supabase.com) creare un account gratuito e un nuovo progetto (regione UE).
   Annotare la password del database. Nella sezione *Security*: lasciare attivo *Enable Data API*;
   *Automatically expose new tables* può restare disattivato (i permessi li dà `supabase/tabshelf.sql`).
2. **Authentication → Sign In / Providers**: disattivare *Allow new users to sign up* e salvare.
   **Authentication → Users → Add user → Create new user**: email e password, con *Auto Confirm User* attivo.
3. **SQL Editor**: incollare tutto `supabase/tabshelf.sql` ed eseguirlo (*Run*). È rilanciabile
   senza errori e senza perdere dati. Alla fine deve comparire la riga `tabshelf | false | 52428800`
   (bucket privato).
4. Copiare il **Project URL** (Project Settings → Data API; se mostra `…/rest/v1/` l'app lo toglie da sola)
   e la **chiave pubblica** (Project Settings → API Keys → *Publishable key*). I nomi nel pannello di
   Supabase possono cambiare nel tempo.

**Aggiornamenti dello schema:** quando `supabase/tabshelf.sql` cambia (la versione è in `tabshelf_schema_version()` e in
`SCHEMA_VERSION` di `apps/total-guitar/js/tabshelf/config.js`), l'app mostra «Database da preparare»: basta rieseguire
il file nel SQL Editor.

## Collegare un dispositivo

Ogni dispositivo si collega con il login unico nella home della Toolbox (vedi «Accesso» nel [README](../../README.md)).
Impostazioni → «Scollega questo dispositivo» cancella dal browser collegamento, sessione e miniature salvate.

## File e cache

- `apps/total-guitar/js/tabshelf/config.js`: tutte le impostazioni (soglie di spazio, dimensioni delle immagini,
  versioni delle librerie). Le librerie arrivano da jsDelivr con versione bloccata: supabase-js 2.119.0,
  PDF.js 6.5.438, jszip 3.10.2, qrcode-generator 2.0.4 (supabase-js anche in `index.html`).
- `apps/total-guitar/js/tabshelf/storage.js`: unico punto di accesso ai file (URL firmati, cache delle miniature).
- **Service worker:** quello di Total Guitar (`apps/total-guitar/service-worker.js`).
- Le miniature sono salvate nel browser (Cache API, cache `tabshelf-thumbs-v1`, chiave = percorso del file).

## Spazio e avvisi

Lo spazio occupato (somma di `file_size` e `thumb_size`) è sempre visibile nel Cestino e nelle Impostazioni.
Un banner avvisa quando i documenti nel cestino superano **100 MB** o il totale supera l'**80% di 1 GB**
(soglie in `SPACE` di `js/config.js`). Il cestino non si svuota mai da solo.

## Formato del backup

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

## Limiti del piano gratuito di Supabase

- 500 MB di database, **1 GB di file**, 5 GB di traffico al mese, file singolo max 50 MB.
- Il progetto va **in pausa dopo 7 giorni senza attività** (si riattiva dal pannello di Supabase).
  Per evitarlo c'è il workflow `.github/workflows/supabase-keepalive.yml`: ogni 3 giorni (e a mano dalla
  scheda *Actions*) chiama `tabshelf_ping`. Richiede i secrets del repository `SUPABASE_URL` e
  `SUPABASE_ANON_KEY` (chiave **pubblica**); se mancano termina senza errore.
- **Attenzione:** GitHub disattiva i workflow programmati dopo **60 giorni senza attività** nel repository
  (nessun commit): in quel caso riattivarlo dalla scheda *Actions*.
