-- =====================================================================
-- GuitarSlice — preparazione del database Supabase
--
-- Come si usa: Supabase → SQL Editor → New query → incolla TUTTO questo
-- file → Run. Si può rilanciare quante volte si vuole: non cancella dati
-- e non tocca le tabelle delle altre app.
--
-- Contiene (già tutto quello che servirà nelle 5 fasi):
--   * guitarslice_cartelle      cartelle, annidabili senza limiti
--   * guitarslice_tablature     i brani (il file sta nello spazio privato)
--   * guitarslice_parti         parti «Focus»: un intervallo di battute
--   * guitarslice_sync          video YouTube e punti di sincronizzazione
--   * guitarslice_impostazioni  memoria di ogni brano e note personali
--   * spazio file privato "guitarslice", file in <user_id>/...
--   * sicurezza a livello di riga (RLS): ognuno vede solo le proprie righe
--   * nessun accesso al ruolo "anon" (chi non ha fatto login)
-- =====================================================================

create table if not exists public.guitarslice_cartelle (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nome      text not null check (btrim(nome) <> ''),
  padre_id  uuid,
  ordine    integer not null default 0,
  creata_il timestamptz not null default now(),
  unique (id, user_id),
  -- la cartella padre deve essere dello stesso utente; non si elimina una cartella che ne contiene altre
  foreign key (padre_id, user_id) references public.guitarslice_cartelle (id, user_id)
);

create table if not exists public.guitarslice_tablature (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  titolo      text not null default '',
  artista     text not null default '',
  cartella_id uuid,
  file_path   text not null,                 -- percorso nello spazio "guitarslice"
  peso        bigint not null default 0,
  battute     integer not null default 0,
  preferito   boolean not null default false,
  creata_il   timestamptz not null default now(),
  aperta_il   timestamptz,
  unique (id, user_id),
  foreign key (cartella_id, user_id) references public.guitarslice_cartelle (id, user_id)
);

create table if not exists public.guitarslice_parti (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tablatura_id   uuid not null,
  nome           text not null check (btrim(nome) <> ''),
  battuta_inizio integer not null check (battuta_inizio >= 1),
  battuta_fine   integer not null,
  traccia        integer not null default 0,
  preferito      boolean not null default false,
  creata_il      timestamptz not null default now(),
  check (battuta_fine >= battuta_inizio),
  foreign key (tablatura_id, user_id) references public.guitarslice_tablature (id, user_id) on delete cascade
);

create table if not exists public.guitarslice_sync (
  tablatura_id  uuid primary key,
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  video_id      text not null,
  punti         jsonb not null default '[]'::jsonb,
  aggiornato_il timestamptz not null default now(),
  foreign key (tablatura_id, user_id) references public.guitarslice_tablature (id, user_id) on delete cascade
);

create table if not exists public.guitarslice_impostazioni (
  tablatura_id  uuid primary key,
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  dati          jsonb not null default '{}'::jsonb,   -- velocità, traccia, zoom, vista, loop, sorgente audio
  note          text not null default '',
  aggiornato_il timestamptz not null default now(),
  foreign key (tablatura_id, user_id) references public.guitarslice_tablature (id, user_id) on delete cascade
);

create index if not exists guitarslice_cartelle_idx  on public.guitarslice_cartelle  (user_id, padre_id);
create index if not exists guitarslice_tablature_idx on public.guitarslice_tablature (user_id, cartella_id);
create index if not exists guitarslice_parti_idx     on public.guitarslice_parti     (user_id, tablatura_id);

-- Niente cicli: una cartella non può finire dentro se stessa o dentro una sua sottocartella
create or replace function public.guitarslice_no_cicli() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.padre_id is not null then
    -- gli spostamenti dello stesso utente vanno uno alla volta (due insieme potrebbero formare un ciclo)
    perform pg_advisory_xact_lock(hashtext('guitarslice:' || new.user_id::text));
    if new.padre_id = new.id or exists (
      with recursive su as (
        select c.id, c.padre_id from public.guitarslice_cartelle c where c.id = new.padre_id
        union
        select c.id, c.padre_id from public.guitarslice_cartelle c join su on c.id = su.padre_id
      )
      select 1 from su where su.id = new.id
    ) then
      raise exception 'guitarslice: una cartella non può stare dentro se stessa' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists guitarslice_no_cicli on public.guitarslice_cartelle;
create trigger guitarslice_no_cicli before insert or update of padre_id on public.guitarslice_cartelle
  for each row execute function public.guitarslice_no_cicli();

-- Sicurezza: RLS su tutte le tabelle, niente ad "anon", ognuno solo le proprie righe
do $$
declare t text;
begin
  foreach t in array array['guitarslice_cartelle','guitarslice_tablature','guitarslice_parti','guitarslice_sync','guitarslice_impostazioni'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon', t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
    execute format('drop policy if exists %I on public.%I', t || '_own', t);
    execute format('create policy %I on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t || '_own', t);
  end loop;
end $$;

-- Spazio file privato, massimo 20 MB a file
insert into storage.buckets (id, name, public, file_size_limit)
values ('guitarslice', 'guitarslice', false, 20971520)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

drop policy if exists "guitarslice_file_select" on storage.objects;
create policy "guitarslice_file_select" on storage.objects for select to authenticated
  using (bucket_id = 'guitarslice' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "guitarslice_file_insert" on storage.objects;
create policy "guitarslice_file_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'guitarslice' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "guitarslice_file_update" on storage.objects;
create policy "guitarslice_file_update" on storage.objects for update to authenticated
  using (bucket_id = 'guitarslice' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'guitarslice' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "guitarslice_file_delete" on storage.objects;
create policy "guitarslice_file_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'guitarslice' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- CONTROLLO FINALE: devono comparire 5 righe, tutte con rls = true e spazio_privato = true
select t.tablename as tabella, t.rowsecurity as rls, not b.public as spazio_privato
from pg_tables t, storage.buckets b
where t.schemaname = 'public' and t.tablename like 'guitarslice\_%' and b.id = 'guitarslice'
order by t.tablename;
