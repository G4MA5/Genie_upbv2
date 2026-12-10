-- Application benevole : preferences, historique complet, notifications
-- A lancer une fois dans Supabase (SQL Editor). Sans danger si relance.
--
--   1. user.rappels_planning : le benevole veut-il recevoir les rappels de
--      planning (vrai par defaut) ;
--   2. scan_tentative : scans qui n'ont rien enregistre (deja scanne ou
--      refuse), pour l'historique du scanneur et ses statistiques ;
--   3. notification_benevole : la cloche de l'application.

begin;

alter table public."user"
  add column if not exists rappels_planning boolean not null default true;

-- 2) Scans non enregistres ---------------------------------------------------
-- Un scan accepte reste dans activite. Ici : les autres, avec leur motif.
-- id_client evite les doublons quand un scan fait hors ligne est renvoye.
create table if not exists public.scan_tentative (
  id           int generated always as identity primary key,
  id_scanneur  int not null references public."user"(id),
  id_planning  int references public.planning_scan(id),
  id_qrcode    int references public.qrcode(id),
  poste        text,
  resultat     text not null check (resultat in ('deja_scanne', 'refuse')),
  code         text,
  message      text not null,
  date_heure   timestamptz not null default now(),
  id_client    uuid
);

create index if not exists scan_tentative_par_scanneur
  on public.scan_tentative (id_scanneur, date_heure desc);

create unique index if not exists scan_tentative_id_client_unique
  on public.scan_tentative (id_client) where id_client is not null;

-- 3) Notifications -----------------------------------------------------------
create table if not exists public.notification_benevole (
  id        int generated always as identity primary key,
  id_user   int not null references public."user"(id) on delete cascade,
  titre     text not null,
  message   text not null,
  cree_le   timestamptz not null default now(),
  lue_le    timestamptz
);

create index if not exists notification_benevole_par_user
  on public.notification_benevole (id_user, cree_le desc);

alter table public.scan_tentative        enable row level security;
alter table public.notification_benevole enable row level security;

commit;

-- ---------------------------------------------------------------------
-- Pour annuler (a lancer a la main, jamais automatiquement) :
--   drop table if exists public.notification_benevole;
--   drop table if exists public.scan_tentative;
--   alter table public."user" drop column if exists rappels_planning;
