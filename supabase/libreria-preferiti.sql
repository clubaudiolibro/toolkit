-- =====================================================================
-- Toolbox — app «Libreria»: preferiti (set di filtri salvati con un nome)
--
-- Come si usa: Supabase → SQL Editor → New query → incolla TUTTO questo
-- file → Run. Si può rilanciare quante volte si vuole: non cancella dati.
--
-- Serve ad avere gli stessi preferiti su ogni dispositivo. Crea solo la tabella
-- `libreria_preferiti` (una riga per utente) e non tocca nessun'altra tabella.
-- Ogni utente con login vede e modifica solo la propria riga; nessun accesso per "anon".
-- =====================================================================

create table if not exists public.libreria_preferiti (
  user_id       uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  elenco        jsonb not null default '[]'::jsonb check (jsonb_typeof(elenco) = 'array'),
  aggiornato_il timestamptz not null default now()
);

alter table public.libreria_preferiti enable row level security;

revoke all on table public.libreria_preferiti from anon, authenticated;
grant select, insert, update on table public.libreria_preferiti to authenticated;

drop policy if exists "libreria_preferiti_own" on public.libreria_preferiti;
create policy "libreria_preferiti_own" on public.libreria_preferiti
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Controllo finale: deve restituire tabella_protetta = true
select rowsecurity as tabella_protetta
from pg_tables where schemaname = 'public' and tablename = 'libreria_preferiti';
