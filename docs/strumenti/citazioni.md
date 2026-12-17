# Citazioni

- Preparazione (una volta sola): eseguire `supabase/citazioni.sql` nel SQL Editor di Supabase.
- «Importa dal Kobo» legge nel browser il file `.kobo/KoboReader.sqlite` del Kobo collegato via cavo (libreria sql.js da jsDelivr). Prende le evidenziazioni con testo, esclude note e segnalibri, toglie solo spazi iniziali e finali, scarta i doppioni dello stesso libro (testo uguale o contenuto in uno più lungo) e aggiunge all'archivio solo quelle nuove (`chiave` = libro + testo originale).
- Con Chrome ed Edge la cartella del Kobo viene ricordata; negli altri browser si sceglie a mano il file `KoboReader.sqlite`.
- Scaricare o copiare un'immagine segna la citazione come creata; la casella «Immagine già creata» nell'editor la rimette da creare. Le modifiche al testo, le citazioni aggiunte e quelle eliminate si salvano nell'archivio.
- Il numero nel nome dei file segue l'ordine di creazione (`num_file`): alla prima creazione la citazione prende l'ultimo numero usato + 1, mai meno di 105 (regola del 14/12/2026: «La gente si contorce per il terrore…» di *Un mondo altrove* è la 104), e lo tiene anche se ricreata. Le citazioni create prima, senza `num_file`, usano il `numero` dell'archivio.
- Un CSV caricato a mano resta solo nel browser finché non si preme «Salva questo file nell'archivio online».
- Backup: archivio, impostazioni, template e copertine sono nel backup globale della home (`assets/js/backup/adapters/citazioni.js`).
