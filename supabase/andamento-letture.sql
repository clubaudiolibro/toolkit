-- =====================================================================
-- Toolbox — app «Libreria»: andamento delle letture (dati di ABK Player)
--
-- Come si usa: Supabase → SQL Editor → New query → incolla TUTTO questo
-- file → Run. Si può rilanciare quante volte si vuole: non cancella dati.
--
-- Crea solo la tabella `andamento_letture` (una riga per libro finito) e non tocca
-- nessun'altra tabella.
--
-- Chi scrive: ABK Player (i punti del grafico, quando un libro è finito) e la Libreria
--             (solo `pagina_id`, quando si abbina a mano un libro non riconosciuto).
-- Chi legge:  ogni utente con login vede e modifica solo le proprie righe; nessun accesso per "anon".
-- =====================================================================

create table if not exists public.andamento_letture (
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  libro         text not null,                 -- codice del libro in ABK Player
  titolo        text not null default '',
  durata_min    integer not null default 0,
  fine          date,                          -- giorno in cui il libro è finito
  a_ore         boolean not null default false, -- true = letto in un giorno solo: i punti sono orari
  punti         jsonb not null default '[]'::jsonb check (jsonb_typeof(punti) = 'array'),  -- [["2026-12-05T12:00", 33.3], ...]
  pagina_id     text,                          -- pagina Notion scelta a mano (vuoto = abbinamento automatico)
  aggiornato_il timestamptz not null default now(),
  primary key (user_id, libro)
);

alter table public.andamento_letture enable row level security;

revoke all on table public.andamento_letture from anon, authenticated;
grant select, insert, update on table public.andamento_letture to authenticated;

drop policy if exists "andamento_letture_own" on public.andamento_letture;
create policy "andamento_letture_own" on public.andamento_letture
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Controllo finale: deve restituire tabella_protetta = true
select rowsecurity as tabella_protetta
from pg_tables where schemaname = 'public' and tablename = 'andamento_letture';
