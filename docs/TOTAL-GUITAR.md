# Total Guitar — progetto

App unica per la chitarra dentro il toolkit. Unisce TabShelf (libreria di tablature), Guitar Trainer (esercizi interattivi) e un nuovo motore che a ogni sessione decide cosa esercitare e per quanto tempo.

Stato: progetto approvato il 12/12/2026, realizzato a fasi con una pull request per fase. Fase 1 (Libreria + Esercizi nella stessa app): versione 1.0. Fase 2 (Obiettivi, catalogo, database): versione 1.1. Fase 3 (Oggi, motore della routine, sessione): versione 1.2. Nuova struttura Path → Esercizi → Task (al posto di obiettivi e sottobiettivi): versione 1.3. Sessione senza timer a scalare: versione 1.4. Fase 4 (Progressi; TabShelf e Guitar Trainer tolti dalla home): versione 1.5. Selezione multipla in «I miei esercizi» e codice di TabShelf e Guitar Trainer spostato dentro Total Guitar: versione 1.6. Esercizio «Suona il brano»: versione 1.7. Prima nota mostrata e tasti per ricominciare: versione 1.8.

---

## 1. Decisioni prese

- **Nome:** Total Guitar. È un'app del toolkit nella categoria «chitarra», in `apps/total-guitar/`.
- **Sostituisce TabShelf e Guitar Trainer.** Dalla 1.5 non sono più in home (`hidden: true` in `assets/js/apps.js`); i loro `index.html` portano a Total Guitar con la stessa schermata e i loro service worker si disattivano. Dalla 1.6 il loro codice sta dentro Total Guitar: `apps/total-guitar/js/tabshelf/` e `js/trainer/` (test in `test/trainer/`, stili sorgente in `tools/sorgenti/`, database di TabShelf in `supabase/tabshelf.sql`); nelle vecchie cartelle restano solo reindirizzamento e service worker.
- **Dati esistenti tenuti tutti:** tab, file, tag, raccolte e storico del Trainer. Total Guitar usa lo stesso Supabase e legge le tabelle che ci sono già, quindi non c'è nessun trasloco.
- **Tecnologia e stile:** stessa tecnologia del toolkit (niente build, login unico, prima tablet poi Supabase). Stile «Ciottolo» con tema chiaro e scuro.
- **Uso:** soprattutto da tablet. Va bene che sia sempre online.
- **Durata della sessione:** la decidi all'inizio. A fine sessione arriva «Hai ancora tempo?».
- **Ordine degli esercizi:** mix libero, con un po' di casualità ma sempre a favore dell'efficacia.
- **Struttura (dal 12/12/2026, versione 1.3):** Path → Esercizi → Task. Un esercizio può stare in più Path. Ripartito da zero: obiettivi e sottobiettivi della versione 1.1 non esistono più.
- **Esercizio completato:** esce dalla rotazione e compare tra i traguardi con la data. Si può riaprire.
- **Niente streak, promemoria od obiettivi settimanali.**
- **Statistiche:** calendario con i minuti più l'andamento nel tempo.

---

## 2. Sezioni dell'app

Le schede in basso (su PC a lato) sono:

1. **Oggi.** Scegli i minuti, vedi la routine proposta, la avvii.
2. **Libreria.** Tutto TabShelf: caricamento, tag, cestino, visualizzazione a schermo intero.
3. **Esercizi.** I drill interattivi del Trainer (si possono fare anche fuori dalla sessione) e «I miei esercizi» (tutti gli esercizi dei percorsi).
4. **Percorsi.** Path, esercizi, task, «Da testo» e traguardi (esercizi completati).
5. **Progressi.** Calendario, grafici, record (quelli del Trainer restano).

Le impostazioni (notazione, microfono, durate di default, backup) stanno nel menu.

---

## 3. Path, esercizi e task

- **Path:** dove vuoi arrivare (es. «Improvvisare con il CAGED»). Nome, descrizione, attivo o in pausa (un Path in pausa non entra nella routine), ordine.
- **Esercizio:** il pezzo da allenare (es. «Studio delle forme», «Wish You Were Here»). Può stare in **più Path**. Campi:
  - titolo, note;
  - **priorità** 1–5 (quanto spesso esce nella routine), durata minima e massima (di default 5–15 minuti);
  - **collegamenti**, quanti se ne vuole: un esercizio del tool (drill di Guitar Trainer con le sue impostazioni e, per «Scale con metronomo», il BPM obiettivo), una tablatura della Libreria (collegata a mano), un link esterno (YouTube, pagine di altri siti) con etichetta;
  - metronomo durante l'esercizio (BPM di partenza), facoltativo;
  - progresso a mano (0–100%), usato solo se l'esercizio non ha una misura automatica;
  - stato: attivo o **completato** (esce dalla routine, va tra i traguardi, si può riaprire).
- **Task:** checklist dell'esercizio, facoltativa (es. impara la canzone → registrati → carica su YouTube). Si spuntano dalla scheda dell'esercizio o durante la sessione.
- Le tablature **non** entrano più per tag: si collegano a mano all'esercizio.

