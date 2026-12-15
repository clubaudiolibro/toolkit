-- =====================================================================
-- Toolbox — app «Libreria»: copertine degli audiolibri
--
-- Come si usa: Supabase → SQL Editor → New query → incolla TUTTO questo
-- file → Run. Si può rilanciare quante volte si vuole: non cancella dati.
-- Serve che supabase/audiolibri.sql sia già stato eseguito (lo è, se il Diario
-- si aggiorna da solo). Non modifica la tabella `audiolibri`.
--
-- Crea:
--   1. la tabella `audiolibri_copertine` (una riga per pagina Notion);
--   2. lo spazio file PRIVATO `copertine-audiolibri` (mini/ e media/, solo WebP).
--
-- Chi scrive: SOLO l'automazione notturna (repo dashboard-audiolibri-automation,
--             sync_covers.py) con la chiave segreta.
-- Chi legge:  SOLO utenti con login (ruolo "authenticated"). Nessun accesso per "anon".
-- =====================================================================

create table if not exists public.audiolibri_copertine (
  pagina_id     text primary key,            -- id della pagina Notion
  pos           integer not null,            -- stessa posizione della riga in `audiolibri`
  titolo        text not null default '',    -- per controllare che le due tabelle siano allineate
  firma         text not null default '',    -- impronta della copertina originale
  file          text not null default '',    -- nome del file, senza cartella né ".webp" ('' = senza copertina)
  colore        text not null default '',    -- colore principale, es. #0f5c73
  aggiornato_il timestamptz not null default now()
);

alter table public.audiolibri_copertine enable row level security;

revoke all on table public.audiolibri_copertine from anon, authenticated;
grant select on table public.audiolibri_copertine to authenticated;
grant select, insert, delete on table public.audiolibri_copertine to service_role;

drop policy if exists "audiolibri_copertine_read" on public.audiolibri_copertine;
create policy "audiolibri_copertine_read" on public.audiolibri_copertine
  for select to authenticated
  using (true);

-- Sostituisce tutto l'elenco in una sola transazione (come audiolibri_replace).
create or replace function public.audiolibri_copertine_replace(p_rows jsonb)
returns integer
language plpgsql security invoker
set search_path = ''
as $$
declare
  n integer;
begin
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then
    raise exception 'Nessuna riga ricevuta: sostituzione annullata';
  end if;

  delete from public.audiolibri_copertine where true;

  insert into public.audiolibri_copertine (pagina_id, pos, titolo, firma, file, colore)
  select r ->> 'pagina_id', (r ->> 'pos')::integer, coalesce(r ->> 'titolo', ''),
         coalesce(r ->> 'firma', ''), coalesce(r ->> 'file', ''), coalesce(r ->> 'colore', '')
  from jsonb_array_elements(p_rows) as t(r);

  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function public.audiolibri_copertine_replace(jsonb) from public, anon, authenticated;
grant execute on function public.audiolibri_copertine_replace(jsonb) to service_role;

-- Spazio file privato: al massimo 1 MB per immagine, solo WebP
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('copertine-audiolibri', 'copertine-audiolibri', false, 1048576, array['image/webp'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "copertine_audiolibri_read" on storage.objects;
create policy "copertine_audiolibri_read" on storage.objects
  for select to authenticated
  using (bucket_id = 'copertine-audiolibri');

-- Controllo finale: deve restituire una riga con tabella_protetta = true e spazio_privato = true
select (select rowsecurity from pg_tables where schemaname = 'public' and tablename = 'audiolibri_copertine') as tabella_protetta,
       (select not public from storage.buckets where id = 'copertine-audiolibri') as spazio_privato;
