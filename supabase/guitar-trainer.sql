-- =====================================================================
-- Guitar Trainer — preparazione del database Supabase
--
-- Come si usa: Supabase → SQL Editor → New query → incolla TUTTO questo
-- file → Run. Si può rilanciare quante volte si vuole: non cancella dati
-- e non tocca le tabelle delle altre app (tutte le tabelle qui hanno il
-- prefisso guitartrainer_).
--
-- Contiene:
--   * guitartrainer_sessioni  una riga per ogni sessione di esercizio finita:
--                             esercizio, impostazioni, metriche, dettagli delle
--                             risposte, data. Record e storico si calcolano da qui.
--   * guitartrainer_stato     piccoli dati che cambiano: impostazioni generali,
--                             ultime impostazioni di ogni esercizio, livello di
--                             ogni flashcard (sistema Leitner).
--   * sicurezza a livello di riga (RLS): ognuno vede e scrive solo le proprie righe
--   * nessun accesso al ruolo "anon" (chi non ha fatto login)
--
-- Versione dello schema: 1 (vedi guitartrainer_schema_version e apps/total-guitar/js/trainer/config.js)
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. TABELLE
-- ---------------------------------------------------------------------

create table if not exists public.guitartrainer_sessioni (
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id            uuid not null,                          -- creato dall'app (così un invio ripetuto non duplica)
  esercizio     text not null check (char_length(esercizio) between 1 and 40),
  config        text not null default '' check (char_length(config) <= 200),   -- chiave del record (es. "pentaMinor|1|8")
  impostazioni  jsonb not null default '{}'::jsonb,
  metriche      jsonb not null default '{}'::jsonb,     -- precisione, tempo medio, BPM…
  dettagli      jsonb not null default '[]'::jsonb,     -- una voce per risposta (posizione, intervallo, accordo…)
  creata_il     timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists guitartrainer_sessioni_es_idx on public.guitartrainer_sessioni (user_id, esercizio, creata_il);

create table if not exists public.guitartrainer_stato (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  chiave      text not null check (char_length(chiave) between 1 and 80),   -- es. "impostazioni", "ultimo:scale", "fc:deg:E:3"
  dati        jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now(),       -- tra due dispositivi vince il più recente
  primary key (user_id, chiave)
);


-- ---------------------------------------------------------------------
-- 2. PERMESSI E RLS: niente per "anon"; per "authenticated" solo le proprie righe
-- ---------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array['guitartrainer_sessioni', 'guitartrainer_stato']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon', t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
    execute format('drop policy if exists %I on public.%I', t || '_own', t);
    execute format('create policy %I on public.%I for all to authenticated '
                   'using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
                   t || '_own', t);
  end loop;
end $$;


-- ---------------------------------------------------------------------
-- 3. VERSIONE DELLO SCHEMA (l'app la controlla all'avvio)
-- ---------------------------------------------------------------------

create or replace function public.guitartrainer_schema_version()
returns integer
language sql immutable
set search_path = ''
as $$ select 1 $$;

revoke all on function public.guitartrainer_schema_version() from public, anon;
grant execute on function public.guitartrainer_schema_version() to authenticated;


-- ---------------------------------------------------------------------
-- 4. CONTROLLO FINALE: deve mostrare 2 righe, tutte con rowsecurity = true
-- ---------------------------------------------------------------------

select tablename, rowsecurity from pg_tables
where schemaname = 'public' and tablename like 'guitartrainer\_%'
order by tablename;
