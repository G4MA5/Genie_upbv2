-- =====================================================================
-- GENIE UPB : remise à zéro pour l'édition 2026
-- Étape 2/2 : VIDE les tables propres à une édition.
--
-- ATTENTION : DESTRUCTIF. À ne lancer qu'après :
--   1. avoir exécuté 01_archiver_2025.sql et contrôlé les chiffres ;
--   2. avoir une sauvegarde Supabase récente ;
--   3. l'accord de toute l'équipe.
--
-- Par sécurité, le script se termine par ROLLBACK : l'exécuter tel quel
-- ne supprime rien. Pour vraiment vider, remplacer la dernière ligne
-- "rollback;" par "commit;".
--
-- Tables vidées      : equipe, membre, invite, presence
--                      (données propres à l'édition 2025).
-- Tables conservées  : user, super_user, categorie, concours, actualite
--                      (comptes et référentiels réutilisés en 2026).
--                      Elles sont déjà copiées dans archive_2025.
-- TRUNCATE est lancé sans CASCADE : si une autre table dépend de celles-ci,
-- la commande échoue au lieu d'effacer ailleurs.
-- =====================================================================

begin;

-- Garde-fou : l'archive doit exister et correspondre aux données actuelles.
do $$
declare
  t      text;
  n_now  bigint;
  n_arc  bigint;
begin
  foreach t in array array['equipe', 'membre', 'invite', 'presence']
  loop
    select nb_lignes into n_arc
      from archive_2025.archive_info where nom_table = t;
    if n_arc is null then
      raise exception 'Pas d''archive pour % : lancer 01_archiver_2025.sql', t;
    end if;

    execute format('select count(*) from public.%I', t) into n_now;
    if n_now <> n_arc then
      raise exception
        'Des données ont changé depuis l''archivage (% : % maintenant, % archivées). Refaire une archive.',
        t, n_now, n_arc;
    end if;
  end loop;
end $$;

truncate table public.presence, public.membre, public.equipe, public.invite
  restart identity;

-- Contrôle visuel : tout doit être à 0.
select 'equipe'   as table_vidée, count(*) from public.equipe
union all select 'membre',   count(*) from public.membre
union all select 'invite',   count(*) from public.invite
union all select 'presence', count(*) from public.presence;

rollback;  -- remplacer par "commit;" pour valider réellement
