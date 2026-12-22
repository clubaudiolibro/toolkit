-- =====================================================================
-- Toolbox — «Sincronizza ora» e avvio puntuale della sincronizzazione alle 03:00
--
-- Come si usa (una volta sola):
--   1. crea su GitHub la chiave descritta in docs/strumenti/audiolibri.md;
--   2. Supabase → SQL Editor → New query → incolla TUTTO questo file;
--   3. sostituisci INCOLLA_QUI_LA_CHIAVE (poche righe più sotto) con la chiave;
--   4. Run. Se il risultato è "avviata" funziona tutto. Poi elimina la query dall'editor.
-- Si può rilanciare quando si vuole: con una chiave nuova la sostituisce, senza chiave tiene quella salvata.
--
-- La chiave resta cifrata nel Vault di Supabase: il browser non la vede mai. NON scriverla in questa repo.
-- =====================================================================

do $$
declare
  chiave  text := btrim('INCOLLA_QUI_LA_CHIAVE');
  vecchia uuid;
begin
  select id into vecchia from vault.secrets where name = 'toolkit_github_sync';
  if chiave like 'INCOLLA%' then
    if vecchia is null then
      raise exception 'Manca la chiave: sostituisci INCOLLA_QUI_LA_CHIAVE con la chiave creata su GitHub e premi di nuovo Run.';
    end if;
  elsif chiave !~ '^(github_pat_|ghp_)[A-Za-z0-9_]+$' then
    raise exception 'Questa non sembra una chiave di GitHub: deve iniziare con github_pat_';
  elsif vecchia is null then
    perform vault.create_secret(chiave, 'toolkit_github_sync', 'Avvia la sincronizzazione degli audiolibri');
  else
    perform vault.update_secret(vecchia, chiave);
  end if;
end $$;

create extension if not exists http with schema extensions;
create extension if not exists pg_cron;

-- Ora dell'ultimo avvio: evita doppioni se si preme più volte. Nessun accesso dal browser.
create table if not exists public.audiolibri_sync (
  id        boolean primary key default true check (id),
  avviata_il timestamptz not null default '-infinity'
);
insert into public.audiolibri_sync (id) values (true) on conflict (id) do nothing;
alter table public.audiolibri_sync enable row level security;
revoke all on table public.audiolibri_sync from anon, authenticated;

-- Chiede a GitHub di avviare la sincronizzazione. Può fare SOLO questo.
-- Risponde: avviata | in_corso | manca_chiave | chiave_scaduta | permessi | rete | errore
create or replace function public.audiolibri_sync_avvia()
returns text
language plpgsql security definer
set search_path = extensions, pg_temp
as $$
declare
  chiave text;
  ultima timestamptz;
  stato  integer;
begin
  select avviata_il into ultima from public.audiolibri_sync where id for update;
  if ultima > now() - interval '60 seconds' then return 'in_corso'; end if;

  select decrypted_secret into chiave from vault.decrypted_secrets where name = 'toolkit_github_sync';
  if chiave is null then return 'manca_chiave'; end if;

  begin
    select r.status into stato from extensions.http((
      'POST',
      'https://api.github.com/repos/clubaudiolibro/dashboard-audiolibri-automation/actions/workflows/audiobook-export.yml/dispatches',
      array[
        extensions.http_header('Authorization', 'Bearer ' || chiave),
        extensions.http_header('Accept', 'application/vnd.github+json'),
        extensions.http_header('User-Agent', 'toolkit-audiolibri')
      ],
      'application/json',
      '{"ref":"main"}'
    )::extensions.http_request) as r;
  exception when others then
    return 'rete';
  end;

  if stato between 200 and 299 then
    update public.audiolibri_sync set avviata_il = now() where id;
    return 'avviata';
  end if;
  return case when stato = 401 then 'chiave_scaduta' when stato in (403, 404) then 'permessi' else 'errore' end;
end $$;

revoke all on function public.audiolibri_sync_avvia() from public, anon;
grant execute on function public.audiolibri_sync_avvia() to authenticated;

-- Ogni notte alle 03:00 italiane. L'orologio di Supabase è in UTC: prova alle 01 e alle 02 UTC
-- e parte solo quando in Italia sono le 3 (così vale sia con l'ora legale sia con quella solare).
select cron.schedule('audiolibri-sync-notte', '0 1,2 * * *',
  $$select public.audiolibri_sync_avvia() where extract(hour from now() at time zone 'Europe/Rome') = 3$$);

notify pgrst, 'reload schema';

-- Prova immediata: deve rispondere "avviata"
select public.audiolibri_sync_avvia() as risultato;
