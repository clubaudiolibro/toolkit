# Backup e ripristino globale

Nella home, sezione «Backup e ripristino»: **Esporta tutto** crea un unico file `toolbox-backup-AAAA-MM-GG.zip`, **Ripristina…** lo rilegge.

Contenuto dello zip (si sceglie quali strumenti includere):
```
manifest.json         indice (data, versione, un elemento per strumento)
LEGGIMI.txt
nextmeal/nextmeal.json   stesso formato del backup di NextMeal (usabile anche da «Impostazioni → Backup»)
tabshelf/             tabshelf.json + documenti/ + miniature/ (il cestino non è incluso)
guitar-trainer/guitar-trainer.json   sessioni degli esercizi, flashcard, impostazioni
total-guitar/total-guitar.json   Path, esercizi, task, sessioni
libreria/libreria.json   preferiti (libri e copertine si ricreano da Notion)
citazioni/citazioni.json   archivio online: testi, già create, numeri dei file
citazioni/, postcard-audiolibri/   impostazioni.json: impostazioni e template salvati nel browser (+ copertine)
```
Il **Lettore ePub** non è nel backup: i libri ci stanno solo durante la lettura e le frasi evidenziate sono già nell'archivio delle Citazioni.

Come si comporta il ripristino:
- **NextMeal**: sostituisce catalogo, pasti tipo, pasti registrati, profilo e frequenze in un'unica operazione (`nm_restore`). Il peso corporeo non è incluso.
- **Guitar Trainer**: *integra* come la sincronizzazione dell'app: aggiunge le sessioni che mancano; impostazioni e flashcard cambiano solo se nel backup sono più recenti. Non cancella nulla. (Nei backup fatti prima, la parte di Music Theory viene indicata come «non supportata»: quei dati non esistono più.)
- **TabShelf**: *integra*, non cancella e non modifica nulla di ciò che c'è già (categorie/tag con lo stesso nome e tablature con lo stesso id vengono riusati). TabShelf controlla prima lo spazio disponibile (1 GB), carica i file e solo dopo registra la scheda; se qualcosa va storto toglie i file appena caricati. Se si interrompe basta ripetere lo stesso ripristino: riparte dalle tablature che mancano. Ciò che è nel cestino non viene ripristinato.
- **Citazioni** (archivio online): *integra*, aggiunge le citazioni che mancano con il loro stato e `num_file`; quelle già presenti restano come sono. Il campo `numero` lo assegna il database: in un database nuovo l'ordine è lo stesso ma i valori possono cambiare, quindi le citazioni create prima della regola del 104 (senza `num_file`) possono avere un altro numero nel nome del file. Nei backup creati prima della 3.10 l'archivio non c'è.
- **Libreria**: *integra*, rimette i preferiti che mancano (anche quelli eliminati dopo il backup).
- **Citazioni, Postcard**: sostituiscono le impostazioni di *questo browser*.
- Prima di sostituire qualcosa (NextMeal, impostazioni del browser) la home scarica una copia di sicurezza `toolbox-prima-del-ripristino-AAAA-MM-GG.zip`; senza quella il ripristino non parte.
- Da PC (Chrome/Edge) lo zip viene scritto direttamente su disco; da telefono TabShelf è proposto disattivato perché i file occupano memoria.

Codice: `assets/js/backup/` (`core.js`, `util.js`, `home-backup.js`, un adattatore per strumento in `adapters/`), stile in `assets/css/backup.css`. Gli adattatori non importano codice delle app (solo le loro costanti `config.js`): **se si aggiunge una tabella a uno strumento va aggiunta anche nel loro adattatore**. Per includere un nuovo strumento: crea un adattatore (modello: `adapters/nextmeal.js`) con lo stesso `id` di `apps.js` e aggiungilo a `adapters/index.js`.

FilmShelf non fa più parte della Toolbox (è diventata un'app Android): nei backup fatti prima del 20/12/2026 la cartella `filmshelf/` resta nello zip ma al ripristino viene indicata come «non supportata».

GymLog è stato tolto il 22/12/2026: anche la cartella `gymlog/` dei backup precedenti risulta «non supportata». I suoi dati restano nelle tabelle `gym_*` di Supabase.

Il Diario degli Audiolibri è stato tolto il 25/12/2026 (i grafici sono nel Journal della Libreria): la cartella `audiolibri/` dei backup precedenti, che conteneva solo le sue impostazioni, risulta «non supportata».
