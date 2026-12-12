# Total Guitar — progetto

App unica per la chitarra dentro il toolkit. Unisce TabShelf (libreria di tablature), Guitar Trainer (esercizi interattivi) e un nuovo motore che a ogni sessione decide cosa esercitare e per quanto tempo.

Stato: progetto approvato il 12/12/2026, realizzato a fasi con una pull request per fase. Fase 1 (Libreria + Esercizi nella stessa app): versione 1.0. Fase 2 (Obiettivi, catalogo, database): versione 1.1. Fase 3 (Oggi, motore della routine, sessione): versione 1.2.

---

## 1. Decisioni prese

- **Nome:** Total Guitar. È un'app del toolkit nella categoria «chitarra», in `apps/total-guitar/`.
- **Sostituisce TabShelf e Guitar Trainer.** Le due app restano in home finché Total Guitar non è collaudata, poi spariscono dalla home.
- **Dati esistenti tenuti tutti:** tab, file, tag, raccolte e storico del Trainer. Total Guitar usa lo stesso Supabase e legge le tabelle che ci sono già, quindi non c'è nessun trasloco.
- **Tecnologia e stile:** stessa tecnologia del toolkit (niente build, login unico, prima tablet poi Supabase). Stile «Ciottolo» con tema chiaro e scuro.
- **Uso:** soprattutto da tablet. Va bene che sia sempre online.
- **Durata della sessione:** la decidi all'inizio. A fine sessione arriva «Hai ancora tempo?».
- **Ordine degli esercizi:** mix libero, con un po' di casualità ma sempre a favore dell'efficacia.
- **Sottobiettivo raggiunto:** esce dalla rotazione e compare tra i traguardi con la data. Si può riaprire.
- **Niente streak, promemoria od obiettivi settimanali.**
- **Statistiche:** calendario con i minuti più l'andamento nel tempo.

---

## 2. Sezioni dell'app

Le schede in basso (su PC a lato) sono:

1. **Oggi.** Scegli i minuti, vedi la routine proposta, la avvii.
2. **Libreria.** Tutto TabShelf: caricamento, tag, cestino, visualizzazione a schermo intero.
3. **Esercizi.** Catalogo di tutti gli esercizi: i drill interattivi del Trainer (si possono fare anche fuori dalla sessione, come oggi) e gli esercizi liberi creati da te.
4. **Obiettivi.** Macrobiettivi, sottobiettivi, pesi e traguardi raggiunti.
5. **Progressi.** Calendario, grafici, record (quelli del Trainer restano).

Le impostazioni (notazione, microfono, durate di default, backup) stanno nel menu.

---

## 3. Un solo concetto: l'esercizio

Ogni cosa che si può esercitare è un esercizio, in una di tre varianti.

| Variante | Cos'è | Esempio | Come si misura |
|---|---|---|---|
| **Interattivo** | Un drill del Trainer con impostazioni fisse (preset) | Scale con metronomo, pentatonica minore, shape 2 | Automatico, dalle metriche del drill |
| **Tablatura** | Un documento della Libreria | Lick blues in La, forma E | Voto di padronanza 1–5 (già in TabShelf) |
| **Libero** | Istruzioni scritte con timer e metronomo | Improvvisa su base in La solo in forma A | A scelta: BPM, voto 1–5 o livelli |

Le **tablature non vanno duplicate.** Ogni documento della Libreria è già un esercizio candidato. Se i suoi tag corrispondono a un sottobiettivo attivo, entra in rotazione da solo.

I **tag** sono quelli di TabShelf (categorie e valori) e valgono anche per gli esercizi interattivi e liberi.

---

## 4. Obiettivi e sottobiettivi

- **Macrobiettivo:** nome, descrizione, attivo sì/no. Se ne possono avere più di uno attivo.
- **Sottobiettivo:** appartiene a un macrobiettivo e ha questi campi:
  - nome;
  - peso da 1 a 5;
  - **filtro di tag**, con le stesse regole delle raccolte di TabShelf: AND tra categorie, OR dentro la stessa categoria, esclusioni;
  - esercizi aggiunti a mano, oltre a quelli del filtro;
  - soglia di raggiungimento (di default 80%);
  - stato: attivo, raggiunto (con data) o riaperto.
