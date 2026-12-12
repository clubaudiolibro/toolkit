-- =====================================================================
-- Total Guitar — preparazione del database Supabase
--
-- Come si usa: Supabase → SQL Editor → New query → incolla TUTTO questo
-- file → Run. Si può rilanciare quante volte si vuole: non cancella dati
-- e non tocca le tabelle delle altre app (tutte le tabelle qui hanno il
-- prefisso totalguitar_). Le tablature restano nelle tabelle di TabShelf
-- e lo storico degli esercizi in quelle di Guitar Trainer.
--
-- Contiene:
--   * totalguitar_obiettivi       macrobiettivi (es. «Improvvisare col CAGED»)
--   * totalguitar_sottobiettivi   sottobiettivi: peso, filtro di tag, esercizi aggiunti a mano, soglia, stato
--   * totalguitar_esercizi        esercizi interattivi (un esercizio di Guitar Trainer con impostazioni fisse)
--                                 e liberi (istruzioni + timer/metronomo)
--   * totalguitar_tab_impostazioni durate personalizzate di una tablatura (solo se cambiate)
--   * totalguitar_sessioni        sessioni di pratica (dalla fase 3)
--   * totalguitar_esecuzioni      ogni esercizio fatto in una sessione (dalla fase 3)
--   * sicurezza a livello di riga (RLS): ognuno vede e scrive solo le proprie righe
--   * nessun accesso al ruolo "anon" (chi non ha fatto login)
--
-- Versione dello schema: 1 (vedi totalguitar_schema_version e apps/total-guitar/js/config.js)
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. TABELLE
-- ---------------------------------------------------------------------

create table if not exists public.totalguitar_obiettivi (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nome         text not null check (char_length(nome) between 1 and 120),
  descrizione  text not null default '' check (char_length(descrizione) <= 2000),
  attivo       boolean not null default true,
  ordine       integer not null default 0,
  created_at   timestamptz not null default now(),
  deleted_at   timestamptz                               -- cestino
);

create table if not exists public.totalguitar_sottobiettivi (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  obiettivo_id  uuid not null references public.totalguitar_obiettivi (id) on delete cascade,
  nome          text not null check (char_length(nome) between 1 and 120),
  descrizione   text not null default '' check (char_length(descrizione) <= 2000),
  peso          smallint not null default 3 check (peso between 1 and 5),
  filtro        jsonb not null default '{"include":[],"exclude":[]}'::jsonb,   -- tag della Libreria (regole di TabShelf)
  extra         jsonb not null default '[]'::jsonb,      -- aggiunti a mano: [{ "tipo": "esercizio"|"tab", "id": uuid }]
  soglia        smallint not null default 80 check (soglia between 10 and 100),
  stato         text not null default 'attivo' check (stato in ('attivo', 'raggiunto')),
  raggiunto_il  timestamptz,
  ordine        integer not null default 0,
  created_at    timestamptz not null default now(),
  deleted_at    timestamptz
);

create table if not exists public.totalguitar_esercizi (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  titolo         text not null check (char_length(titolo) between 1 and 160),
  variante       text not null check (variante in ('interattivo', 'libero')),
  drill          text check (drill is null or char_length(drill) <= 40),   -- id dell'esercizio di Guitar Trainer
  preset         jsonb not null default '{}'::jsonb,     -- impostazioni del drill, oppure { metronomo, bpm } per i liberi
  istruzioni     text not null default '' check (char_length(istruzioni) <= 4000),
  misura         text not null default 'auto' check (misura in ('auto', 'bpm', 'voto', 'livelli')),
  obiettivo_bpm  smallint check (obiettivo_bpm is null or obiettivo_bpm between 20 and 400),
  livelli        smallint check (livelli is null or livelli between 2 and 20),
  durata_min     smallint not null default 3 check (durata_min between 1 and 120),
  durata_max     smallint not null default 10 check (durata_max between 1 and 180),
  tag_ids        uuid[] not null default '{}',           -- tag della Libreria (tabella tags di TabShelf)
  prerequisiti   jsonb not null default '[]'::jsonb,     -- [{ "id": uuid esercizio, "pct": 80 }]
  created_at     timestamptz not null default now(),
  deleted_at     timestamptz,
  check (durata_max >= durata_min)
);

create table if not exists public.totalguitar_tab_impostazioni (
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  document_id  uuid not null references public.documents (id) on delete cascade,
  durata_min   smallint not null check (durata_min between 1 and 120),
  durata_max   smallint not null check (durata_max between 1 and 180),
  updated_at   timestamptz not null default now(),
  primary key (user_id, document_id),
  check (durata_max >= durata_min)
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
  document_id         uuid references public.documents (id) on delete set null,
  sottobiettivo_id    uuid references public.totalguitar_sottobiettivi (id) on delete set null,
  minuti              numeric(6, 1) not null default 0 check (minuti >= 0),
  valore              numeric,                           -- BPM, voto o livello (secondo la misura)
  metriche            jsonb not null default '{}'::jsonb,
  nota                text not null default '' check (char_length(nota) <= 2000),
  saltato             boolean not null default false,
  trainer_sessione_id uuid,                              -- riga collegata in guitartrainer_sessioni
  creata_il           timestamptz not null default now(),
  deleted_at          timestamptz
);

create index if not exists totalguitar_obiettivi_user_idx      on public.totalguitar_obiettivi (user_id);
create index if not exists totalguitar_sottobiettivi_user_idx  on public.totalguitar_sottobiettivi (user_id);
create index if not exists totalguitar_sottobiettivi_ob_idx    on public.totalguitar_sottobiettivi (obiettivo_id);
create index if not exists totalguitar_esercizi_user_idx       on public.totalguitar_esercizi (user_id);
create index if not exists totalguitar_sessioni_user_idx       on public.totalguitar_sessioni (user_id, iniziata_il);
create index if not exists totalguitar_esecuzioni_user_idx     on public.totalguitar_esecuzioni (user_id, creata_il);
create index if not exists totalguitar_esecuzioni_ses_idx      on public.totalguitar_esecuzioni (sessione_id);
create index if not exists totalguitar_esecuzioni_es_idx       on public.totalguitar_esecuzioni (esercizio_id);
create index if not exists totalguitar_esecuzioni_doc_idx      on public.totalguitar_esecuzioni (document_id);
create index if not exists totalguitar_esecuzioni_sotto_idx    on public.totalguitar_esecuzioni (sottobiettivo_id);


-- ---------------------------------------------------------------------
-- 2. PERMESSI E RLS: niente per "anon"; per "authenticated" solo le proprie righe
-- ---------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array['totalguitar_obiettivi', 'totalguitar_sottobiettivi', 'totalguitar_esercizi',
                           'totalguitar_tab_impostazioni', 'totalguitar_sessioni', 'totalguitar_esecuzioni']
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
as $$ select 1 $$;

revoke all on function public.totalguitar_schema_version() from public, anon;
grant execute on function public.totalguitar_schema_version() to authenticated;


-- ---------------------------------------------------------------------
-- 4. CONTROLLO FINALE: deve mostrare 6 righe, tutte con rowsecurity = true
-- ---------------------------------------------------------------------

select tablename, rowsecurity from pg_tables
where schemaname = 'public' and tablename like 'totalguitar\_%'
order by tablename;
