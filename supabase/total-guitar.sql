-- =====================================================================
-- Total Guitar — preparazione del database Supabase (versione 2: Path → Esercizi → Task)
--
-- Come si usa: Supabase → SQL Editor → New query → incolla TUTTO questo
-- file → Run. Si può rilanciare quante volte si vuole: le tabelle della
-- versione 2 non vengono mai cancellate né modificate.
--
-- ATTENZIONE, solo al primo lancio dopo la versione 1: se trova le tabelle
-- della versione 1 (totalguitar_obiettivi, totalguitar_sottobiettivi…) le
-- CANCELLA con il loro contenuto (obiettivi, catalogo, sessioni), come deciso
-- il 12/12/2026 («si riparte da zero»). Tablature, tag e storico di Guitar
-- Trainer sono in altre tabelle e non vengono toccati.
--
-- Contiene:
--   * totalguitar_path            percorsi (es. «Improvvisare con il CAGED»)
--   * totalguitar_esercizi        esercizi: priorità, durata, stato, progresso a mano, collegamenti, metronomo
--   * totalguitar_path_esercizi   quali esercizi stanno in quali Path (un esercizio può stare in più Path)
--   * totalguitar_task            task di un esercizio (checklist)
--   * totalguitar_sessioni        sessioni di pratica
--   * totalguitar_esecuzioni      ogni esercizio fatto (o saltato) in una sessione
--   * sicurezza a livello di riga (RLS): ognuno vede e scrive solo le proprie righe; niente per "anon"
--
-- Versione dello schema: 2 (vedi totalguitar_schema_version e apps/total-guitar/js/config.js)
-- =====================================================================


