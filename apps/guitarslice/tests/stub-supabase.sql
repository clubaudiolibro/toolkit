-- Solo per le prove in locale: imita il minimo di Supabase (ruoli, auth.uid(), schema storage).
create role anon nologin; create role authenticated nologin;
create role authenticator login password 'prova' noinherit; grant anon, authenticated to authenticator;
create schema auth; create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(coalesce(current_setting('request.jwt.claims', true), '')::json->>'sub', '')::uuid $$;
grant usage on schema auth, public to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (bucket_id text references storage.buckets, name text, primary key (bucket_id, name));
alter table storage.objects enable row level security;
create function storage.foldername(n text) returns text[] language sql immutable as
  $$ select (string_to_array(n, '/'))[1:array_length(string_to_array(n, '/'), 1) - 1] $$;
grant usage on schema storage to anon, authenticated;
grant select, insert, update, delete on storage.objects to anon, authenticated;
-- come su Supabase: le nuove tabelle di public sono concesse a tutti, è lo script a togliere i permessi
alter default privileges in schema public grant all on tables to anon, authenticated;
