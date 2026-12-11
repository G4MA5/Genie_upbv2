-- Hebergement reel des participants
-- A lancer une fois dans Supabase (SQL Editor). Sans danger si relance.
--
-- La demande d'hebergement est deja enregistree a l'inscription (user.hebergement).
-- Cette table note qui a reellement ete heberge, nuit par nuit : une ligne par
-- personne et par nuit. La nuit commence a 5 h le jour dit et finit a 5 h le lendemain.

begin;

create table if not exists public.hebergement_nuit (
  id_user        bigint not null references public."user"(id) on delete cascade,
  nuit           date not null,
  enregistre_par bigint references public."user"(id) on delete set null,
  enregistre_le  timestamptz not null default now(),
  primary key (id_user, nuit)
);

create index if not exists hebergement_nuit_date on public.hebergement_nuit (nuit);

-- Acces reserve au serveur (cle service_role), qui controle les droits.
alter table public.hebergement_nuit enable row level security;
revoke all on public.hebergement_nuit from anon, authenticated;

commit;