## 4. Come si definisce la struttura

Scheda **Percorsi**:

- **Ad albero:** l'elenco dei Path (con progresso e ordine); dentro un Path i suoi esercizi (priorità, task fatti, collegamenti, progresso, «anche in» altri Path). Aggiunta veloce: titolo + Invio. Si può aggiungere anche un esercizio esistente. Toccando un esercizio si apre la sua scheda completa (Path come chip, collegamenti, task con aggiunta veloce, routine, progresso, note, stato), che si salva tutta insieme.
- **Da testo:** si incolla uno schema e l'app crea tutto in una volta (riusa Path ed esercizi con lo stesso nome e aggiunge solo quello che manca). «Copia come testo» fa il contrario.

```
# Nome del Path
descrizione del Path (righe semplici sotto il #)
## Titolo dell'esercizio
> note dell'esercizio
Etichetta: https://…      (link)
- task
- [x] task già fatto
```

Collegamenti a esercizi del tool e tablature non hanno una forma testuale: si aggiungono dalla scheda dell'esercizio. Durante un esercizio del tool, il segnalibro in alto crea un esercizio già collegato con le impostazioni attuali.

---

## 5. Come si calcola il progresso (0–100%)

Il progresso di un esercizio è la **media delle fonti che ha**:

- **esercizi del tool collegati** (media):
  - quiz: precisione media delle ultime 3 sessioni con quelle impostazioni;
  - metronomo: BPM record ÷ BPM obiettivo (di default 100);
  - flashcard (scale maggiori): percentuale di carte padroneggiate;
- **task:** fatti ÷ totali;
- **tablature collegate** (media): padronanza 1 → 0%, 2 → 25%, 3 → 50%, 4 → 75%, 5 → 100%; senza voto 0%.

Se l'esercizio non ha nessuna di queste fonti vale il **progresso a mano** (lo chiede anche «Fatto»). Progresso di un Path = media dei suoi esercizi.

---

## 6. Il motore della routine

### Punteggio di ogni esercizio candidato

```
punteggio = priorità × attesa × lacuna × caso
```

- **priorità:** quella dell'esercizio (1–5).
- **attesa** = giorni dall'ultima volta ÷ intervallo ideale, con un massimo di 3.
  - L'intervallo ideale va da 1 giorno (progresso 0%) a 7 giorni (progresso 100%): più lo sai fare, più torna di rado.
  - Un esercizio mai fatto vale 1,5. Al massimo **1 esercizio nuovo per sessione**, per non disperdersi.
- **lacuna** = 0,3 + 0,7 × (1 − progresso). Non arriva mai a zero, quindi anche le cose che sai fare tornano ogni tanto.
- **caso:** un numero a caso tra 0,85 e 1,15.

Candidati: esercizi attivi (non completati) che stanno in almeno un Path attivo. Conta come «ultima volta» anche un drill collegato fatto fuori dalla sessione.

### Come riempie i minuti

1. Ordina i candidati per punteggio.
2. Prende il primo e gli assegna la sua durata media (a metà tra minima e massima): meglio pochi esercizi fatti bene che tanti spezzoni.
3. Per varietà, gli altri esercizi dello stesso Path vedono il punteggio moltiplicato per 0,6. Poi ripete il passo 2 finché ci sono minuti.
4. Quando non entra più nessun esercizio alla durata media, riempie gli ultimi minuti con esercizi alla durata minima.
5. I minuti avanzati vanno agli esercizi scelti in proporzione al punteggio, senza superare la durata massima di ciascuno.
6. Se il tempo è meno della durata minima del primo esercizio, gli dà tutto il tempo.
7. Ordine nella sessione: prima gli esercizi con un esercizio del tool collegato (tecnica), poi quelli con tablature, poi gli altri.

**Durata di default** di un esercizio nuovo: 5–15 minuti (modificabile per ogni esercizio).

### Prima di iniziare

La routine si può ritoccare:

- **«Cambia»** su un esercizio: lo sostituisce con il miglior candidato successivo.
- **«Togli»**: libera i suoi minuti, che vanno ridistribuiti.

### «Hai ancora tempo?»

Indichi i minuti in più. Il motore rifà il calcolo escludendo gli esercizi già fatti oggi e li aggiunge alla stessa sessione.

---

## 7. La sessione (modalità concentrazione)

