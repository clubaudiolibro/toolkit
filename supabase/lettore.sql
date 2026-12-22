-- =====================================================================
-- Lettore ePub — libri in lettura su Supabase
--
-- Come si usa: Supabase → SQL Editor → New query → incolla TUTTO questo
-- file → Run. Si può rilanciare quante volte si vuole: non cancella dati
-- e non tocca le tabelle delle altre app.
--
-- Contiene:
--   * lettore_libri  una riga per libro in lettura: punto raggiunto, segnalibri, evidenziazioni
--   * spazio file privato "lettore-epub" con i file .epub, in <user_id>/<id>.epub
--   * sicurezza a livello di riga (RLS): ognuno vede solo i propri libri
--   * nessun accesso al ruolo "anon" (chi non ha fatto login)
-- Le citazioni evidenziate vanno nella tabella `citazioni` (supabase/citazioni.sql).
-- =====================================================================

create table if not exists public.lettore_libri (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  titolo          text not null default '',
  autore          text not null default '',
  file            text not null,                        -- percorso nello spazio "lettore-epub"
  peso            bigint not null default 0,
  copertina       text,                                 -- miniatura (data URL WebP o JPEG)
  posizione       text,                                 -- punto raggiunto (CFI)
  percentuale     double precision not null default 0,  -- da 0 a 1
  segnalibri      jsonb not null default '[]'::jsonb,
  evidenziazioni  jsonb not null default '[]'::jsonb,
  aggiunto_il     timestamptz not null default now(),
  letto_il        timestamptz                           -- ultima lettura
);
create index if not exists lettore_libri_user_idx on public.lettore_libri (user_id);

alter table public.lettore_libri enable row level security;
revoke all on table public.lettore_libri from anon;
grant select, insert, update, delete on table public.lettore_libri to authenticated;
drop policy if exists lettore_libri_own on public.lettore_libri;
create policy lettore_libri_own on public.lettore_libri for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Spazio file privato: solo .epub, massimo 50 MB l'uno
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('lettore-epub', 'lettore-epub', false, 52428800, array['application/epub+zip'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "lettore_epub_select" on storage.objects;
create policy "lettore_epub_select" on storage.objects for select to authenticated
  using (bucket_id = 'lettore-epub' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "lettore_epub_insert" on storage.objects;
create policy "lettore_epub_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'lettore-epub' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "lettore_epub_delete" on storage.objects;
create policy "lettore_epub_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'lettore-epub' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- CONTROLLO FINALE: una riga con rls = true e spazio_privato = true
select t.rowsecurity as rls, not b.public as spazio_privato
from pg_tables t, storage.buckets b
where t.schemaname = 'public' and t.tablename = 'lettore_libri' and b.id = 'lettore-epub';
