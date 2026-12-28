# GuitarSlice

Player personale di tablature Guitar Pro (`.gp .gpx .gp3 .gp4 .gp5`). Si carica e si organizza dal PC, si suona dal tablet (Edge).

## Preparazione (una volta sola)
Supabase → SQL Editor → New query → incolla tutto `supabase.sql` → Run. Alla fine compaiono 5 righe con `true`, `true`.
Lo script si può rilanciare e non tocca le tabelle delle altre app.

## Com'è fatto
| File | Cosa fa |
|---|---|
| `js/dati.js` | unico accesso ai dati (per cambiare archivio si riscrive solo questo) |
| `js/libreria.js`, `js/player.js` | le due schermate |
| `js/spartito.js` | tutto ciò che riguarda alphaTab (colori, righi, impostazioni) |
| `js/brani.js`, `js/pratica.js` | funzioni pure (cartelle, ricerca; loop, velocità progressiva, memoria) |
| `js/ritaglio.js` | «Crea nuova tablatura»: taglia le battute, esporta il `.gp` e lo ricontrolla |
| `js/azioni.js` | nuova tablatura, menu delle parti, sostituzione del file |
| `js/youtube.js`, `js/sync.js`, `js/sincro.js` | video di YouTube, calcolo dei tempi delle battute, pannello di sincronizzazione |
| `js/esporta.js`, `js/pdf.js` | PDF e PNG (ridisegnati a parte, su bianco), scaricamento del file Guitar Pro |
| `js/loop.js` | il loop sullo spartito: parte attenuata, maniglie, trascinamento |
| `js/memoria.js` | salvataggio automatico di impostazioni e note di ogni brano |
| `vendor/alphatab/` | alphaTab 1.9.0 (MPL-2.0), font Bravura (OFL), soundfont Sonivox (Apache 2.0) |
| `tests/` | prove automatiche e brani di prova generati al momento |

**Firma «♪ alphaTab.net»:** alphaTab la disegna nello spartito dei brani con più di 10 battute (o più di 2 tracce).
La licenza chiede che resti visibile: non va nascosta né ritagliata (serve il permesso degli autori, https://alphatab.net/docs/attribution).
È disegnata col colore delle righe: per questo quelle righe non vanno rese più chiare.

**Aggiornare alphaTab:** sostituire i file in `vendor/alphatab/` con quelli della nuova versione del pacchetto `@coderline/alphatab` e rilanciare le prove.

**Scorciatoie da PC:** spazio play/pausa · frecce battuta precedente/successiva · `+` `−` velocità (`0` = 100%) · `L` loop · `M` metronomo · `C` conto alla rovescia.

**Tracce:** dal pulsante coi cursori nella barra in basso: per ogni traccia muto, solo (cuffie), tablatura da vedere (spartito, una alla volta) e volume.

**Video YouTube:** dal pulsante col video nella barra in basso. Con il video volume, muto e solo delle tracce, il metronomo e il conto alla rovescia non ci sono, e la velocità è solo quella che YouTube permette. In sincronizzazione: `T` segna la battuta.

**Esportazione:** dal pulsante con la freccia in alto nel brano: PDF (A4, senza righe spezzate) o immagine PNG del brano intero, della parte o del loop, della traccia che stai guardando; e il file Guitar Pro originale (anche dal menu in libreria).

## Fasi
1. **Base** (fatta): libreria, caricamento, player con suono sintetico.
2. **Pratica** (fatta): loop, velocità progressiva, metronomo, conto alla rovescia, mixer, memoria per brano, note.
3. **Parti** (fatta): parti e Focus, «Assoli e parti», nuova tablatura da un pezzo, sostituzione del file.
4. **YouTube** (fatta): video come sorgente audio, sincronizzazione a tocchi con ritocco dei punti.
5. **Esportazione** (fatta): PDF e PNG, scaricamento del file.

Il backup della Toolbox non comprende ancora GuitarSlice.
