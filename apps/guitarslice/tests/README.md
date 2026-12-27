# Prove di GuitarSlice

- `node --test apps/guitarslice/tests/*.test.mjs` — funzioni pure.
- Prove nel browser, con un Supabase finto in locale (Postgres e PostgREST veri, login e spazio file simulati):
  1. database vuoto su `127.0.0.1:5499`, poi `psql -f stub-supabase.sql` e `psql -f ../supabase.sql`;
  2. PostgREST sulla porta 3999 (`db-uri` con utente `authenticator`, `db-anon-role = anon`, lo stesso `jwt-secret` di `finto-supabase.mjs`);
  3. `MODULI=<cartella con node_modules di pg e @supabase/supabase-js> node finto-supabase.mjs`;
  4. brani di prova: `node genera-brani.mjs <cartella>` e `python genera_brani.py <cartella>` (PyGuitarPro);
  5. `MODULI=… node prova-browser.mjs <cartella-brani> <cartella-screenshot>` (Playwright installato globalmente).

I brani di prova sono originali e si generano al momento: nessuna tablatura sta nella repo.
