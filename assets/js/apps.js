/* =====================================================================
   TOOLBOX ALESSANDRO — registro di categorie e applicativi
   Per aggiungere un nuovo strumento:
     1. crea la cartella /apps/<id>/ con il suo index.html
     2. aggiungi una voce in APPS con gli stessi campi
   Campi: id, title, description, url (relativo alla root),
          category (chiave di CATEGORIES),
          version (es. "1.0", mostrata sulla card),
          icon (SVG 24x24 a tratto), tags (facoltativo).
   VERSIONI: ogni aggiornamento di un applicativo DEVE incrementare il suo
   campo version (1.0 → 1.1 per modifiche piccole, → 2.0 per cambiamenti grandi)
   e aggiungere in cima a CHANGELOG una riga brevissima (vedi sotto).
   Una categoria compare nei filtri solo se ha almeno un applicativo.
   ===================================================================== */

/* Colori per categoria: color = tono pieno (tema chiaro), text = tono per le scritte piccole
   sul chiaro, dark = tono per il tema scuro. Devono coincidere con assets/css/toolkit.css. */
const CATEGORIES = {
  audiolibri: { label: "Audiolibri", color: "#2f6f62", text: "#2f6f62", dark: "#66a697" },
  chitarra:   { label: "Chitarra",   color: "#c2632b", text: "#ac4f10", dark: "#e98751" },
  benessere:  { label: "Benessere",  color: "#b0506e", text: "#a94a68", dark: "#e37e9b" },
  film:       { label: "Film",       color: "#8a3fb8", text: "#8a3fb8", dark: "#c47af6" },
  utility:    { label: "Utility",    color: "#3b6fd1", text: "#3266c7", dark: "#659dff" }
};

const APPS = [
  {
    id: "libreria",
    title: "Libreria",
    description: "Sfoglia tutti gli audiolibri per copertina: carosello, griglia, elenco e scaffali, con i filtri di Notion e i grafici del Journal.",
    url: "./apps/libreria/index.html",
    category: "audiolibri",
    version: "1.7",
    tags: ["Notion · cloud", "Copertine", "Grafici"],
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="5" width="10" height="14" rx="2"/><path d="M3.5 8v8M20.5 8v8"/></svg>'
  },
  {
    id: "audiobook-card",
    title: "Audiobook card",
    description: "Carte collezionabili 63×88 mm dei tuoi audiolibri, con cornice: Postcard degli ascolti e Citazioni dal Kobo, in fogli A4 o foto 10×15 da stampare.",
    url: "./apps/audiobook-card/index.html",
    category: "audiolibri",
    version: "1.5",
    tags: ["Postcard", "Citazioni", "Fogli A4"],
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="3" width="14" height="18" rx="2.5"/><rect x="8" y="6" width="8" height="8" rx="1"/><path d="M8.5 17.5h7"/></svg>'
  },
  {
    id: "citazioni",
    hidden: true,             // dentro Audiobook card (sezione Citazioni)
    title: "Citazioni in Immagine",
    description: "Trasforma le citazioni dei tuoi libri in carte collezionabili da stampare, o in immagini da condividere.",
    url: "./apps/citazioni/index.html",
    category: "audiolibri",
    version: "3.8",
    tags: ["Kobo · cloud", "Carte 63×88", "Fogli A4"],
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 11H6a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v6c0 2.5-1.5 4-4 4.5"/><path d="M19 11h-4a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v6c0 2.5-1.5 4-4 4.5"/></svg>'
  },
  {
    id: "postcard-audiolibri",
    hidden: true,             // dentro Audiobook card (sezione Postcard)
    title: "Postcard audiolibri",
    description: "Crea cartoline dei tuoi ascolti con copertina, autore, narratore e durata.",
    url: "./apps/postcard-audiolibri/index.html",
    category: "audiolibri",
    version: "1.10",
    tags: ["Notion · cloud", "1:1 · 9:16 · 3:4", "PNG / JPG / ZIP"],
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M14 4v16M17 9h1M17 13h1"/><rect x="6" y="8" width="5" height="5" rx="1"/></svg>'
  },
  {
    id: "total-guitar",
    title: "Total Guitar",
    description: "Tutta la chitarra in un'app: ogni giorno una routine di esercizi pensata per i tuoi obiettivi, con libreria di tablature, esercizi interattivi e progressi.",
    url: "./apps/total-guitar/index.html",
    category: "chitarra",
    version: "1.8",
    tags: ["Libreria", "Esercizi", "Tablet"],
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3c4.4 0 7 1.7 7 4.8 0 4.4-4 9.9-7 13.2-3-3.3-7-8.8-7-13.2C5 4.7 7.6 3 12 3z"/><path d="M8.5 8.5h7M9.5 12h5"/></svg>'
  },
  {
    id: "guitarslice",
    title: "GuitarSlice",
    description: "Il tuo player di tablature Guitar Pro: carichi dal PC, organizzi in cartelle e suoni dal tablet, a qualsiasi velocità.",
    url: "./apps/guitarslice/index.html",
    category: "chitarra",
    version: "1.5",
    tags: ["Guitar Pro", "Player", "Tablet"],
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M3 10h4M3 14h4M3 18h18"/><path d="M10 9v6l6-3z"/><path d="M19 10h2M19 14h2"/></svg>'
  },
  {
    id: "tabshelf",
    hidden: true,             // ritirato: è dentro Total Guitar (il vecchio indirizzo porta lì)
    title: "TabShelf",
    description: "Libreria di tablature con tag e filtri: carichi dal PC, studi dal tablet.",
    url: "./apps/tabshelf/index.html",
    category: "chitarra",
    version: "1.4",
    tags: ["Tag", "Immagini / PDF", "PC + tablet"],
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="5" width="3" height="13" rx="1"/><rect x="8.5" y="7" width="3" height="11" rx="1"/><path d="M3 21h18"/><path d="M17 16V6l3 1"/><circle cx="15.5" cy="16" r="1.6"/></svg>'
  },
  {
    id: "guitar-trainer",
    hidden: true,             // ritirato: è dentro Total Guitar (il vecchio indirizzo porta lì)
    title: "Guitar Trainer",
    description: "Palestra di esercizi brevi: note sul manico, scale con metronomo, orecchio e teoria, con record personali.",
    url: "./apps/guitar-trainer/index.html",
    category: "chitarra",
    version: "2.5",
    tags: ["Esercizi", "Metronomo", "Microfono"],
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8h18M3 12h18M3 16h18"/><path d="M4 6v12M10 6v12M16 6v12"/><circle cx="13" cy="12" r="1.6" fill="currentColor"/><circle cx="7" cy="8" r="1.6" fill="currentColor"/></svg>'
  },
  {
    id: "nextmeal",
    title: "NextMeal",
    description: "Cosa mangiare al prossimo pasto: registri a porzioni, ti propone i prossimi 3 pasti per una dieta equilibrata.",
    url: "./apps/nextmeal/index.html",
    category: "benessere",
    version: "1.1",
    tags: ["Pasti", "Telefono", "Cloud"],
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5.5"/><circle cx="12" cy="12" r="2.2"/><path d="M3.5 4.5v3.5a1.5 1.5 0 0 0 3 0V4.5M5 9.5V19.5M20.5 19.5V4.5c-1.6.9-2.5 3-2.5 5.5h2.5"/></svg>'
  },
  {
    id: "lettore",
    title: "Lettore ePub",
    description: "Leggi gli ePub nel browser: riprendi da dove eri arrivato, metti segnalibri ed evidenzi le frasi, che entrano da sole nelle Citazioni.",
    url: "./apps/lettore/index.html",
    category: "utility",
    version: "1.8",
    tags: ["Indice e ricerca", "Segnalibri", "Citazioni"],
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 7c-2-1.8-5-2.2-9-2.2v13c4 0 7 .4 9 2.2 2-1.8 5-2.2 9-2.2v-13c-4 0-7 .4-9 2.2zM12 7v13"/></svg>'
  }
];

