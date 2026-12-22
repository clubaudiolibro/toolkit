-- =====================================================================
-- NextMeal — preparazione del database Supabase
--
-- Come si usa: Supabase → SQL Editor → New query → incolla TUTTO questo
-- file → Run. Si può rilanciare quante volte si vuole: non cancella dati
-- e non tocca le tabelle delle altre app (tutte le tabelle qui hanno il
-- prefisso nm_).
--
-- Contiene:
--   * nm_foods      catalogo dei cibi (valori di una porzione normale)
--   * nm_templates  pasti tipo (elenco di cibi con porzione)
--   * nm_meals      pasti registrati (con una copia dei valori, così lo storico non cambia)
--   * nm_settings   profilo, obiettivo, frequenze settimanali, data dell'ultimo backup
--   * sicurezza a livello di riga (RLS): ognuno vede solo le proprie righe
--   * nessun accesso al ruolo "anon" (chi non ha fatto login)
--
-- Il peso corporeo NON è qui: NextMeal usa la tabella gym_measurements (creata da GymLog, ora ritirato).
-- Se quella tabella non c'è, l'app salva il peso in nm_settings.weight_kg.
--
-- I pasti fuori casa predefiniti (Pizza, Ristorante, Mensa, Pasto libero) li inserisce
-- l'app al primo avvio, perché qui nel SQL Editor non c'è un utente collegato.
--
-- Versione dello schema: 1 (vedi nm_schema_version e apps/nextmeal/js/config.js)
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. TABELLE
-- ---------------------------------------------------------------------