- Schermo intero, sempre acceso. Un esercizio alla volta, con il Path scritto sotto.
- **Nessun timer a scalare** (dalla versione 1.4): la durata serve solo al motore per comporre la routine. Su un esercizio si resta quanto si vuole e si passa al successivo solo con «Fatto» o «Salta». In piccolo si vedono il tempo trascorso sull'esercizio e nella sessione, solo come informazione (finiscono nelle statistiche).
- Per ogni esercizio si vede tutto quello che ha, **dentro** la sessione: note, link esterni (si aprono in una nuova scheda), task da spuntare, tablature (visualizzatore di TabShelf a schermo intero), metronomo ed esercizi del tool (girano nella pagina con le impostazioni salvate; se sono più d'uno si sceglie quale).
- **«Fatto»** chiede solo quello che serve: il voto delle tablature collegate e, se l'esercizio non ha una misura automatica, a che punto sei (0–100%). Gli esercizi del tool misurano da soli.
- Si può anche **«Salta»**: niente penalità, l'esercizio torna candidato la volta dopo.
- Una piccola «Pausa» ferma il conteggio dei tempi (succede da sola uscendo dalla sessione); la ✕ in alto termina la sessione.
- **Fine sessione:** riepilogo (minuti, esercizi fatti, progressi cambiati), poi «Hai ancora tempo?».

---

## 8. Progressi e statistiche

- **Calendario mensile** con i minuti suonati per giorno.
- **Andamento:** minuti per settimana nel tempo.
- **Tempo per Path** nell’ultimo mese.
- **Progresso dei Path** nel tempo, una linea ciascuno.
- **Per ogni esercizio:** curva del valore (BPM, precisione, voto). I record del Trainer restano.
- **Traguardi:** esercizi completati con la data, e il pulsante «Riapri» (nella scheda Percorsi; il Riepilogo ne mostra il numero).

Realizzato nella 1.5 (`js/stats.js`, `js/tg-charts.js`, `js/views/statistiche.js`): la scheda Progressi ha «Riepilogo» (numeri principali, calendario con i minuti per giorno, minuti per settimana nelle ultime 12 settimane, tempo per Path negli ultimi 30 giorni, un grafico di progresso per ogni Path, curva di un esercizio a scelta) ed «Esercizi del tool» (i progressi di Guitar Trainer con i record). Minuti = minuti effettivi delle sessioni di Total Guitar; un esercizio in più Path divide il suo tempo tra di loro; il progresso nel tempo viene dal progresso registrato a ogni «Fatto».

---

## 9. Dati (Supabase)

### Tabelle già esistenti, usate così come sono

- TabShelf: `categories`, `tags`, `documents`, `document_tags`, `collections` e lo storage dei file.
- Guitar Trainer: `guitartrainer_sessioni`, `guitartrainer_stato`. I drill continuano a scrivere qui, così record e storico restano intatti.

### Tabelle di Total Guitar (prefisso `totalguitar_`, stessa sicurezza RLS delle altre; schema versione 2)

| Tabella | Contenuto |
|---|---|
| `totalguitar_path` | Path: nome, descrizione, attivo, ordine |
| `totalguitar_esercizi` | esercizi: titolo, note, priorità, durata min/max, stato e data di completamento, progresso a mano, collegamenti (jsonb: drill con preset, tab, url), metronomo |
| `totalguitar_path_esercizi` | in quali Path sta ogni esercizio, con l'ordine |
| `totalguitar_task` | task di un esercizio: titolo, fatto e quando, ordine |
| `totalguitar_sessioni` | inizio, fine, minuti previsti e minuti effettivi |
| `totalguitar_esecuzioni` | sessione, esercizio, minuti, progresso a fine esercizio, metriche (jsonb), nota, saltato sì/no, collegamento alla riga del Trainer |

Path ed esercizi hanno il cestino (`deleted_at`). Lo script `supabase/total-guitar.sql` cancella le tabelle della versione 1 (obiettivi, sottobiettivi…) se le trova; rilanciato dopo non cancella nulla. Il backup della home ha un adattatore per Total Guitar (formato 2) che include tutte queste tabelle.

---

## 10. Piano di lavoro (una pull request per fase)

| Fase | Contenuto | Cosa devi fare tu |
|---|---|---|
| **1. Fondamenta** | `apps/total-guitar` con login, stile e schede. Libreria = TabShelf integrata, Esercizi = drill del Trainer integrati. Le vecchie app restano in home. | Unire la PR e provare da tablet |
| **2. Obiettivi ed esercizi** | Tabelle nuove (SQL), sezione Obiettivi, esercizi liberi e preset, obiettivo CAGED precaricato (sostituito nella 1.3 dalla struttura Path → Esercizi → Task) | Lanciare lo script SQL su Supabase (da PC, ti guido io), unire la PR |
| **3. Motore e sessione** | Scheda Oggi, calcolo della routine, modalità concentrazione, «Hai ancora tempo?» | Unire la PR e fare qualche sessione di prova |
| **4. Progressi** | Calendario, grafici, traguardi. TabShelf e Guitar Trainer tolti dalla home (i dati restano; i vecchi indirizzi portano a Total Guitar). Fatto nella 1.5 | Unire la PR |

---

## 11. Punti aperti (si decidono strada facendo)

- Valori delle formule (intervalli, pesi, soglia 80%): sono una base da tarare dopo qualche settimana d'uso.
- Revisione periodica con Claude: esportare un riepilogo testuale di progressi e note da incollare in chat, per rivedere pesi ed esercizi ogni 2–4 settimane.
