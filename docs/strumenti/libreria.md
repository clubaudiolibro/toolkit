# Libreria

Sfoglia tutto il database Notion degli audiolibri (non solo gli ascoltati). Libri e copertine sono in sola lettura; su Supabase scrive solo i preferiti e il libro abbinato a mano a un grafico di lettura.

- **Preparazione (una volta sola):** eseguire `supabase/libreria.sql` nel SQL Editor di Supabase. Crea la tabella `audiolibri_copertine`
  e lo spazio file privato `copertine-audiolibri` (leggibili solo dopo il login); non tocca la tabella `audiolibri`.
- **Copertine:** i link ai file di Notion scadono dopo un'ora e gli originali sono grandi. Perciò `sync_covers.py` della repo privata
  `dashboard-audiolibri-automation`, dopo la copia dei dati, salva due versioni WebP (`mini/` 240 px, `media/` 720 px) delle sole copertine
  nuove o cambiate e ne calcola il colore principale. Il nome del file contiene l'impronta dell'originale: copertina nuova = file nuovo.
- **Viste:** Sfoglia (carosello), Griglia, Elenco, Scaffali (per serie, anno o genere), Journal (grafici). Ultima vista, raggruppamento e ordine ricordati in
  `localStorage` (`libreria.*`).
- **Journal:** i 12 grafici che erano nel Diario degli Audiolibri (`journal.js` e `journal.css`, caricati solo alla prima apertura della vista; nessuna libreria
  esterna). Usa l'elenco già filtrato, quindi filtri, ricerca e preferiti valgono anche qui. Toccando una voce compaiono i suoi libri, che si possono aprire
  nella griglia o usare come filtro. Le regole di calcolo sono in testa a `journal.js` (le stesse del vecchio Diario). In fondo «Sincronizza ora»
  (attivazione in [audiolibri.md](audiolibri.md)) e l'esportazione CSV dei titoli mostrati, con i valori originali di Notion.
- **Andamento della lettura:** grafici dei libri con Stato «Ascoltato», ridisegnati dai punti che ABK Player manda nella tabella `andamento_letture`
  (da creare una volta con `supabase/andamento-letture.sql`) quando un libro è finito. Stanno nel Journal, con la scelta del libro, e in fondo alla scheda
  in Sfoglia. L'app non conosce la pagina Notion: `andamento.js` riconosce il libro da titolo, durata e giorno di fine; se resta un dubbio il Journal chiede
  di scegliere il libro, una volta sola (`pagina_id`). Se manca la tabella, non compare niente.
- **Filtri:** solo i 18 campi del database Notion, elencati in `CAMPI` di `app.js`. Dentro un campo vale uno qualsiasi dei valori scelti;
  tra campi diversi devono valere tutti. «Vuoto» = campo vuoto in Notion (o «/»). Toccando autore, narratore, genere ecc. nella scheda si filtra per quel valore.
- **Preferiti:** filtri e «Ordina per» (non la ricerca) salvati con un nome dal pulsante in fondo al pannello Filtri; nella riga in alto
  compaiono i preferiti con il numero di titoli: un tocco lo richiama, un altro lo toglie e
  rimette l'ordine abituale. Stanno in `localStorage` (`libreria.preferiti`) e,
  dopo aver eseguito una volta `supabase/libreria-preferiti.sql`, anche nella tabella `libreria_preferiti`, così sono uguali su ogni dispositivo.
  Senza quella tabella l'app funziona lo stesso, ma i preferiti restano sul dispositivo.
- **Dado:** a sinistra di «Filtri», propone a caso un libro con Stato «Possibile ascolto» tra i titoli mostrati; se con i filtri attivi non ce n'è
  nessuno li toglie e pesca da tutta la libreria. Non ripete un titolo finché non li ha proposti tutti (o si ricarica l'app).
- **Velocità:** `dati.js` tiene sul telefono (IndexedDB `libreria`) l'ultima copia dei libri e le copertine: l'app si apre da lì, anche senza
  rete, e intanto con due richieste minuscole controlla se c'è qualcosa di nuovo. Nel carosello esistono solo le copertine vicine a quella
  centrale e l'inclinazione è un'animazione CSS legata allo scorrimento (`animation-timeline`); dove manca si usa lo stesso calcolo in JavaScript.
- **PWA:** `service-worker.js` mostra prima la copia dei file e scarica la nuova versione per l'apertura successiva. **`CACHE_VERSION` va
  incrementata a ogni modifica dell'app**; se cambiano i file va aggiornato anche l'elenco `CORE`.
- **Backup:** nel backup globale ci sono solo i preferiti (`assets/js/backup/adapters/libreria.js`): libri e copertine si ricreano da Notion.