-- Catalogo: un cibo con i valori della sua porzione normale (archived_at valorizzato = in archivio)
create table if not exists public.nm_foods (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name           text not null,
  category       text not null,
  brand          text,
  portion_label  text,                        -- es. "1 piatto", "1 vasetto"
  portion_grams  numeric(6,1),                -- grammi della porzione normale (facoltativo)
  kcal           numeric(6,1) not null default 0,
  protein        numeric(5,1) not null default 0,
  carbs          numeric(5,1) not null default 0,
  fat            numeric(5,1) not null default 0,
  per100         jsonb,                       -- { kcal, protein, carbs, fat } per 100 g, se noti
  source         text not null default 'manuale',   -- 'generico' | 'off' | 'manuale' | 'predefinito'
  source_ref     text,                        -- id della tabella generica o codice a barre
  archived_at    timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- Pasti tipo: items = [{ food_id, size }]
create table if not exists public.nm_templates (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null,
  slot        text,                           -- momento suggerito (facoltativo)
  items       jsonb not null default '[]'::jsonb,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Pasti registrati. items = [{ food_id, name, category, size, kcal, protein, carbs, fat }]
-- con i valori della porzione normale al momento della registrazione; oil = olio aggiunto da solo.
create table if not exists public.nm_meals (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day         date not null,
  slot        text not null,
  items       jsonb not null default '[]'::jsonb,
  oil         boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Impostazioni (una riga per utente)
create table if not exists public.nm_settings (
  user_id         uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  sex             text,                       -- 'uomo' | 'donna'
  birth_year      smallint,
  height_cm       numeric(4,1),
  activity        numeric(4,3) not null default 1.375,
  goal            text not null default 'mantenimento',
  weight_kg       numeric(4,1),               -- solo se gym_measurements non c'è
  freq            jsonb,                      -- { categoria: [min, max] }; null = valori predefiniti
  fruit           jsonb,                      -- [min, max] frutti al giorno; null = predefinito
  last_backup_at  timestamptz,
  seeded_at       timestamptz,                -- pasti fuori casa predefiniti già inseriti
  updated_at      timestamptz not null default now()
);

-- Vincoli (aggiunti solo se mancano, così il file resta rilanciabile)
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'nm_foods_category_check') then
    alter table public.nm_foods add constraint nm_foods_category_check
      check (category in ('carboidrati', 'carne_bianca', 'carne_rossa', 'pesce', 'uova', 'legumi', 'formaggi',
                          'salumi', 'verdura', 'frutta', 'colazione', 'altro', 'fuori'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'nm_foods_values_check') then
    alter table public.nm_foods add constraint nm_foods_values_check
      check (kcal between 0 and 5000 and protein between 0 and 500 and carbs between 0 and 1000 and fat between 0 and 500
             and (portion_grams is null or portion_grams > 0));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'nm_foods_source_check') then
    alter table public.nm_foods add constraint nm_foods_source_check
      check (source in ('generico', 'off', 'manuale', 'predefinito'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'nm_meals_slot_check') then
    alter table public.nm_meals add constraint nm_meals_slot_check
      check (slot in ('colazione', 'pranzo', 'spuntino', 'cena'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'nm_meals_items_check') then
    alter table public.nm_meals add constraint nm_meals_items_check check (jsonb_typeof(items) = 'array');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'nm_templates_items_check') then
    alter table public.nm_templates add constraint nm_templates_items_check check (jsonb_typeof(items) = 'array');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'nm_settings_values_check') then
    alter table public.nm_settings add constraint nm_settings_values_check
      check ((sex is null or sex in ('uomo', 'donna'))
         and (birth_year is null or birth_year between 1900 and 2100)
         and (height_cm is null or height_cm between 100 and 250)
         and (weight_kg is null or weight_kg between 20 and 400)
         and activity between 1 and 2.5
         and goal in ('mantenimento', 'perdita', 'massa'));
  end if;
end $$;

-- Indici per le ricerche più frequenti
create index if not exists nm_foods_user_idx      on public.nm_foods (user_id);
create index if not exists nm_templates_user_idx  on public.nm_templates (user_id);
create index if not exists nm_meals_user_day_idx  on public.nm_meals (user_id, day);


-- ---------------------------------------------------------------------
-- 2. PERMESSI E RLS: niente per "anon"; per "authenticated" solo le proprie righe
-- ---------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array['nm_foods', 'nm_templates', 'nm_meals', 'nm_settings']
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
-- 3. RIPRISTINO DEL BACKUP
--
-- nm_restore(payload) sostituisce TUTTI i dati NextMeal dell'utente collegato con quelli del
-- file di backup (payload = la parte "data" del file JSON). Tutto avviene in un'unica
-- operazione: se qualcosa va storto non cambia niente.
-- "security invoker": gira con i permessi dell'utente, quindi valgono le regole RLS;
-- user_id viene sempre preso dall'utente collegato, mai dal file.
-- ---------------------------------------------------------------------

create or replace function public.nm_restore(payload jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  s  jsonb := payload->'settings';
begin
  if me is null then
    raise exception 'Utente non collegato';
  end if;
  if payload is null or jsonb_typeof(payload) <> 'object' then
    raise exception 'File di backup non valido';
  end if;

  delete from public.nm_meals     where user_id = me;
  delete from public.nm_templates where user_id = me;
  delete from public.nm_foods     where user_id = me;

  insert into public.nm_foods (id, user_id, name, category, brand, portion_label, portion_grams, kcal, protein, carbs, fat,
                               per100, source, source_ref, archived_at, created_at, updated_at)
  select r.id, me, r.name, r.category, r.brand, r.portion_label, r.portion_grams,
         coalesce(r.kcal, 0), coalesce(r.protein, 0), coalesce(r.carbs, 0), coalesce(r.fat, 0),
         r.per100, coalesce(r.source, 'manuale'), r.source_ref, r.archived_at,
         coalesce(r.created_at, now()), coalesce(r.updated_at, now())
  from jsonb_populate_recordset(null::public.nm_foods, coalesce(payload->'foods', '[]')) r;

  insert into public.nm_templates (id, user_id, name, slot, items, created_at, updated_at)
  select r.id, me, r.name, r.slot, coalesce(r.items, '[]'::jsonb), coalesce(r.created_at, now()), coalesce(r.updated_at, now())
  from jsonb_populate_recordset(null::public.nm_templates, coalesce(payload->'templates', '[]')) r;

  insert into public.nm_meals (id, user_id, day, slot, items, oil, created_at, updated_at)
  select r.id, me, r.day, r.slot, coalesce(r.items, '[]'::jsonb), coalesce(r.oil, false),
         coalesce(r.created_at, now()), coalesce(r.updated_at, now())
  from jsonb_populate_recordset(null::public.nm_meals, coalesce(payload->'meals', '[]')) r;

  -- impostazioni: profilo, obiettivo e frequenze (la data dell'ultimo backup resta quella attuale)
  if jsonb_typeof(s) = 'object' then
    insert into public.nm_settings (user_id, sex, birth_year, height_cm, activity, goal, weight_kg, freq, fruit, seeded_at, updated_at)
    values (me, s->>'sex', (s->>'birth_year')::smallint, (s->>'height_cm')::numeric,
            coalesce((s->>'activity')::numeric, 1.375), coalesce(s->>'goal', 'mantenimento'),
            (s->>'weight_kg')::numeric, s->'freq', s->'fruit', now(), now())
    on conflict (user_id) do update
      set sex = excluded.sex, birth_year = excluded.birth_year, height_cm = excluded.height_cm,
          activity = excluded.activity, goal = excluded.goal, weight_kg = excluded.weight_kg,
          freq = excluded.freq, fruit = excluded.fruit, seeded_at = now(), updated_at = now();
  end if;

  return jsonb_build_object(
    'foods',     (select count(*) from public.nm_foods     where user_id = me),
    'templates', (select count(*) from public.nm_templates where user_id = me),
    'meals',     (select count(*) from public.nm_meals     where user_id = me));
end;
$$;

revoke all on function public.nm_restore(jsonb) from public, anon;
grant execute on function public.nm_restore(jsonb) to authenticated;


-- ---------------------------------------------------------------------
-- 4. VERSIONE DELLO SCHEMA (l'app la controlla all'avvio)
-- ---------------------------------------------------------------------

create or replace function public.nm_schema_version()
returns integer
language sql immutable
set search_path = ''
as $$ select 1 $$;

revoke all on function public.nm_schema_version() from public, anon;
grant execute on function public.nm_schema_version() to authenticated;


-- ---------------------------------------------------------------------
-- 5. CONTROLLO FINALE: deve mostrare 4 righe, tutte con rowsecurity = true
-- ---------------------------------------------------------------------

select tablename, rowsecurity from pg_tables
where schemaname = 'public' and tablename like 'nm\_%'
order by tablename;