-- ---------------------------------------------------------------------
-- 0. VIA LA VERSIONE 1 (solo se c'è ancora)
-- ---------------------------------------------------------------------

do $$
begin
  if to_regclass('public.totalguitar_obiettivi') is not null
     or to_regclass('public.totalguitar_sottobiettivi') is not null then
    drop table if exists public.totalguitar_esecuzioni cascade;
    drop table if exists public.totalguitar_sessioni cascade;
    drop table if exists public.totalguitar_tab_impostazioni cascade;
    drop table if exists public.totalguitar_esercizi cascade;
    drop table if exists public.totalguitar_sottobiettivi cascade;
    drop table if exists public.totalguitar_obiettivi cascade;
  end if;
end $$;


-- ---------------------------------------------------------------------
-- 1. TABELLE
-- ---------------------------------------------------------------------

create table if not exists public.totalguitar_path (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nome         text not null check (char_length(nome) between 1 and 120),
  descrizione  text not null default '' check (char_length(descrizione) <= 2000),
  attivo       boolean not null default true,
  ordine       integer not null default 0,
  created_at   timestamptz not null default now(),
  deleted_at   timestamptz                               -- cestino
);

create table if not exists public.totalguitar_esercizi (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  titolo             text not null check (char_length(titolo) between 1 and 160),
  note               text not null default '' check (char_length(note) <= 4000),
  priorita           smallint not null default 3 check (priorita between 1 and 5),
  durata_min         smallint not null default 5 check (durata_min between 1 and 120),
  durata_max         smallint not null default 15 check (durata_max between 1 and 180),
  stato              text not null default 'attivo' check (stato in ('attivo', 'completato')),
  completato_il      timestamptz,
  progresso_manuale  smallint check (progresso_manuale is null or progresso_manuale between 0 and 100),
  -- [{ "tipo": "drill", "drill": "scale", "preset": {...}, "obiettivo_bpm": 100 }
  --  { "tipo": "tab", "id": uuid documento }   { "tipo": "url", "url": "https://…", "etichetta": "…" }]
  collegamenti       jsonb not null default '[]'::jsonb,
  metronomo_bpm      smallint check (metronomo_bpm is null or metronomo_bpm between 20 and 300),
  created_at         timestamptz not null default now(),
  deleted_at         timestamptz,
  check (durata_max >= durata_min)
);

create table if not exists public.totalguitar_path_esercizi (
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  path_id       uuid not null references public.totalguitar_path (id) on delete cascade,
  esercizio_id  uuid not null references public.totalguitar_esercizi (id) on delete cascade,
  ordine        integer not null default 0,
  primary key (path_id, esercizio_id)
);

create table if not exists public.totalguitar_task (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  esercizio_id  uuid not null references public.totalguitar_esercizi (id) on delete cascade,
  titolo        text not null check (char_length(titolo) between 1 and 200),
  fatto         boolean not null default false,
  fatto_il      timestamptz,
  ordine        integer not null default 0,
  created_at    timestamptz not null default now()
);

create table if not exists public.totalguitar_sessioni (
  id                uuid primary key,                    -- creato dall'app (così un invio ripetuto non duplica)
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  iniziata_il       timestamptz not null default now(),
  finita_il         timestamptz,
  minuti_previsti   smallint not null default 0 check (minuti_previsti between 0 and 600),
  minuti_effettivi  numeric(6, 1) not null default 0 check (minuti_effettivi >= 0),
  note              text not null default '' check (char_length(note) <= 2000),
  created_at        timestamptz not null default now(),
  deleted_at        timestamptz
);

create table if not exists public.totalguitar_esecuzioni (
  id                  uuid primary key,                  -- creato dall'app
  user_id             uuid not null default auth.uid() references auth.users (id) on delete cascade,
  sessione_id         uuid references public.totalguitar_sessioni (id) on delete cascade,
  esercizio_id        uuid references public.totalguitar_esercizi (id) on delete set null,
  minuti              numeric(6, 1) not null default 0 check (minuti >= 0),
  progresso           smallint check (progresso is null or progresso between 0 and 100),  -- progresso a fine esercizio
  metriche            jsonb not null default '{}'::jsonb,
  nota                text not null default '' check (char_length(nota) <= 2000),
  saltato             boolean not null default false,
  trainer_sessione_id uuid,                              -- riga collegata in guitartrainer_sessioni
  creata_il           timestamptz not null default now(),
  deleted_at          timestamptz
);

create index if not exists totalguitar_path_user_idx        on public.totalguitar_path (user_id);
create index if not exists totalguitar_esercizi_user_idx    on public.totalguitar_esercizi (user_id);
create index if not exists totalguitar_path_es_es_idx       on public.totalguitar_path_esercizi (esercizio_id);
create index if not exists totalguitar_path_es_user_idx     on public.totalguitar_path_esercizi (user_id);
create index if not exists totalguitar_task_es_idx          on public.totalguitar_task (esercizio_id);
create index if not exists totalguitar_task_user_idx        on public.totalguitar_task (user_id);
create index if not exists totalguitar_sessioni_user_idx    on public.totalguitar_sessioni (user_id, iniziata_il);
create index if not exists totalguitar_esecuzioni_user_idx  on public.totalguitar_esecuzioni (user_id, creata_il);
create index if not exists totalguitar_esecuzioni_ses_idx   on public.totalguitar_esecuzioni (sessione_id);
create index if not exists totalguitar_esecuzioni_es_idx    on public.totalguitar_esecuzioni (esercizio_id);


-- ---------------------------------------------------------------------
-- 2. PERMESSI E RLS: niente per "anon"; per "authenticated" solo le proprie righe
-- ---------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array['totalguitar_path', 'totalguitar_esercizi', 'totalguitar_path_esercizi',
                           'totalguitar_task', 'totalguitar_sessioni', 'totalguitar_esecuzioni']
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

create or replace function public.totalguitar_schema_version()
returns integer
language sql immutable
set search_path = ''
as $$ select 2 $$;

revoke all on function public.totalguitar_schema_version() from public, anon;
grant execute on function public.totalguitar_schema_version() to authenticated;


-- ---------------------------------------------------------------------
-- 4. CONTROLLO FINALE: deve mostrare 6 righe, tutte con rowsecurity = true
-- ---------------------------------------------------------------------

select tablename, rowsecurity from pg_tables
where schemaname = 'public' and tablename like 'totalguitar\_%'
order by tablename;
