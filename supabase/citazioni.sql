-- =====================================================================
-- Citazioni in Immagine — archivio delle citazioni su Supabase
--
-- Come si usa: Supabase → SQL Editor → New query → incolla TUTTO questo
-- file → Run. Si può rilanciare quante volte si vuole: non cancella dati
-- e non tocca le tabelle delle altre app.
--
-- Contiene:
--   * citazioni   una riga per citazione (importata dal Kobo, da CSV o scritta a mano)
--                 con lo stato «creata» (immagine già fatta) e la data in cui è stata creata
--   * sicurezza a livello di riga (RLS): ognuno vede solo le proprie righe
--   * nessun accesso al ruolo "anon" (chi non ha fatto login)
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. TABELLA
-- ---------------------------------------------------------------------

create table if not exists public.citazioni (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  numero           bigint generated always as identity,   -- numero fisso, usato nel nome dei file
  chiave           text not null,          -- impronta di libro + testo originale: evita i doppioni a ogni import
  titolo           text not null default '',
  autore           text not null default '',
  testo            text not null default '',
  creata           boolean not null default false,
  creata_il        timestamptz,
  origine          text not null default 'manuale',      -- kobo | csv | manuale
  ordine           double precision not null default 0,  -- posizione nel libro (per l'ordinamento)
  evidenziata_il   timestamptz,                          -- data dell'evidenziazione sul Kobo
  aggiunta_il      timestamptz not null default now(),
  aggiornato_il    timestamptz not null default now(),
  unique (user_id, chiave)
);

create index if not exists citazioni_user_idx on public.citazioni (user_id, titolo, ordine);

-- aggiornato_il si aggiorna da solo a ogni modifica
create or replace function public.citazioni_touch()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.aggiornato_il := now();
  return new;
end;
$$;

drop trigger if exists citazioni_touch on public.citazioni;
create trigger citazioni_touch before update on public.citazioni
  for each row execute function public.citazioni_touch();


-- Numero nel nome dei file (ordine di creazione). Lo assegna l'app alla prima creazione:
-- ultimo numero usato + 1, mai meno di 105. Vuoto = citazione creata prima di questa regola.
alter table public.citazioni add column if not exists num_file integer;

-- Regola del 14/12/2026: «La gente si contorce per il terrore…» (Un mondo altrove) è la numero 104.
update public.citazioni
   set num_file = 104, creata = true, creata_il = coalesce(creata_il, now())
 where num_file is null
   and titolo ilike '%mondo altrove%'
   and testo ilike 'la gente si contorce per il terrore%';


-- ---------------------------------------------------------------------
-- 2. PERMESSI E RLS: niente per "anon"; per "authenticated" solo le proprie righe
-- ---------------------------------------------------------------------

alter table public.citazioni enable row level security;
revoke all on table public.citazioni from anon;
grant select, insert, update, delete on table public.citazioni to authenticated;
drop policy if exists citazioni_own on public.citazioni;
create policy citazioni_own on public.citazioni for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));


-- ---------------------------------------------------------------------
-- 3. CONTROLLO FINALE: 1 riga con rowsecurity = true, poi la citazione 104
-- ---------------------------------------------------------------------

select tablename, rowsecurity from pg_tables
where schemaname = 'public' and tablename = 'citazioni';

-- deve mostrare la citazione numero 104
select num_file, titolo, left(testo, 60) as inizio from public.citazioni where num_file = 104;
