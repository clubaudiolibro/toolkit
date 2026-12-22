-- =====================================================================
-- Citazioni in Immagine — archivio delle citazioni su Supabase
--
-- Come si usa: Supabase → SQL Editor → New query → incolla TUTTO questo
-- file → Run. Si può rilanciare quante volte si vuole: non cancella dati
-- e non tocca le tabelle delle altre app.
--
-- Contiene:
--   * citazioni_stato  data di partenza dell'import dal Kobo (dopo la sostituzione dell'archivio)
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
  origine          text not null default 'manuale',      -- kobo | csv | manuale | epub (Lettore ePub) | scartata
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


-- Numero nel nome dei file e sulla carta (ordine di creazione). Lo assegna l'app alla prima creazione:
-- ultimo numero usato + 1. Dal ripristino del 18/12/2026 dall'Excel le create sono numerate 1, 2, 3…
alter table public.citazioni add column if not exists num_file integer;


-- Stato dell'import dal Kobo (una riga per utente):
--   kobo_dal       entrano solo le evidenziazioni del Kobo successive a questa data
--                  (vuota = la fissa la prossima importazione: ultima evidenziazione già in archivio)
--   ripristino_il  quando l'archivio è stato sostituito con un file
create table if not exists public.citazioni_stato (
  user_id        uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  kobo_dal       timestamptz,
  ripristino_il  timestamptz
);


-- ---------------------------------------------------------------------
-- 2. PERMESSI E RLS: niente per "anon"; per "authenticated" solo le proprie righe
-- ---------------------------------------------------------------------

alter table public.citazioni enable row level security;
revoke all on table public.citazioni from anon;
grant select, insert, update, delete on table public.citazioni to authenticated;
drop policy if exists citazioni_own on public.citazioni;
create policy citazioni_own on public.citazioni for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));


alter table public.citazioni_stato enable row level security;
revoke all on table public.citazioni_stato from anon;
grant select, insert, update, delete on table public.citazioni_stato to authenticated;
drop policy if exists citazioni_stato_own on public.citazioni_stato;
create policy citazioni_stato_own on public.citazioni_stato for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));


-- ---------------------------------------------------------------------
-- 3. CONTROLLO FINALE: 2 righe (citazioni e citazioni_stato), entrambe con rowsecurity = true
-- ---------------------------------------------------------------------

select tablename, rowsecurity from pg_tables
where schemaname = 'public' and tablename in ('citazioni', 'citazioni_stato');
