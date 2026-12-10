-- =====================================================================
-- GENIE UPB 2026 : rattrapage de postes_materiel_benevoles.sql
--
-- A lancer une fois dans Supabase (SQL Editor) par qui avait DEJA lance la
-- première version de postes_materiel_benevoles.sql. Le fichier ne supprime
-- rien et peut être relancé sans risque.
--
-- Ce qu'il change :
--   1. seance : auteur et date de création (les formations sont créées par
--      les responsables de catégorie), catégorie obligatoire ;
--   2. alerte_scan : canal (e-mail, SMS, WhatsApp), lien vers la formation,
--      et type "formation" pour notifier les participants d'une catégorie.
-- =====================================================================

begin;

-- 1) seance ---------------------------------------------------------------
alter table public.seance
  add column if not exists cree_par int references public."user"(id),
  add column if not exists cree_le  timestamptz not null default now();

-- La catégorie devient obligatoire, seulement si aucune ligne n'en est
-- dépourvue (sinon rien n'est changé et un message est affiché).
do $$
begin
  if exists (select 1 from public.seance where id_categorie is null) then
    raise notice 'seance : des lignes sans categorie, id_categorie reste facultatif.';
  else
    alter table public.seance alter column id_categorie set not null;
  end if;
end $$;

create index if not exists seance_par_categorie
  on public.seance (id_categorie, date_seance);

-- 2) alerte_scan ----------------------------------------------------------
alter table public.alerte_scan
  add column if not exists canal text not null default 'email',
  add column if not exists id_seance int references public.seance(id) on delete set null;

alter table public.alerte_scan
  drop constraint if exists alerte_scan_canal_check;

alter table public.alerte_scan
  add constraint alerte_scan_canal_check
  check (canal in ('email', 'sms', 'whatsapp'));

-- Retire l'ancien contrôle des types (son nom peut varier), puis le recrée
-- avec le type "formation".
do $$
declare c text;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.alerte_scan'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) like '%rappel_planning%'
  loop
    execute format('alter table public.alerte_scan drop constraint %I', c);
  end loop;
end $$;

alter table public.alerte_scan
  add constraint alerte_scan_type_check
  check (type in ('rappel_planning', 'mauvais_contexte', 'objet_defectueux', 'formation'));

commit;

-- ---------------------------------------------------------------------
-- Controle (facultatif) : les colonnes sont en place.
--
--   select table_name, column_name from information_schema.columns
--   where table_schema = 'public'
--     and ((table_name = 'seance' and column_name in ('cree_par', 'cree_le'))
--       or (table_name = 'alerte_scan' and column_name in ('canal', 'id_seance')))
--   order by table_name, column_name;
-- ---------------------------------------------------------------------
