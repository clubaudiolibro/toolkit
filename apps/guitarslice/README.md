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
| `js/brani.js` | funzioni pure (cartelle, ricerca) |
| `vendor/alphatab/` | alphaTab 1.9.0 (MPL-2.0), font Bravura (OFL), soundfont Sonivox (Apache 2.0) |
| `tests/` | prove automatiche e brani di prova generati al momento |

**Firma «♪ alphaTab.net»:** alphaTab la disegna nello spartito dei brani con più di 10 battute (o più di 2 tracce).
La licenza chiede che resti visibile: non va nascosta né ritagliata (serve il permesso degli autori, https://alphatab.net/docs/attribution).
È disegnata col colore delle righe: per questo quelle righe non vanno rese più chiare.

**Aggiornare alphaTab:** sostituire i file in `vendor/alphatab/` con quelli della nuova versione del pacchetto `@coderline/alphatab` e rilanciare le prove.

## Fasi
1. **Base** (fatta): libreria, caricamento, player con suono sintetico.
2. Pratica: loop, velocità progressiva, metronomo, mixer, memoria per brano, note.
3. Parti e Focus, duplicazione, sostituzione del file.
4. YouTube e sincronizzazione.
5. Esportazione PDF/PNG e del file.

Il backup della Toolbox non comprende ancora GuitarSlice.
