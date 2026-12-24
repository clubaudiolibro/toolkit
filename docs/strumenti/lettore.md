# Lettore ePub

Legge gli ePub nel browser. Fa solo questo: lettura, indice dei capitoli, ricerca nel testo, segnalibri, evidenziazioni che diventano citazioni, ritorno al punto raggiunto, colore e grandezza del testo.

- **Preparazione (una volta sola):** eseguire `supabase/lettore.sql` nel SQL Editor di Supabase. Crea la tabella `lettore_libri` e lo spazio file privato `lettore-epub` (massimo 50 MB per libro). Serve anche `supabase/citazioni.sql`, già in uso.
- **Non è un archivio:** il file resta online finché si legge. «Elimina» toglie file, segnalibri, evidenziazioni e posizione; le citazioni restano nell'archivio delle Citazioni. Per questo il lettore non è nel backup globale.
- **Salvataggi:** posizione, segnalibri ed evidenziazioni si scrivono subito nel browser (`localStorage`, `lettore.attesa.<id>`) e dopo circa un secondo online; senza rete restano in attesa. Per aprire un libro serve la connessione.
- **Citazioni:** un'evidenziazione di almeno 3 parole entra in `citazioni` con `origine = 'epub'`, titolo e autore scritti nell'ePub. Togliendo l'evidenziazione si toglie anche la citazione, se la carta non è già stata creata.
- **Col dito:** la selezione del browser è spenta (classe `tk-dito`) perché su Android le maniglie nel testo a colonne sono inaffidabili; la gestisce `app.js` (`gestiDito`). Pressione lunga su una parola, si trascina avanti o indietro senza alzare il dito, si corregge con le due maniglie, si tocca «Evidenzia» in basso. Sul telefono quindi non compare il menu Copia del sistema. A ogni nuova versione aggiornare anche `?v=` in `index.html`.
- **Scorrere o selezionare (dito):** gira pagina solo un gesto rapido e orizzontale (dito in movimento entro 300 ms), mai con del testo selezionato: per tornare a scorrere si tocca un punto qualsiasi. Se la citazione arriva in fondo alla pagina compare «Continua ›»: gira pagina e si seleziona fin dove finisce; le due parti diventano una sola citazione (non tra due capitoli).
- **Doppioni con il Kobo, in entrambi i sensi:** se la frase è già in archivio il lettore non la aggiunge; se è stata evidenziata prima qui, «Importa dal Kobo» la riconosce e la ignora. Il confronto ignora accenti, maiuscole, punteggiatura e spazi e riconosce anche una frase contenuta nell'altra o con gli stessi 40 caratteri iniziali o finali. Nel lettore, sotto i 20 caratteri (contando solo lettere e cifre) vale solo il testo uguale.
- **Indice:** quello scritto nell'ePub, con i sottocapitoli rientrati e il capitolo attuale evidenziato. Dopo un salto (indice, ricerca, nota) in basso compare «Torna dov'eri».
- **Ricerca (`cerca.js`):** in tutto il libro, anche con Ctrl+F; ignora maiuscole, accenti, tipo di apostrofo e virgolette. Mostra al massimo 300 risultati. Non usa `search.js` di foliate-js, che è lenta e distingue gli apostrofi tipografici.
- **Tasti:** frecce, Pag su/giù, spazio e rotella girano pagina; Esc chiude i riquadri.
- **DRM:** gli ePub protetti non si aprono; il lettore lo dice al caricamento.
- **Motore:** [foliate-js](https://github.com/johnfactotum/foliate-js) in `apps/lettore/foliate/`, copia fissa non modificata (vedi `LEGGIMI.md` lì dentro).
- **Sicurezza:** la `Content-Security-Policy` in `index.html` impedisce agli ePub di eseguire script. Non va tolta. Contiene l'indirizzo esatto della libreria di Supabase: se in `toolbox-auth.js` cambia versione, va aggiornato anche lì.
