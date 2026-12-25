# Sincronizzazione degli audiolibri

La repo `dashboard-audiolibri-automation` copia Notion nella tabella Supabase `audiolibri` (e le copertine in `audiolibri_copertine`): ogni notte alle 03:00
o con «Sincronizza ora», in fondo alla vista Journal della Libreria (circa un minuto). Il Diario degli Audiolibri, che stava qui, è stato sostituito
dal Journal il 25/12/2026: vedi [libreria.md](libreria.md).

## Attivare «Sincronizza ora» e l'avvio alle 03:00 (una volta sola, da PC)

**A. La chiave di GitHub**

1. Apri <https://github.com/settings/personal-access-tokens/new>.
2. *Token name*: `toolkit-sync`. *Expiration*: la durata più lunga disponibile.
3. *Repository access*: **Only select repositories** → solo `dashboard-audiolibri-automation`.
4. *Permissions* → *Repository permissions* → **Actions: Read and write**. Nient'altro.
5. **Generate token** e copia la chiave (`github_pat_…`): si vede una volta sola.

**B. Supabase**

1. SQL Editor → New query → incolla tutto `supabase/audiolibri-sync.sql`.
2. Sostituisci `INCOLLA_QUI_LA_CHIAVE` con la chiave, lasciando gli apici.
3. **Run**: il risultato deve essere `avviata`.
4. Elimina la query dall'editor, perché contiene la chiave. Quella che serve resta cifrata nel Vault.

Quando la chiave scade il pulsante lo dice: si crea una chiave nuova e si ripete la parte B.

| Risultato | Significato |
|---|---|
| `avviata` / `in_corso` | funziona |
| `chiave_scaduta` | chiave errata o scaduta |
| `permessi` | manca «Actions: Read and write» o la repo giusta |
| `rete` / `errore` | GitHub non risponde: riprovare |