- **Un filtro senza tag inclusi non prende nulla** (al contrario di TabShelf, dove mostra tutto): così un sottobiettivo nuovo non contiene tutta la libreria.
- **Progresso del sottobiettivo** = media del progresso dei suoi esercizi.
- **Raggiungimento:** quando il progresso supera la soglia, l'app propone «Segnare come raggiunto?». Decidi tu. Una volta raggiunto, il sottobiettivo esce dalla rotazione. Un esercizio che appartiene anche a un altro sottobiettivo attivo continua a uscire per quello.

### Prerequisiti

Facoltativi, per singolo esercizio: «sbloccato quando l'esercizio X arriva al Y%». Finché non è sbloccato non viene proposto, e nel catalogo compare con un lucchetto.

### Primo obiettivo precaricato (proposta, modificabile)

**Improvvisare agevolmente col sistema CAGED.**

| Sottobiettivo | Peso | Esercizi di partenza |
|---|---|---|
| Le 5 forme (box) | 5 | Scale con metronomo, pentatonica minore, shape 1–5 (un preset per shape) |
| Gradi dentro le forme | 4 | Trova gradi con le shape: toniche, poi 3ª e 5ª |
| Note sul manico | 3 | Trova la nota, Che nota è |
| Collegare le forme | 3 | Scale con metronomo su tutto il manico; libero: «scendi e sali tra due forme vicine» |
| Lick per forma | 4 | Tablature con tag tipo: lick + CAGED |
| Improvvisazione applicata | 4 | Libero: «improvvisa su base, solo forma X», con la forma che ruota |

---

## 5. Come si calcola il progresso (0–100%)

- **Interattivo, quiz:** precisione media delle ultime 3 sessioni con quel preset.
- **Interattivo, metronomo:** BPM record ÷ BPM obiettivo del preset (di default 100).
- **Interattivo, flashcard** (scale maggiori): percentuale di carte padroneggiate, che il Trainer calcola già.
- **Tablatura:** padronanza 1 → 0%, 2 → 25%, 3 → 50%, 4 → 75%, 5 → 100%. Senza voto è 0%.
- **Libero:** BPM ÷ BPM obiettivo, oppure voto (come per le tab), oppure livello raggiunto ÷ livelli totali.

---

## 6. Il motore della routine

### Punteggio di ogni esercizio candidato

```
punteggio = peso × attesa × lacuna × caso
```

- **peso:** il peso del sottobiettivo. Se l'esercizio appartiene a più sottobiettivi conta il più alto.
- **attesa** = giorni dall'ultima volta ÷ intervallo ideale, con un massimo di 3.
  - L'intervallo ideale va da 1 giorno (progresso 0%) a 7 giorni (progresso 100%): più lo sai fare, più torna di rado.
  - Un esercizio mai fatto vale 1,5. Al massimo **1 esercizio nuovo per sessione**, per non disperdersi.
- **lacuna** = 0,3 + 0,7 × (1 − progresso). Non arriva mai a zero, quindi anche le cose che sai fare tornano ogni tanto.
- **caso:** un numero a caso tra 0,85 e 1,15.

Conta come «ultima volta» anche un drill fatto fuori dalla sessione.

### Come riempie i minuti

1. Ordina i candidati per punteggio.
2. Prende il primo e gli assegna la sua durata media (a metà tra minima e massima): meglio pochi esercizi fatti bene che tanti spezzoni.
3. Per varietà, gli altri esercizi dello stesso sottobiettivo vedono il punteggio moltiplicato per 0,6. Poi ripete il passo 2 finché ci sono minuti.
4. Quando non entra più nessun esercizio alla durata media, riempie gli ultimi minuti con esercizi alla durata minima.
5. I minuti avanzati vanno agli esercizi scelti in proporzione al punteggio, senza superare la durata massima di ciascuno.
6. Se il tempo è meno della durata minima del primo esercizio, gli dà tutto il tempo.
7. Ordine nella sessione: prima gli esercizi interattivi (tecnica), poi le tablature, poi gli esercizi liberi (applicazione).

**Durate di default** (modificabili per ogni esercizio):

| Variante | Minima | Massima |
|---|---|---|
| Interattivo | 3 min | 10 min |
| Tablatura | 5 min | 15 min |
| Libero | 5 min | 15 min |

### Prima di iniziare

La routine si può ritoccare:

- **«Cambia»** su un esercizio: lo sostituisce con il miglior candidato successivo.
- **«Togli»**: libera i suoi minuti, che vanno ridistribuiti.

### «Hai ancora tempo?»

Indichi i minuti in più. Il motore rifà il calcolo escludendo gli esercizi già fatti oggi e li aggiunge alla stessa sessione.

---

