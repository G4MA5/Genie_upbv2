-- =====================================================================
-- GENIE UPB : archivage de l'édition 2025
-- Étape 1/2 : COPIE des données dans le schéma "archive_2025".
--
-- Ce script ne supprime RIEN. Il fait seulement une copie figée.
-- Il échoue (et annule tout) si le schéma ou une table d'archive existe
-- déjà : impossible d'écraser une archive par erreur.
--
-- À exécuter dans Supabase > SQL Editor, UNE SEULE FOIS, après avoir fait
-- une sauvegarde (Supabase > Database > Backups).
-- =====================================================================

-- Photo cohérente : toutes les copies voient la base au même instant, même
-- si quelqu'un s'inscrit pendant l'archivage.
begin isolation level repeatable read;

create schema archive_2025;

-- Journal de l'archivage : permet de contrôler les chiffres plus tard.
create table archive_2025.archive_info (
  nom_table   text primary key,
  nb_lignes   bigint not null,
  archive_le  timestamptz not null default now()
);

do $$
declare
  t      text;
  n_src  bigint;
  n_arc  bigint;
begin
  foreach t in array array[
    'actualite', 'categorie', 'concours', 'equipe', 'invite',
    'membre', 'presence', 'super_user', 'user'
  ]
  loop
    -- Copie des lignes (les contraintes ne sont pas copiées : c'est une
    -- photo en lecture seule, pas une table vivante).
    execute format('create table archive_2025.%I as table public.%I', t, t);

    -- Contrôle : autant de lignes dans la copie que dans la source.
    execute format('select count(*) from public.%I', t)       into n_src;
    execute format('select count(*) from archive_2025.%I', t) into n_arc;
    if n_src <> n_arc then
      raise exception 'Archivage annulé : % a % lignes, la copie en a %',
        t, n_src, n_arc;
    end if;

    insert into archive_2025.archive_info (nom_table, nb_lignes)
    values (t, n_arc);

    -- Données personnelles : RLS activé sans aucune règle = personne ne
    -- peut lire via l'API publique. Seuls les rôles d'administration
    -- de la base (SQL Editor, service role) y accèdent.
    execute format('alter table archive_2025.%I enable row level security', t);
  end loop;
end $$;

alter table archive_2025.archive_info enable row level security;

revoke all on schema archive_2025 from anon, authenticated;
revoke all on all tables in schema archive_2025 from anon, authenticated;

commit;

-- Vérification : le nombre de lignes archivées par table.
select * from archive_2025.archive_info order by nom_table;
