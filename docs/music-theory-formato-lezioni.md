# Music Theory — formato delle lezioni

Le lezioni sono **file di dati** (JSON), non codice. Per aggiungere una lezione basta:

1. creare il file `apps/music-theory/lezioni/<percorso>/<id>.json`;
2. aggiungerlo all'elenco del suo percorso in `apps/music-theory/lezioni/manifest.json`;
3. lanciare la verifica: `node apps/music-theory/test/verifica.mjs` (la stessa verifica gira da sola su GitHub a ogni pull request).

Non serve toccare altro: l'app legge il manifest all'apertura.

---

## 1. Il manifest

`lezioni/manifest.json` elenca i percorsi e, per ciascuno, i file delle lezioni **nell'ordine in cui si studiano**:

```json
{
  "paths": [
    {
      "id": "fondamenti",
      "title": "Fondamenti",
      "description": "Toni e semitoni, scala maggiore, intervalli, tonalità e circolo delle quinte.",
      "lessons": [
        "fondamenti/f01-cromatica-semitono.json",
        "fondamenti/f02-tono-mi-fa-si-do.json"
      ]
    },
    { "id": "accordi", "title": "Accordi e armonia", "description": "…", "lessons": [] }
  ]
}
```

- Gli `id` dei percorsi sono fissi: `fondamenti`, `orecchio`, `accordi`, `improvvisazione` (gli stessi di `UNLOCK` in `js/config.js`).
- Un percorso con `"lessons": []` compare come **«In arrivo»**.
- L'ordine è quello consigliato (Oggi propone la prima lezione non completata). Con le regole attuali tutte le lezioni sono aperte da subito; se in `config.js` si mette `FREE_ORDER = false`, una lezione si apre solo dopo la precedente dello stesso percorso.
- Le percentuali (Progresso e sblocco) si calcolano **sulle lezioni pubblicate**, cioè su quelle elencate qui. Uno sblocco già ottenuto resta valido anche se in seguito si aggiungono lezioni.

### Regole (in `apps/music-theory/js/config.js`)

| Costante | Valore attuale | Significato |
|---|---|---|
| `UNLOCK` | nessuna soglia: tutti i percorsi aperti (prima: Accordi al 35% di Fondamenti; Improvvisazione al 50% di Fondamenti e 25% di Accordi) | quando si apre un percorso |
| `FREE_ORDER` | `true` | lezioni libere: ordine e `requires` non bloccano |
| `REVIEW_INTERVALS` | 1, 3, 7, 21, 60, 120 | giorni di attesa delle scatole del ripasso |
| `REVIEW_SESSION` | 10 | ripassi per sessione |

---

## 2. Il file di una lezione

```json
{
  "id": "f11-terze",
  "title": "Terza maggiore e minore",
  "minutes": 4,
  "requires": ["f09-contare-gradi"],
  "blocks": [ … ],
  "questions": [ … ]
}
```

| Campo | Obbligatorio | Note |
|---|---|---|
| `id` | sì | minuscole, numeri e trattini; **uguale al nome del file** (senza `.json`). Non va mai cambiato dopo la pubblicazione: i progressi sono salvati con questo id |
| `title` | sì | può contenere nomi di nota con i segnaposto (`"{C} maggiore su una corda"`) |
| `minutes` | no | durata indicativa mostrata nell'elenco |
| `requires` | no | id di lezioni (anche di altri percorsi) da studiare prima, oltre alla precedente nel percorso. Con `FREE_ORDER = true` è solo un'indicazione: blocca la lezione solo con `FREE_ORDER = false`. Es. la lezione di Orecchio sulle terze ha `"requires": ["f11-terze"]` |
| `blocks` | sì | il contenuto, in ordine (vedi sotto) |
| `questions` | sì | 2 o 3 domande finali (vedi sotto) |

Stile: una sola idea per lezione, lettura di 1–2 minuti (la verifica avvisa sopra le 330 parole), frasi corte.

---

## 3. Nomi delle note: i segnaposto

Ogni nome di nota nei testi va scritto **tra graffe**, in notazione anglosassone: `{C}`, `{F#}`, `{Bb}`, `{C#}`, `{Eb}`.
L'app lo mostra nella notazione scelta (pulsante «C / Do» in alto): `{Bb}` diventa «Bb» oppure «Sib», `{F#}` «F#» oppure «Fa#».

