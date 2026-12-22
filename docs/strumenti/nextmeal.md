# NextMeal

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
- **Peso:** è nella tabella `gym_measurements`, creata da GymLog (ritirato, i dati restano): si legge l'ultima riga con peso e si scrive
  quella di oggi. Se la tabella non c'è, il peso va in `nm_settings.weight_kg`.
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