## 7. La sessione (modalità concentrazione)

- Schermo intero, sempre acceso. Un esercizio alla volta, con il sottobiettivo scritto sotto.
- **Timer a scalare** già avviato. Allo scadere suona un segnale leggero ma non interrompe: decidi tu quando passare oltre.
- Il contenuto si apre **dentro** la sessione:
  - interattivo → il drill del Trainer con il preset già impostato; i quiz ripartono finché c'è tempo;
  - tablatura → il visualizzatore di TabShelf (zoom, nascondi interfaccia);
  - libero → istruzioni più metronomo.
- **«Fatto»** apre un'unica domanda rapida, precompilata con l'ultimo valore: BPM raggiunti, voto o livello. Per i drill interattivi non chiede niente, perché misurano da soli.
- Si può anche **«Salta»**: niente penalità, l'esercizio torna candidato la volta dopo.
- Ci sono pausa e «Termina sessione».
- **Fine sessione:** riepilogo (minuti, esercizi fatti, progressi cambiati), poi «Hai ancora tempo?».

---

## 8. Progressi e statistiche

- **Calendario mensile** con i minuti suonati per giorno.
- **Andamento:** minuti per settimana nel tempo.
- **Tempo per sottobiettivo** nell'ultimo mese.
- **Progresso dei sottobiettivi** nel tempo, una linea ciascuno.
- **Per ogni esercizio:** curva del valore (BPM, precisione, voto). I record del Trainer restano.
- **Traguardi:** sottobiettivi raggiunti con la data, e il pulsante «Riapri».

---

## 9. Dati (Supabase)

### Tabelle già esistenti, usate così come sono

- TabShelf: `categories`, `tags`, `documents`, `document_tags`, `collections` e lo storage dei file.
- Guitar Trainer: `guitartrainer_sessioni`, `guitartrainer_stato`. I drill continuano a scrivere qui, così record e storico restano intatti.

### Tabelle nuove (prefisso `totalguitar_`, stessa sicurezza RLS delle altre)

| Tabella | Contenuto |
|---|---|
| `totalguitar_obiettivi` | macrobiettivi: nome, descrizione, attivo, ordine |
| `totalguitar_sottobiettivi` | obiettivo, nome, peso, filtro (jsonb), aggiunti a mano (`extra` jsonb: esercizi o tab), soglia, stato, raggiunto_il, ordine |
| `totalguitar_esercizi` | esercizi interattivi e liberi: titolo, variante, drill + preset (jsonb), istruzioni, tipo di misura, obiettivo (es. BPM), livelli, durata min/max, tag della Libreria (`tag_ids`), prerequisiti |
| `totalguitar_tab_impostazioni` | solo se servono: durate personalizzate di una tablatura |
| `totalguitar_sessioni` | inizio, fine, minuti previsti e minuti effettivi |
| `totalguitar_esecuzioni` | sessione, esercizio o documento, sottobiettivo, minuti, valore, metriche (jsonb), saltato sì/no, collegamento alla riga del Trainer |

Ogni tabella nuova ha il cestino (`deleted_at`), come in TabShelf. Il backup della home avrà un adattatore per Total Guitar che include tutte queste tabelle.

---

## 10. Piano di lavoro (una pull request per fase)

| Fase | Contenuto | Cosa devi fare tu |
|---|---|---|
| **1. Fondamenta** | `apps/total-guitar` con login, stile e schede. Libreria = TabShelf integrata, Esercizi = drill del Trainer integrati. Le vecchie app restano in home. | Unire la PR e provare da tablet |
| **2. Obiettivi ed esercizi** | Tabelle nuove (SQL), sezione Obiettivi, esercizi liberi e preset, obiettivo CAGED precaricato | Lanciare lo script SQL su Supabase (da PC, ti guido io), unire la PR |
| **3. Motore e sessione** | Scheda Oggi, calcolo della routine, modalità concentrazione, «Hai ancora tempo?» | Unire la PR e fare qualche sessione di prova |
| **4. Progressi** | Calendario, grafici, traguardi. TabShelf e Guitar Trainer tolti dalla home (i dati restano) | Unire la PR |

---

## 11. Punti aperti (si decidono strada facendo)

- Valori delle formule (intervalli, pesi, soglia 80%): sono una base da tarare dopo qualche settimana d'uso.
- Revisione periodica con Claude: esportare un riepilogo testuale di progressi e note da incollare in chat, per rivedere pesi ed esercizi ogni 2–4 settimane.