- Accordi: `{A}m`, `{G}7`, `{C}maj7` (la sigla resta fuori dalle graffe).
- Corde: `corda di {A}`, `6ª corda ({E} grave)`.
- Valgono ovunque: titolo, testi, didascalie, etichette, domande, opzioni, spiegazioni, brani.
- La verifica segnala i nomi scritti senza graffe (es. «F#», «C maggiore», «Am»).
- **Diesis o bemolle** secondo la tonalità: in {F} maggiore si scrive {Bb}, mai {A#}. Nei blocchi di manico con `root` e `scale` i nomi li calcola l'app, sempre con l'ortografia giusta.

Altri segni nei testi: `**parola**` = grassetto; una riga vuota = nuovo paragrafo; righe che iniziano con `- ` = elenco.

---

## 4. I blocchi

### `text` e `tip`

```json
{ "type": "text", "text": "Due semitoni fanno un **tono**: sulla chitarra, **due tasti**." }
{ "type": "tip",  "text": "Tra le note naturali solo {E}–{F} e {B}–{C} sono a un tasto." }
```
`tip` è un riquadro evidenziato (un trucco, un promemoria).

### `fretboard` (manico)

Manico di chitarra destrimano, accordatura standard, fino al tasto 15. Corde: **1 = {E} acuto … 6 = {E} grave**.
Toccando una casella si sente la nota. Le note si colorano per ruolo rispetto alla tonica: tonica (quadrato), terza, quinta, settima, altre.

```json
{
  "type": "fretboard",
  "root": "C", "scale": "major",
  "strings": [5], "frets": [3, 15],
  "labels": "degree", "toggle": true,
  "caption": "{C} maggiore sulla corda di {A}.",
  "play": { "root": "C3", "scale": "major" }, "playLabel": "Ascolta la scala"
}
```

| Campo | Valori |
|---|---|
| `root` | tonica, es. `"C"`, `"F#"`, `"Bb"` |
| `scale` | `major` (maggiore), `minor` (minore naturale), `pentaMinor`, `pentaMajor`, `blues`, `chromatic` |
| `chord` | `maj`, `min`, `maj7`, `dom7` (7), `min7` (m7) — al posto di `scale` |
| `notes` | elenco di note da mostrare, es. `["C", "E", "G"]` (con `root` per i colori) |
| `positions` | punti precisi: `[{ "s": 5, "f": 3 }, { "s": 4, "f": 1, "note": "Eb", "label": "{Eb}" }]`. `s` = corda, `f` = tasto, `note` facoltativa (se manca la calcola l'app; se c'è, la verifica controlla che sia giusta), `label` facoltativa (testo al posto del nome) |
| `strings` | corde da considerare per `scale`/`chord`/`notes` (default tutte) |
| `frets` | `[da, a]` tasti mostrati (default `[0, 12]`; `0` = corda a vuoto) |
| `labels` | `note` (nomi), `interval` (T, 3M, 5G…), `degree` (1, b3, 5…), `none` |
| `toggle` | `true` = sotto il manico compaiono i pulsanti Note / Intervalli / Gradi |
| `colors` | `"root"` = colora solo la tonica; `"none"` = tutte le note uguali |
| `caption` | didascalia |
| `play`, `playLabel` | pulsante di ascolto (vedi sotto) |

Sul telefono il manico diventa verticale (capotasto in alto, {E} grave a sinistra) per avere note grandi da toccare.

### `listen` (ascolto)

```json
{
  "type": "listen",
  "items": [
    { "label": "Terza maggiore", "play": { "root": "C3", "interval": "3" } },
    { "label": "Terza minore",   "play": { "root": "C3", "interval": "b3", "mode": "harmonic" } }
  ],
  "caption": "Tutti gli intervalli salgono da {C}."
}
```

Configurazioni di `play` (suono sintetizzato, nessun file audio). Le note hanno l'ottava: `C4` è il Do centrale, `E2` è la 6ª corda a vuoto, `A2` la 5ª.

| Cosa | Esempio | `mode` |
|---|---|---|
| nota singola | `{ "note": "A2" }` | — |
| intervallo | `{ "root": "C3", "interval": "5" }` | `up` (default), `down` (prima la nota alta), `harmonic` (insieme) |
| accordo | `{ "root": "E2", "chord": "min" }` | `arp` (default, arpeggiato), `block` (insieme) |
| scala | `{ "root": "A2", "scale": "minor" }` | `up` (default, con l'ottava), `down` |
| note libere | `{ "notes": ["C3", "E3", "G3"] }` | `seq` (default), `arp`, `block` |
| punti del manico | `{ "positions": [{ "s": 5, "f": 3 }, { "s": 4, "f": 5 }] }` | `seq`, `arp`, `block` |

Codici degli intervalli: `1`, `b2`, `2`, `b3`, `3`, `4`, `#4`, `b5`, `5`, `#5`, `b6`, `6`, `b7`, `7`, `8`.

### `songs` (brani di esempio)

```json
{
  "type": "songs",
  "title": "Da ascoltare",
  "items": [
    { "title": "Hey Jude", "artist": "The Beatles", "listen": "Le due note di «Hey Jude» all'inizio scendono di una terza minore." }
  ]
}
```

Regole: 1–2 brani per lezione, **solo titolo, artista e cosa ascoltare**, mai testi delle canzoni. Inserire un brano solo se si è sicuri al 100% che l'esempio è corretto. Per avere l'elenco di tutti i brani citati: `node apps/music-theory/test/verifica.mjs --brani`.

---

## 5. Le domande

Ogni domanda ha un `id` (`q1`, `q2`, `q3`), un `type` e un `prompt`; `explain` (facoltativo) compare dopo la risposta.
Completare la lezione = rispondere una volta a tutte (anche sbagliando). Ogni domanda diventa una **scheda di ripasso** con id `<id lezione>:<id domanda>`: per questo gli id delle domande non vanno cambiati dopo la pubblicazione.

### `choice` — scelta multipla

```json
{
  "id": "q1", "type": "choice",
  "prompt": "{A}–{C} è una…",
  "options": ["terza minore", "terza maggiore"],
  "answer": 0,
  "explain": "{A} {A#} {B} {C}: 3 semitoni.",
  "check": [{ "kind": "interval", "from": "A", "to": "C", "is": "b3" }]
}
```

- `answer` = posizione della risposta giusta (si parte da 0). Nei ripassi le opzioni vengono mescolate (`"keepOrder": true` per evitarlo).
- `check` (consigliato): la verifica **ricalcola** il fatto musicale e controlla anche che la risposta indicata lo contenga. Se la risposta è formulata in altro modo, aggiungere `"answerCheck": false` al check.

| `kind` | Campi | Controlla |
|---|---|---|
| `interval` | `from`, `to`, `is` (codice) | intervallo tra due note |
| `intervalNumber` | `from`, `to`, `is` (numero) | numero dell'intervallo (lettere contate) |
| `semitones` | `from`, `to`, `is` | semitoni tra due note |
| `semitonesOf` | `interval`, `is` | semitoni di un intervallo |
| `transpose` | `root`, `interval`, `is` | nota a un intervallo dalla tonica |
| `enharmonic` | `a`, `b` | stesso suono, nomi diversi |
| `degree` | `root`, `scale`, `degree`, `is` | grado di una scala |
| `scaleSize` | `scale`, `is` | numero di note della scala |
| `formula` | `scale`, `is` (`"T T S T T T S"`) | formula in toni e semitoni |
| `degreeStep` | `scale`, `from`, `is` | semitoni tra un grado e il successivo |
| `signature` | `root`, `mode` (`major`/`minor`), `count` e/o `notes` | alterazioni in chiave |
| `fret` | `string`, `fret`, `is` | nota su corda e tasto |
| `shape` | `from: [corda, tasto]`, `to: [corda, tasto]`, `is` | intervallo tra due punti del manico |
| `circle` | `root`, `steps` (+ quinte sopra, − quarte sopra), `is` | circolo delle quinte |
| `newSharp` | `from`, `to`, `is` | diesis aggiunto passando a una quinta sopra |
| `keyFromFlats` | `flats`, `is` | tonalità con questi bemolli |
| `relativeMinor` | `root`, `is` | relativa minore |
| `chordInKey` | `key`, `root`, `chord`, `is` (true/false) | accordo dentro la tonalità |
| `keyOfChords` | `chords: [["G","maj"], …]`, `is` (elenco) | tonalità maggiori che contengono gli accordi |
| `formulaDiff` | `a`, `b`, `is` (gradi) | gradi diversi tra due scale |
| `chordDiff` | `root`, `a`, `b`, `is: [da, a]` | nota che cambia tra due accordi |
| `noMixedSignatures` | — | nessuna tonalità ha diesis e bemolli insieme |

**Controlli per Accordi e armonia.** Qualità degli accordi: `maj`, `min`, `dim` (diminuito), `aug` (aumentato), `5` (power chord), `maj7`, `dom7`, `min7`, `m7b5` (semidiminuito, ø), `sus2`, `sus4`, `add9`, `6`. Le ultime cinque esistono solo nella verifica: nel manico vanno mostrate con `positions` o `notes`, nell'ascolto con `notes` o `positions` (il campo `chord` dell'app accetta solo `maj`, `min`, `maj7`, `dom7`, `min7`). Un accordo si scrive `["C", "maj"]`, con il basso facoltativo: `["C", "maj", "E"]` = {C}/{E}. I gradi si scrivono in numeri romani: maiuscolo maggiore, minuscolo minore, `°` diminuito, `b` davanti per un grado abbassato (`"bVII"`). Le sigle attese nelle risposte sono `{C}`, `{A}m`, `{B}dim`, `{C}/{E}`; le progressioni `{C}, {G}, {A}m, {F}`; i gradi `I – V – vi – IV`. Per questi controlli la risposta giusta deve **cominciare** con la sigla calcolata.

| `kind` | Campi | Controlla |
|---|---|---|
| `chord` | `root`, `quality`, `is` (note) | note di un accordo |
| `stack` | `quality`, `is` (es. `["3", "b3"]`) | terze impilate dell'accordo |
| `chordName` | `notes` (la prima è il basso), `is` | sigla dell'accordo formato da quelle note |
| `chordShape` | `is` | l'accordo formato dalle `positions` del manico (del blocco o della domanda) e la nota al basso |
| `playChords` | `is` (elenco di accordi) | gli accordi suonati da un ascolto (note divise in parti uguali) |
| `diatonic` | `key`, `degree`, `mode` (`major`, `minor`, `mixolydian`; default `major`), `is` | accordo nato sul grado, impilando terze della scala |
| `diatonicQuality` | `degree`, `is` | qualità del grado, in tutte le 15 tonalità maggiori |
| `diatonicCount` | `quality`, `is` | quanti accordi di quella qualità ha la scala maggiore armonizzata |
| `roman` | `key`, `chord`, `is` (es. `"IV"`) | grado di un accordo |
| `romanOf` | `key`, `chords`, `is` (es. `"I – V – vi – IV"`) | gradi di una progressione |
| `progression` | `key`, `degrees`, `is` (accordi) | accordi di una progressione scritta in gradi |
| `transposeProgression` | `from`, `to`, `chords`, `is` | progressione trasportata |
| `shift` | `chord`, `semitones`, `is` | forma spostata di n tasti (barré, capotasto) |
| `capoFret` | `shape`, `sounds`, `is` | tasto del capotasto |
| `common` | `a`, `b`, `is` (note) | note in comune tra due accordi |
| `coverScale` | `key`, `degrees`, `is` (true/false) | gli accordi insieme contengono tutta la scala |

Un grado con `b` o `#` viene accettato solo se l'accordo esiste nella scala maggiore, minore naturale o mixolidia della tonica.

**Settime nei gradi.** `Imaj7`, `ii7`, `iii7`, `IVmaj7`, `V7`, `vi7`, `viiø7`: maiuscolo + `7` = settima di dominante, minuscolo + `7` = minore settima, `maj7` solo maiuscolo, `ø7` solo minuscolo. Un `7` maiuscolo è accettato anche dove la scala ha la triade maggiore (I7 e IV7 del blues). `progression` e `romanOf` accettano `"mode": "minor"` per controllare maiuscolo/minuscolo sulla scala minore.

| `kind` | Campi | Controlla |
|---|---|---|
| `diatonic`, `diatonicQuality`, `diatonicCount` | come sopra + `"seventh": true` | stessi controlli con gli accordi di settima |
| `dominantOf` | `target`, `is` (es. `["D", "dom7"]`) | settima di dominante che porta a `target` (una quinta sopra) |
| `blues` | `key`, `mode` (`major`/`minor`), `quick`, `turnaround`, `bar` (1–12), `is` | accordo di una battuta del blues di 12 battute (senza `bar`: tutte e 12) |

`chordShape`, `chordName` e `playChords` accettano `"omit": ["5"]` per le forme senza quinta (shell voicings). Nel percorso Accordi ogni manico con almeno tre posizioni e ogni voce di ascolto con note o posizioni deve avere un `check`: la verifica lo richiede.

**Controlli sui blocchi.** Anche un blocco `fretboard`, `text` o `tip` può avere `"check": [ … ]`, e ogni voce di un blocco `listen` può averne uno: l'app li ignora, la verifica li ricalcola. Esempio: un manico con la forma di un accordo e `"check": [{ "kind": "chordShape", "is": ["C", "maj", "E"] }]`.

Una domanda può mostrare un manico (senza essere di tipo `tap`) con `"fretboard": { … }` (stessi campi del blocco).

### `tap` — tocca sul manico

```json
{
  "id": "q2", "type": "tap",
  "prompt": "Sulla corda di {A}, tocca la terza maggiore di {C} ({C} è al tasto 3).",
  "target": { "root": "C", "interval": "3" },
  "strings": [5], "frets": [0, 12],
  "explain": "4 tasti sopra {C}: {E}, al tasto 7."
}
```

- `target`: `{ "note": "G" }` oppure `{ "root": "C", "interval": "5" }`.
- È giusta **ogni** casella con quella nota sulle corde e nei tasti indicati (la corda indicata viene evidenziata). Dopo la risposta le caselle giuste vengono mostrate.
- La verifica controlla che esista almeno una casella giusta.

### `listen` — ascolto

```json
{
  "id": "q1", "type": "listen",
  "prompt": "Terza maggiore o minore?",
  "play": { "root": "D3", "interval": "3" },
  "ask": "interval",
  "options": ["terza maggiore", "terza minore"],
  "answer": 0,
  "transpose": true
}
```

- `ask` dice cosa si chiede, e la verifica controlla la risposta sul suono:
  - `interval` → l'opzione giusta è il nome dell'intervallo suonato (`seconda minore`, `terza maggiore`, `quarta giusta`, `quinta giusta`, `sesta minore`, `settima maggiore`, `ottava`…; accettati anche `semitono`, `tono`, `tritono`);
  - `quality` → `maggiore` / `minore` (con `play.chord`);
  - `direction` → `salgono` / `scendono`.
- `transpose: true` = nei ripassi l'intervallo viene suonato partendo da una nota diversa ogni volta.

---

## 6. Esempio completo

```json
{
  "id": "f12-quarta-quinta",
  "title": "Quarta e quinta giuste",
  "minutes": 4,
  "blocks": [
    { "type": "text", "text": "- **quarta giusta** (4G): 5 semitoni. Es. {C}–{F}.\n- **quinta giusta** (5G): 7 semitoni. Es. {C}–{G}." },
    { "type": "fretboard", "root": "A", "positions": [{ "s": 6, "f": 5 }, { "s": 5, "f": 5 }, { "s": 5, "f": 7 }],
      "frets": [2, 9], "labels": "interval", "caption": "Tonica {A}: quarta allo stesso tasto, quinta due tasti avanti." },
    { "type": "listen", "items": [{ "label": "Quinta giusta", "play": { "root": "A2", "interval": "5" } }] },
    { "type": "songs", "items": [{ "title": "You Really Got Me", "artist": "The Kinks", "listen": "Il riff è suonato con i power chord: tonica e quinta." }] }
  ],
  "questions": [
    { "id": "q1", "type": "choice", "prompt": "{D}–{G} è una…", "options": ["quarta giusta", "quinta giusta"], "answer": 0,
      "check": [{ "kind": "interval", "from": "D", "to": "G", "is": "4" }] },
    { "id": "q2", "type": "tap", "prompt": "Sulla corda di {A}, tocca la quinta di {G}.", "target": { "root": "G", "interval": "5" }, "strings": [5] },
    { "id": "q3", "type": "listen", "prompt": "Quarta o quinta?", "play": { "root": "C3", "interval": "4" }, "ask": "interval",
      "options": ["quarta giusta", "quinta giusta"], "answer": 0, "transpose": true }
  ]
}
```

---

## 7. Cose da non fare

- Non rinominare il file o l'`id` di una lezione pubblicata, né gli `id` delle domande: i progressi e i ripassi già salvati non la riconoscerebbero più.
- Non togliere lezioni pubblicate dal manifest: le schede di ripasso collegate smetterebbero di comparire (restano salvate e tornano se la lezione viene rimessa).
- Non scrivere nomi di nota senza graffe: non cambierebbero con la notazione.
- Non inserire testi di canzoni.
