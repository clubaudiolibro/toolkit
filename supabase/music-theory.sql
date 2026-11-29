-- =====================================================================
-- Music Theory — preparazione del database Supabase
--
-- Come si usa: Supabase → SQL Editor → New query → incolla TUTTO questo
-- file → Run. Si può rilanciare quante volte si vuole: non cancella dati
-- e non tocca le tabelle delle altre app (tutte le tabelle qui hanno il
-- prefisso musictheory_).
--
-- Contiene:
--   * musictheory_lezioni       lezioni completate (una riga per lezione)
--   * musictheory_schede        stato delle schede di ripasso (scatola e scadenza)
--   * musictheory_impostazioni  notazione scelta e percorsi già sbloccati
--   * sicurezza a livello di riga (RLS): ognuno vede e scrive solo le proprie righe
--   * nessun accesso al ruolo "anon" (chi non ha fatto login)
--
-- I contenuti delle lezioni NON stanno qui: sono file nella repo (apps/music-theory/lezioni/).
--
-- Versione dello schema: 1 (vedi musictheory_schema_version e apps/music-theory/js/config.js)
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. TABELLE
-- ---------------------------------------------------------------------

create table if not exists public.musictheory_lezioni (
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  lesson_id     text not null,                       -- id della lezione (nome del file senza .json)
  completed_at  timestamptz not null default now(),  -- prima volta che è stata completata
  updated_at    timestamptz not null default now(),
  primary key (user_id, lesson_id)
);

create table if not exists public.musictheory_schede (
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  card_id      text not null,                        -- "<id lezione>:<id domanda>", es. "f11-terze:q2"
  lesson_id    text not null,
  box          smallint not null default 0 check (box between 0 and 20),   -- scatola (0 = prima)
  due          date not null,                        -- giorno da cui va ripassata
  reviews      integer not null default 0,
  lapses       integer not null default 0,
  last_review  timestamptz,
  updated_at   timestamptz not null default now(),   -- tra due dispositivi vince la più recente
  primary key (user_id, card_id)
);

create table if not exists public.musictheory_impostazioni (
  user_id     uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  dati        jsonb not null default '{}'::jsonb,    -- { "notation": "anglo" | "it", "unlocked": ["accordi", …] }
  updated_at  timestamptz not null default now()
);

create index if not exists musictheory_schede_due_idx on public.musictheory_schede (user_id, due);


-- ---------------------------------------------------------------------
-- 2. PERMESSI E RLS: niente per "anon"; per "authenticated" solo le proprie righe
-- ---------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array['musictheory_lezioni', 'musictheory_schede', 'musictheory_impostazioni']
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

create or replace function public.musictheory_schema_version()
returns integer
language sql immutable
set search_path = ''
as $$ select 1 $$;

revoke all on function public.musictheory_schema_version() from public, anon;
grant execute on function public.musictheory_schema_version() to authenticated;


-- ---------------------------------------------------------------------
-- 4. CONTROLLO FINALE: deve mostrare 3 righe, tutte con rowsecurity = true
-- ---------------------------------------------------------------------

select tablename, rowsecurity from pg_tables
where schemaname = 'public' and tablename like 'musictheory\_%'
order by tablename;