/* =====================================================================
   REGISTRO DELLE VERSIONI (mostrato in fondo alla homepage)
   Una riga per ogni nuova versione, la più recente IN CIMA.
   Campi: date (AAAA-MM-GG), app (id in APPS, oppure "toolbox"),
          version, text (descrizione brevissima).
   ===================================================================== */
const CHANGELOG = [
  { date: "2026-12-31", app: "total-guitar", version: "1.8", text: "«Suona il brano»: la prima nota è mostrata sul manico, così si parte dall'ottava giusta (senza penalità). Nuovi tasti «Ricomincia battuta» e «Ricomincia brano»." },
  { date: "2026-12-31", app: "lettore", version: "1.8", text: "Ricerca, punto di lettura, segnalibri ed evidenziazioni aprono il capitolo giusto anche negli ePub che dichiarano una copertina mancante (prima: pagina bianca o errore)." },
  { date: "2026-12-30", app: "lettore", version: "1.7", text: "Un libro si apre anche se il punto di lettura salvato non combacia più con il testo: riprende dal punto più vicino, invece di mostrare un errore." },
  { date: "2026-12-30", app: "libreria", version: "1.7", text: "Andamento della lettura: i grafici dei libri finiti in ABK Player, nel Journal (con scelta del libro) e in fondo alla scheda in Sfoglia. Richiede supabase/andamento-letture.sql." },
  { date: "2026-12-29", app: "lettore", version: "1.6", text: "Ricerca: scelto un risultato la casella si svuota, e la frase trovata resta evidenziata finché non si tocca la pagina." },
  { date: "2026-12-29", app: "total-guitar", version: "1.7", text: "Nuovo esercizio «Suona il brano» (Fretboard): 50 canzoni popolari da leggere e suonare solo in una zona del manico (almeno 4 tasti), toccando o con la chitarra (microfono). La tonalità cambia ogni volta e tutte le note stanno sempre nella zona. Menu dei brani dal meno al più suonato, con il numero di volte; tabella completa nei Progressi." },
  { date: "2026-12-28", app: "audiobook-card", version: "1.5", text: "Citazioni: 9 profili colore per la stampa e «prova colori» in foto 10×15, come nelle Postcard." },
  { date: "2026-12-28", app: "citazioni", version: "3.8", text: "Citazioni: 9 profili colore per la stampa e «prova colori» in foto 10×15, come nelle Postcard." },
  { date: "2026-12-28", app: "audiobook-card", version: "1.4", text: "Postcard: 9 profili colore per la stampa e «prova colori» in foto 10×15 per confrontarli sulla carta vera." },
  { date: "2026-12-28", app: "postcard-audiolibri", version: "1.10", text: "Postcard: 9 profili colore per la stampa e «prova colori» in foto 10×15 per confrontarli sulla carta vera." },
  { date: "2026-12-28", app: "audiobook-card", version: "1.3", text: "Stampa: nuove foto 10×15 con 2 carte, segni di taglio e righello di 50 mm per correggere la scala dei laboratori fotografici." },
  { date: "2026-12-28", app: "citazioni", version: "3.7", text: "Stampa: nuove foto 10×15 con 2 carte, segni di taglio e righello di 50 mm per correggere la scala dei laboratori fotografici." },
  { date: "2026-12-28", app: "postcard-audiolibri", version: "1.9", text: "Stampa: nuove foto 10×15 con 2 carte, segni di taglio e righello di 50 mm per correggere la scala dei laboratori fotografici." },
  { date: "2026-12-28", app: "guitarslice", version: "1.5", text: "Un solo pannello per le tracce: accanto a muto e solo (ora icone) c’è il pulsante per scegliere quale tablatura vedere. Sistemata l’interfaccia sul telefono." },
  { date: "2026-12-27", app: "guitarslice", version: "1.4", text: "Fase 5: esportazione dello spartito in PDF e PNG (brano intero, parte o loop) e scaricamento del file Guitar Pro." },
  { date: "2026-12-27", app: "guitarslice", version: "1.3", text: "Fase 4: video di YouTube come sorgente audio, con sincronizzazione battuta per battuta (anche nei ritornelli) e ritocco dei punti." },
  { date: "2026-12-27", app: "guitarslice", version: "1.2", text: "Fase 3: parti e assoli salvati da un loop, vista Focus sulle sole battute, sezione «Assoli e parti», nuova tablatura da un pezzo di brano e sostituzione del file senza perdere parti e note." },
  { date: "2026-12-27", app: "guitarslice", version: "1.1", text: "Fase 2: loop (trascinando sullo spartito o dal pulsante, con maniglie), velocità progressiva, metronomo, conto alla rovescia, mixer con muto e solo per ogni traccia, note personali. Ogni brano ricorda le sue impostazioni su tutti i dispositivi." },
  { date: "2026-12-27", app: "guitarslice", version: "1.0", text: "Nuovo strumento (fase 1 di 5): libreria a cartelle di tablature Guitar Pro e player con suono sintetico, velocità dal 25% al 200%, scelta della traccia e zoom. Richiede apps/guitarslice/supabase.sql." },
  { date: "2026-12-25", app: "toolbox", version: "3.13", text: "Diario degli Audiolibri tolto dalla Toolbox: i suoi grafici sono nella Libreria, vista Journal. Il vecchio indirizzo porta lì." },
  { date: "2026-12-25", app: "libreria", version: "1.6", text: "Nuova vista Journal: i grafici del Diario nello stile della Libreria, con filtri in comune, copertine al tocco, «Sincronizza ora» ed esportazione CSV." },
  { date: "2026-12-24", app: "lettore", version: "1.5", text: "Su telefono la selezione del testo è gestita dal lettore: si allunga a parole intere, avanti e indietro, senza salti." },
  { date: "2026-12-24", app: "lettore", version: "1.4", text: "Su telefono selezionare una frase non gira più la pagina; «Continua» per le citazioni a cavallo di due pagine." },
  { date: "2026-12-24", app: "lettore", version: "1.3", text: "Su telefono «Evidenzia» e «Togli evidenziazione» compaiono in basso al centro, sulla riga del capitolo." },
  { date: "2026-12-24", app: "lettore", version: "1.2", text: "Su telefono e tablet si evidenziano le frasi col dito: selezionando il testo compare in basso il pulsante «Evidenzia»." },
  { date: "2026-12-22", app: "lettore", version: "1.1", text: "Indice dei capitoli e ricerca nel testo di tutto il libro (anche con Ctrl+F)." },
  { date: "2026-12-22", app: "lettore", version: "1.0", text: "Nuovo strumento, primo della categoria Utility: lettura degli ePub con segnalibri, punto di lettura ricordato, cinque colori di pagina ed evidenziazioni che entrano nelle Citazioni senza doppioni." },
  { date: "2026-12-22", app: "citazioni", version: "3.6", text: "Riceve le frasi evidenziate nel Lettore ePub; l'import dal Kobo le riconosce e non le raddoppia." },
  { date: "2026-12-22", app: "audiolibri", version: "1.7", text: "Pulsante «Sincronizza ora» in fondo; copertine nella scheda del libro e nel mese scelto in «Continuità di ascolto»; gli aggiornamenti non azzerano più i filtri; avviso visibile se il cloud non risponde; ritocchi su telefono e tema scuro." },
  { date: "2026-12-22", app: "audiolibri", version: "1.6", text: "Più snello: tolti gli Indicatori principali, le Ore in un intervallo e dieci grafici non usati." },
  { date: "2026-12-22", app: "toolbox", version: "3.12", text: "GymLog tolto dalla Toolbox (i dati restano nel database). La home si apre anche senza rete, il carattere è nella repo e le pagine non aspettano più Google, con la connessione instabile non compare più «Sessione scaduta» per errore." },
  { date: "2026-12-22", app: "audiobook-card", version: "1.2", text: "Si collega da sola anche sui dispositivi nuovi, si apre più in fretta (carica solo i font usati), numeri delle citazioni mai doppi anche da due dispositivi insieme." },
  { date: "2026-12-22", app: "citazioni", version: "3.5", text: "Numero preso dall'archivio al momento della creazione, niente uscita dall'accesso se la rete è instabile, meno memoria per le copertine, il pulsante ZIP non resta più bloccato dopo un errore." },
  { date: "2026-12-22", app: "postcard-audiolibri", version: "1.8", text: "Correggere un titolo salva la copertina una volta sola; font caricati solo quando servono; collegamento automatico sui dispositivi nuovi." },
  { date: "2026-12-22", app: "audiolibri", version: "1.5", text: "Collegamento automatico anche sui dispositivi nuovi." },
  { date: "2026-12-22", app: "libreria", version: "1.5", text: "Si apre subito anche quando Google Fonts è lento; carattere disponibile anche senza rete." },
  { date: "2026-12-22", app: "nextmeal", version: "1.1", text: "Tolti i riferimenti a GymLog: il peso si gestisce da Impostazioni." },
  { date: "2026-12-21", app: "audiobook-card", version: "1.1", text: "Citazioni: colori coerenti su ogni carta. Sfondo, numero, virgolette, autore e filetto usano tutti la tinta della cornice del libro, automatica o scelta nel riquadro «Cornice»." },
  { date: "2026-12-21", app: "citazioni", version: "3.4", text: "Colori coerenti su ogni carta. Sfondo, numero, virgolette, autore e filetto usano tutti la tinta della cornice del libro, automatica o scelta nel riquadro «Cornice»." },
  { date: "2026-12-20", app: "audiobook-card", version: "1.0", text: "Postcard e Citazioni diventano un unico strumento con due sezioni. Carte con cornice di 2,5 mm (piena e colorata per le Postcard, avorio con filetto colorato per le Citazioni) e raggio interno di 1,5 mm per la raggiatrice da 4 mm; colore da una palette fissa di 10, il più vicino alla copertina o scelto per libro. Fogli A4 con abbondanza di 2 mm e segni di taglio." },
  { date: "2026-12-20", app: "citazioni", version: "3.3", text: "Diventa la sezione Citazioni di Audiobook card: cornice avorio con filetto colorato e fogli A4 con abbondanza." },
  { date: "2026-12-20", app: "postcard-audiolibri", version: "1.7", text: "Diventa la sezione Postcard di Audiobook card: cornice colorata e fogli A4 con abbondanza." },
  { date: "2026-12-20", app: "citazioni", version: "3.2.1", text: "«Importa dal Kobo» avvisa quando il Kobo non ha ancora salvato le ultime evidenziazioni nel suo database (le più recenti non verrebbero lette): consiglia di scollegarlo e ricollegarlo, oppure si può importare comunque." },
  { date: "2026-12-20", app: "toolbox", version: "3.11", text: "FilmShelf tolto dalla Toolbox: ora è un'app Android a sé. Il vecchio indirizzo (e l'icona sulla Home) mostra solo un avviso; i dati su Supabase non sono stati toccati." },
  { date: "2026-12-19", app: "citazioni", version: "3.2", text: "Carte: il filetto parte dal bordo alto della copertina, con autore e titolo sotto a distanze uguali. Sulla carta ora funzionano anche posizione verticale, «Autore e titolo» (in fondo o subito sotto la citazione), margini, dimensione di autore e titolo, virgolette in filigrana, copertina sopra il testo o come sfondo sfocato con velatura; la firma si nasconde perché finirebbe nel taglio. Template in uso: «Ripristina template» torna alle sue impostazioni e «Salva nel template» lo sovrascrive con quelle attuali, dopo una conferma." },
  { date: "2026-12-19", app: "citazioni", version: "3.1", text: "«Elimina citazione» nasconde la citazione senza cancellarla dall'archivio, così l'import dal Kobo non la fa più rientrare (quelle scritte a mano si cancellano davvero). Le evidenziazioni del Kobo di 1 o 2 parole vengono ignorate." },
  { date: "2026-12-18", app: "citazioni", version: "3.0.1", text: "Le citazioni già create mostrano sulla carta il loro numero; il numero provvisorio compare solo su quelle ancora da creare." },
  { date: "2026-12-18", app: "citazioni", version: "3.0", text: "Le citazioni diventano carte collezionabili 63×88 mm (Template A adattato, numero in un rettangolo smussato) con fogli A4 da 9 carte e bordo bianco di 4 mm, come le Postcard; copertine prese da Notion da sole. «Sostituisci l'archivio con questo file» riparte dall'Excel con numeri 1, 2, 3… (prima scarica una copia di sicurezza); dopo, dal Kobo entrano solo le evidenziazioni successive all'ultima citazione del file. Avviso su GitHub a ogni nuovo foglio completo." },
  { date: "2026-12-18", app: "postcard-audiolibri", version: "1.6", text: "Fogli A4 con un bordo bianco tra le carte (4 mm di base) per tagliarle col taglierino. Nuovo elenco «Fogli dei libri ascoltati»: 9 carte per foglio in ordine di N°, con le copertine prese da Notion da sole. Tolto il formato foto 10×15." },
  { date: "2026-12-17", app: "libreria", version: "1.4", text: "Dado accanto a «Filtri»: un tocco propone a caso un libro tra i possibili ascolti, rispettando i filtri scelti." },
  { date: "2026-12-17", app: "toolbox", version: "3.10", text: "Il backup globale include anche l'archivio delle Citazioni (testi, già create, numeri dei file) e i preferiti della Libreria." },
  { date: "2026-12-16", app: "libreria", version: "1.3", text: "Nella vista Elenco il voto si vede a stelline, come nella scheda di Sfoglia." },
  { date: "2026-12-16", app: "toolbox", version: "3.9", text: "Pulizia della repo: tolti i vecchi indirizzi di Guitar Tab Library e Music Theory e i file inutilizzati; una guida per ogni strumento. Nessuna funzione cambiata." },
  { date: "2026-12-15", app: "libreria", version: "1.2", text: "Ogni preferito ricorda anche il suo «Ordina per»; togliendolo torna l'ordine di prima." },
  { date: "2026-12-15", app: "libreria", version: "1.1", text: "Preferiti: un set di filtri si salva con un nome e si richiama con un tocco dalla riga in alto. Lo Stato ora si sceglie solo nei Filtri, come prima voce." },
  { date: "2026-12-15", app: "libreria", version: "1.0", text: "Prima versione: tutti gli audiolibri di Notion da sfogliare per copertina (carosello, griglia, elenco, scaffali), con ricerca, ordine e filtri sui campi di Notion. Si apre subito anche senza rete." },
  { date: "2026-12-14", app: "postcard-audiolibri", version: "1.5", text: "Nuovo formato «Carta 63×88 mm» per la stampa (300 dpi, abbondanza 3 mm, guide di taglio) e sezione «Stampa»: fogli foto 10×15 con 2 carte e fogli A4 3×3 con segni di taglio, in ZIP (A4 anche in PDF a dimensione reale). I formati 4:5 e Story non cambiano." },
  { date: "2026-12-14", app: "citazioni", version: "2.1", text: "Il numero nel nome dei file segue l'ordine di creazione: l'ultima creata è la 104, le nuove prendono 105, 106… alla prima creazione e lo tengono anche se ricreate." },
  { date: "2026-12-14", app: "citazioni", version: "2.0", text: "«Importa dal Kobo»: con il Kobo collegato al PC legge le evidenziazioni da solo, senza sito, txt e LLM. Le citazioni stanno in un archivio online: entrano solo le nuove, scaricare o copiare un'immagine la segna come creata e le già create restano consultabili e ricreabili. Il CSV funziona ancora e si può salvare nell'archivio." },
  { date: "2026-12-14", app: "postcard-audiolibri", version: "1.4", text: "I dati si caricano da soli da Notion (copia delle 03:00, come il Diario) e si apre già sull'ultimo ascolto: basta associare la copertina e scaricare. Il CSV manuale resta possibile." },
  { date: "2026-12-13", app: "total-guitar", version: "1.6", text: "In «I miei esercizi» c'è «Seleziona»: scegli più esercizi (anche tutti) ed eliminali insieme, senza aprirli uno a uno. Nessun cambiamento visibile per il resto: il codice di TabShelf e Guitar Trainer ora sta tutto dentro Total Guitar." },
  { date: "2026-12-13", app: "total-guitar", version: "1.5", text: "Fase 4: nuova scheda Progressi con riepilogo (minuti della settimana e degli ultimi 30 giorni, sessioni, esercizi completati), calendario dei minuti suonati, minuti per settimana, tempo per Path, progresso di ogni Path e di ogni esercizio nel tempo. I record degli esercizi del tool restano in «Esercizi del tool»." },
  { date: "2026-12-13", app: "toolbox", version: "3.8", text: "TabShelf e Guitar Trainer non sono più in home: sono dentro Total Guitar (i vecchi indirizzi e le icone salvate portano lì; dati e backup non cambiano)." },
  { date: "2026-12-13", app: "total-guitar", version: "1.4", text: "Sessione senza timer: la durata degli esercizi serve solo a comporre la routine. Su ogni esercizio resti quanto vuoi e passi al successivo con «Fatto» o «Salta»; in piccolo vedi il tempo trascorso sull'esercizio e nella sessione, solo come informazione. Niente più segnale a tempo scaduto." },
  { date: "2026-12-12", app: "toolbox", version: "3.7", text: "Backup globale aggiornato alla nuova struttura di Total Guitar (Path, esercizi, task)." },
  { date: "2026-12-12", app: "total-guitar", version: "1.3", text: "Nuova struttura dei percorsi: Path → Esercizi → Task, al posto di obiettivi e sottobiettivi. Un esercizio può stare in più Path e ha priorità, durata, collegamenti (esercizi del tool, tablature, link a YouTube e altri siti), metronomo, task e progresso (automatico da esercizi del tool, task e tablature, oppure a mano). Nuova scheda Percorsi con aggiunta veloce e «Da testo» per creare tutto da uno schema scritto (e copiarlo). La sessione mostra link e task da spuntare. Richiede di rilanciare supabase/total-guitar.sql: cancella obiettivi e catalogo della versione precedente." },
  { date: "2026-12-12", app: "total-guitar", version: "1.2", text: "Fase 3 di 4: nuova scheda Oggi (l'app si apre qui): scegli i minuti e ricevi la routine, calcolata da peso dei sottobiettivi, giorni dall'ultima volta e progresso, con «Cambia», «Togli» e «Rimescola». Sessione a un esercizio alla volta con timer già avviato (segnale a tempo scaduto, pausa, salta): esercizi interattivi dentro la sessione, tablature a schermo intero, esercizi liberi con metronomo; a «Fatto» una sola domanda (voto, BPM o livello). Riepilogo finale e «Hai ancora tempo?». Progresso e soglia nei sottobiettivi, progresso e prerequisiti nel catalogo." },
  { date: "2026-12-12", app: "total-guitar", version: "1.1", text: "Fase 2 di 4: nuova scheda Obiettivi (macrobiettivi e sottobiettivi con peso, filtro di tag della Libreria, soglia e traguardi raggiunti, riapribili) e «Il mio catalogo» negli Esercizi (esercizi interattivi con impostazioni fisse e liberi con istruzioni, metronomo e misura a scelta). Segnalibro durante un esercizio per salvarne le impostazioni. Obiettivo «Improvvisare col sistema CAGED» proposto al primo avvio. Richiede supabase/total-guitar.sql." },
  { date: "2026-12-12", app: "toolbox", version: "3.6", text: "Il backup globale include Total Guitar (obiettivi, catalogo, sessioni)." },
  { date: "2026-12-12", app: "total-guitar", version: "1.0", text: "Prima versione (fase 1 di 4): un'unica app con la Libreria di TabShelf e gli esercizi, i progressi e le impostazioni di Guitar Trainer, con gli stessi dati. TabShelf e Guitar Trainer restano disponibili finché Total Guitar non è completa." },
  { date: "2026-12-12", app: "tabshelf", version: "1.4", text: "Nessun cambiamento visibile: il collegamento a Supabase può essere condiviso con Total Guitar." },
  { date: "2026-12-12", app: "toolbox", version: "3.5", text: "Nuovo strumento Total Guitar nella sezione Chitarra." },
  { date: "2026-12-05", app: "nextmeal", version: "1.0", text: "Prima versione: catalogo dei cibi (tabella di circa 200 cibi comuni, prodotti di marca da Open Food Facts con ricerca o codice a barre, cibi a mano), pasti tipo, registrazione dei pasti a porzioni (piccola, normale, abbondante) con olio automatico a pranzo e cena, piano dei prossimi 3 pasti secondo fabbisogno, obiettivo e frequenze settimanali, diario con vista settimanale, backup. Richiede supabase/nextmeal.sql." },
  { date: "2026-12-05", app: "toolbox", version: "3.4", text: "Nuovo strumento NextMeal nella sezione Benessere; il backup globale include anche NextMeal." },
  { date: "2026-12-05", app: "gymlog", version: "1.10", text: "Barra in basso: tolta «Oggi» (l'app si apre sul Diario, che mostra gli avvisi di backup e peso) e aggiunta «Statistiche» dopo «Esercizi». In Statistiche gli interruttori Allenamenti e Attività scelgono cosa contare (almeno uno sempre acceso, scelta ricordata). L'allenamento si avvia dal menu ⋯ della sua scheda («Inizia l'allenamento»)." },
  { date: "2026-12-02", app: "guitar-trainer", version: "2.5", text: "Nuovo esercizio «Trova gradi» (Fretboard): ti dico un grado della scala e trovi tutte le sue posizioni sul manico muto, suonando (microfono) o toccando; tonalità, scala, shape o tutto il manico, gradi 1–7 (quelli che non esistono nella scala sono spenti), tempo totale ed errori salvati per ogni combinazione. In tutti gli esercizi i feedback non spostano più l'interfaccia: bordo verde/rosso con ✓/✗ in sovrapposizione e messaggi in uno spazio fisso." },
  { date: "2026-12-01", app: "guitar-trainer", version: "2.4", text: "Scale con metronomo: oltre a −5 e +5 ci sono i tasti −1 e +1 per regolare i BPM di un battito alla volta." },
  { date: "2026-12-01", app: "guitar-trainer", version: "2.3", text: "Progressi: la mappa dei punti deboli è separata per esercizio: con «Trova la nota» mostra solo le risposte di Trova la nota, con «Che nota è» solo quelle di Che nota è. Lo storico già registrato resta e viene diviso tra i due." },
  { date: "2026-11-30", app: "guitar-trainer", version: "2.2", text: "Trova la nota: compare solo la nota da trovare, grande al centro; la corda in gioco è più spessa sul manico; due domande di fila non chiedono mai la stessa nota (nemmeno enarmonica, es. G#/Ab), così col microfono la corda che vibra ancora non falsa la risposta." },
  { date: "2026-11-30", app: "gymlog", version: "1.9", text: "Tolte le circonferenze corporee e la sagoma: resta solo il peso corporeo (Altro → Peso corporeo) con grafico settimanale e promemoria dopo 15 giorni." },
  { date: "2026-11-30", app: "guitar-trainer", version: "2.1", text: "Pensato per il tablet: la sezione Manico si chiama Fretboard e i controlli sono più grandi. Numero di domande: 25, 50 o a scelta (in tutti gli esercizi); tempo medio per risposta in secondi e decimi. Trova la nota: niente «Non la so», si passa alla domanda dopo solo con la nota giusta. Corde chiamate 6 5 4 3 2 1 e niente nomi delle corde a inizio riga sul manico. Che nota è: i pulsanti vanno da A a G#/Ab. Scale con metronomo: pentatoniche in E, D, C, A, G shape, un solo clic uguale su ogni beat e «Note per beat» (1 o 2) al posto delle suddivisioni. Scale maggiori a memoria: 12 box da A a G#/Ab al posto di note e diesis/bemolle." },
  { date: "2026-11-29", app: "guitar-trainer", version: "2.0", text: "Music Theory diventa Guitar Trainer: al posto di lezioni e percorsi, 8 esercizi brevi (note sul manico anche col microfono, scale con metronomo, intervalli, accordi a orecchio, scale maggiori, accordi, gradi) con record personali, storico e mappa dei punti deboli." },
  { date: "2026-11-29", app: "toolbox", version: "3.3", text: "Il backup globale salva Guitar Trainer (sessioni, flashcard, impostazioni) al posto di Music Theory." },
  { date: "2026-11-29", app: "guitar-trainer", version: "1.4", text: "Music Theory: Tutti i percorsi e tutte le lezioni sono aperti da subito: si possono seguire nell'ordine che si preferisce. Oggi continua a proporre la prossima lezione di ogni percorso." },
  { date: "2026-11-29", app: "guitar-trainer", version: "1.3", text: "Music Theory: Accordi e armonia, secondo blocco: 24 lezioni sugli accordi di settima (maj7, 7, m7, semidiminuito), forme sulla 6ª, 5ª e sulle corde alte, accordi aperti, note guida e forme a tre note, sigle, sus e add9, blues di 12 battute (varianti, minore, quattro tonalità), ii – V – I, dominanti secondarie e collegamento delle forme. La verifica automatica ricalcola anche settime, blues e dominanti." },
  { date: "2026-11-29", app: "guitar-trainer", version: "1.2", text: "Music Theory: Niente più limite di 3 lezioni a settimana: la lezione successiva si apre appena completi la precedente (restano l'ordine e i requisiti). La sezione Manico si chiama ora Fretboard. Corretta l'etichetta del pulsante di ascolto sotto il manico, che mostrava i nomi delle note tra graffe, e il doppio elenco in Oggi quando si apre un nuovo percorso." },
  { date: "2026-11-29", app: "guitar-trainer", version: "1.1", text: "Music Theory: Percorso Accordi e armonia, primo blocco: 21 lezioni, dalle triadi (maggiore, minore, diminuita, aumentata, power chord) a forme aperte, barré, rivolti e triadi sulle corde alte, fino all'armonizzazione della scala maggiore, i gradi, i giri più comuni, il trasporto con il capotasto, il bVII del rock e le cadenze. La verifica automatica ora ricalcola anche accordi, gradi e progressioni." },
  { date: "2026-11-29", app: "toolbox", version: "3.2", text: "Il backup globale («Esporta tutto» / «Ripristina…») include anche Music Theory: lezioni completate, schede di ripasso e impostazioni; il ripristino aggiunge ciò che manca senza cancellare nulla." },
  { date: "2026-11-28", app: "guitar-trainer", version: "1.0", text: "Music Theory: Prima versione: percorsi Fondamenti (22 lezioni) e Orecchio (6), con Accordi e armonia e Improvvisazione in arrivo; quota di 3 lezioni nuove a settimana, ripassi a intervalli, manico interattivo con scale e accordi, suono sintetizzato, notazione C/Do. Richiede supabase/music-theory.sql." },
  { date: "2026-11-28", app: "citazioni", version: "1.4", text: "Nome dei file esportati nel formato «XX_Titolo Libro - Nome Autore»: maiuscole come nel file caricato e XX = numero di riga (la prima citazione è 1)." },
  { date: "2026-11-25", app: "audiolibri", version: "1.4", text: "Filtri molto più compatti: resta solo la voce «Filtri», che al tocco apre i controlli; tolti i pulsanti con i filtri predefiniti (Tutto, Anno corrente, ecc.)." },
  { date: "2026-11-24", app: "filmshelf", version: "1.8", text: "Filtro «Tag» in Visti: premendo «Applica» senza scegliere alcun tag si vedono i film senza tag («Azzera» toglie il filtro)." },
  { date: "2026-11-22", app: "toolbox", version: "3.1", text: "Nuova sezione «Backup e ripristino» in home: «Esporta tutto» crea un unico file .zip con i dati di GymLog, FilmShelf, TabShelf (file delle tablature compresi) e le impostazioni di Diario, Citazioni e Postcard; «Ripristina…» lo rilegge scegliendo cosa recuperare, con controlli preliminari (spazio incluso) e copia di sicurezza di ciò che verrebbe sostituito. FilmShelf e TabShelf vengono solo integrati: niente viene cancellato." },
  { date: "2026-11-22", app: "filmshelf", version: "1.7", text: "«Dove» diventa «Tag»: nel modulo Visto il «+» crea nuovi tag; nuova sezione Statistiche «Film visti per tag»; in Visti il pulsante «Tag» filtra per uno o più tag. Richiede di rieseguire supabase/filmshelf.sql (schema 2)." },
  { date: "2026-11-22", app: "filmshelf", version: "1.6", text: "Altro → «Importa» unico: si sceglie tra «Importa da Letterboxd» (procedura invariata) e «Importa da CSV»." },
  { date: "2026-11-22", app: "filmshelf", version: "1.5", text: "Altro → «Importa da CSV»: ripristina i film da un file nel formato di «Esporta CSV», con riepilogo prima di importare; i film già presenti non vengono toccati e quelli senza id TMDB vengono segnalati." },
  { date: "2026-11-22", app: "filmshelf", version: "1.4", text: "Altro → «Elimina tutti i film»: svuota l'archivio (visti e watchlist) dopo un avviso che l'operazione è irreversibile, per poter reimportare un CSV da zero." },
  { date: "2026-11-22", app: "filmshelf", version: "1.3", text: "Voto sulle locandine della griglia più grande e ben visibile: box viola con numero bianco in basso a destra." },
  { date: "2026-11-22", app: "toolbox", version: "3.0", text: "Nuova identità visiva «Ciottolo» per home e strumenti: font Atkinson Hyperlegible Next, superfici morbide senza bordi, colore della categoria come velatura, barra in basso sospesa. Regole per i nuovi strumenti in docs/IDENTITA-VISIVA.md." },
  { date: "2026-11-22", app: "audiolibri", version: "1.3", text: "Veste grafica «Ciottolo»." },
  { date: "2026-11-22", app: "citazioni", version: "1.3", text: "Veste grafica «Ciottolo»." },
  { date: "2026-11-22", app: "postcard-audiolibri", version: "1.3", text: "Veste grafica «Ciottolo»." },
  { date: "2026-11-22", app: "tabshelf", version: "1.3", text: "Veste grafica «Ciottolo»." },
  { date: "2026-11-22", app: "gymlog", version: "1.8", text: "Veste grafica «Ciottolo»: barra in basso sospesa, spunte nel colore della categoria." },
  { date: "2026-11-22", app: "filmshelf", version: "1.2", text: "Veste grafica «Ciottolo»: barra in basso sospesa." },
  { date: "2026-11-21", app: "toolbox", version: "2.0", text: "Nuova veste grafica comune a tutti gli strumenti (stile «Strumento»: Inter Tight e JetBrains Mono, filetti sottili, colore della categoria come segnale). Tema chiaro di base e tema scuro dal pulsante, valido per tutte le app." },
  { date: "2026-11-21", app: "audiolibri", version: "1.2", text: "Nuova veste grafica della Toolbox; il tema chiaro/scuro è quello comune (pulsante in alto e Impostazioni)." },
  { date: "2026-11-21", app: "citazioni", version: "1.2", text: "Nuova veste grafica della Toolbox; pulsante del tema comune." },
  { date: "2026-11-21", app: "postcard-audiolibri", version: "1.2", text: "Nuova veste grafica della Toolbox; pulsante del tema comune." },
  { date: "2026-11-21", app: "tabshelf", version: "1.2", text: "Nuova veste grafica della Toolbox e tema scuro (pulsante nella barra in alto)." },
  { date: "2026-11-21", app: "gymlog", version: "1.7", text: "Nuova veste grafica della Toolbox e tema scuro (pulsante in alto a destra)." },
  { date: "2026-11-21", app: "filmshelf", version: "1.1", text: "Nuova veste grafica della Toolbox e tema scuro (pulsante in alto a destra)." },
  { date: "2026-11-21", app: "filmshelf", version: "1.0", text: "Prima versione: ricerca dei film su TMDB e aggiunta tra i visti (data, voto, luoghi, note) o in watchlist; griglia, lista e schede con ricerca e ordinamento; scheda del film con modifica ed eliminazione; statistiche; esporta CSV; import una tantum da Letterboxd. Richiede supabase/filmshelf.sql e una chiave TMDB." },
  { date: "2026-11-21", app: "tabshelf", version: "1.1", text: "Tasto «Azzera filtri» sempre a portata; link facoltativo (URL + nome) per ogni immagine; in Visualizza il tasto «i» apre note (modificabili) e link. Richiede di rilanciare apps/tabshelf/supabase/setup.sql (schema 3)." },
  { date: "2026-11-21", app: "toolbox", version: "1.5", text: "Rimossa la sezione «In evidenza» dalla home." },
  { date: "2026-11-21", app: "toolbox", version: "1.4", text: "Registro delle versioni: di default mostra solo le ultime 3 voci, con il pulsante «Mostra tutto» per vedere lo storico." },
  { date: "2026-11-21", app: "gymlog", version: "1.6", text: "Schede degli allenamenti più compatte, nodo espandibile «Istruzioni» (come si esegue, errori da evitare, video) anche durante l'allenamento; campi rinominati; tolte le scritte «null» dai fogli di scelta." },
  { date: "2026-11-15", app: "gymlog", version: "1.5", text: "Misure corporee (Altro → Misure corporee): peso e circonferenze del lato destro con sagoma e istruzioni, un grafico, storico e promemoria dopo 15 giorni (peso) e 30 (circonferenze). Richiede di rilanciare supabase/gymlog.sql (schema 4)." },
  { date: "2026-11-15", app: "gymlog", version: "1.4", text: "Fase 5: backup (esporta in JSON e CSV per Excel, ripristino sicuro) con avviso se manca da più di 30 giorni." },
  { date: "2026-11-15", app: "gymlog", version: "1.3", text: "Fase 4: timer di riposo sempre visibile con preset, schermo sempre acceso, installazione sulla Home, statistiche." },
  { date: "2026-11-15", app: "gymlog", version: "1.2", text: "Fase 3: esecuzione dell'allenamento, «Allenamento completato» con stelline, diario a calendario/elenco, attività (es. Corsa), cosa allenare oggi." },
  { date: "2026-11-15", app: "gymlog", version: "1.1", text: "Fase 2: gruppi di esercizi e allenamenti con serie, ripetizioni, peso e riscaldamento; duplica; ordine trascinabile." },
  { date: "2026-11-15", app: "gymlog", version: "1.0", text: "Prima versione (fase 1): database degli esercizi, gruppi muscolari e attrezzi personalizzabili, cestino." },
  { date: "2026-11-15", app: "toolbox", version: "1.3", text: "Nuova sezione Benessere con GymLog." },
  { date: "2026-11-14", app: "toolbox", version: "1.2", text: "Accesso unico con email e password dalla home: vale per tutte le app." },
  { date: "2026-11-14", app: "audiolibri", version: "1.1", text: "Carica i dati dal cloud (sincronizzati ogni notte da Notion). Il CSV manuale resta disponibile." },
  { date: "2026-11-14", app: "citazioni", version: "1.1", text: "Si apre dopo l'accesso dalla home." },
  { date: "2026-11-14", app: "postcard-audiolibri", version: "1.1", text: "Si apre dopo l'accesso dalla home." },
  { date: "2026-11-14", app: "toolbox", version: "1.1", text: "Nuova icona del sito (valigetta della Toolbox)." },
  { date: "2026-11-14", app: "toolbox", version: "1.0", text: "Versione degli strumenti sulle card e registro delle versioni." },
  { date: "2026-11-14", app: "tabshelf", version: "1.0", text: "Prima versione: tag in categorie, caricamento dal PC, visualizzazione per tablet, raccolte preferite, backup. Sostituisce Guitar Tab Library." },
  { date: "2026-11-14", app: "audiolibri", version: "1.0", text: "Versione di partenza registrata." },
  { date: "2026-11-14", app: "citazioni", version: "1.0", text: "Versione di partenza registrata." },
  { date: "2026-11-14", app: "postcard-audiolibri", version: "1.0", text: "Versione di partenza registrata." }
];
