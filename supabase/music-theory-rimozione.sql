-- =====================================================================
-- Rimozione delle tabelle della vecchia app «Music Theory» (lezioni e percorsi)
--
-- Music Theory è diventata Guitar Trainer: lezioni, percorsi e ripassi non
-- esistono più e le loro tabelle non servono. Questo script le CANCELLA
-- DEFINITIVAMENTE, con tutti i dati (lezioni completate, schede di ripasso,
-- impostazioni). Non si può annullare.
--
-- Eseguirlo SOLO dopo il merge, quando Guitar Trainer funziona.
-- Come si usa: Supabase → SQL Editor → New query → incolla TUTTO → Run.
-- Si può rilanciare: se le tabelle non ci sono più non succede niente.
-- Tocca solo le tabelle con prefisso musictheory_.
-- =====================================================================

drop table if exists public.musictheory_schede;
drop table if exists public.musictheory_lezioni;
drop table if exists public.musictheory_impostazioni;
drop function if exists public.musictheory_schema_version();

-- CONTROLLO FINALE: deve dire "Nessuna tabella musictheory_ rimasta"
select case when count(*) = 0 then 'Nessuna tabella musictheory_ rimasta'
            else count(*) || ' tabelle musictheory_ ancora presenti' end as risultato
from pg_tables
where schemaname = 'public' and tablename like 'musictheory\_%';
