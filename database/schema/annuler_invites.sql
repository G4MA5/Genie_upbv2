-- =====================================================================
-- GENIE UPB : RETOUR ARRIÈRE, PARTIE INVITÉS SEULEMENT
--
-- Remet la table "invite" dans l'état d'avant (colonnes et données 2025,
-- restaurées depuis archive_2025.invite) et retire ce que le schéma 2026
-- a ajouté POUR les invités. Les autres tables (equipe, membre, jury,
-- concours...) ne sont PAS touchées.
--
-- Ce que fait le script :
--   1. refuse de continuer s'il existe déjà des inscriptions d'invités 2026 ;
--   2. supprime les badges QR de type "invite" et leurs scans ;
--   3. supprime la table verification_code ;
--   4. retire la marque user.invite (les COMPTES créés pour des invités
--      sont conservés : à traiter à la main si besoin) ;
--   5. retire les colonnes ajoutées à "invite" et remet les anciennes
--      (presence, last_scan_date, ticket_envoyer) ;
--   6. recharge les invités 2025 depuis archive_2025.invite.
--
-- Il faut que 01_archiver_2025.sql ait été exécuté (sinon il s'arrête).
-- Par sécurité, le script se termine par ROLLBACK : tel quel, il ne change
-- rien. Pour appliquer, remplacer la dernière ligne par "commit;".
-- =====================================================================

begin;

-- 0) Garde-fous --------------------------------------------------------
do $$
declare n bigint;
begin
  if to_regclass('archive_2025.invite') is null then
    raise exception 'archive_2025.invite introuvable : rien à restaurer.';
  end if;

  -- Des invités 2026 existent-ils ? (colonne type_invite remplie)
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'invite'
      and column_name = 'type_invite'
  ) then
    execute 'select count(*) from public.invite where type_invite is not null' into n;
    if n > 0 then
      raise exception
        '% inscription(s) d''invités 2026 existent. Les exporter en CSV, puis les supprimer avec : delete from public.invite where type_invite is not null;',
        n;
    end if;
  end if;
end $$;

-- 1) Badges et scans des invités --------------------------------------
do $$
begin
  if to_regclass('public.activite') is not null
     and to_regclass('public.qrcode') is not null then
    delete from public.activite
      where id_qrcode in (select id from public.qrcode where type = 'invite');
    delete from public.qrcode where type = 'invite';
  end if;
end $$;

-- 2) Codes de vérification e-mail -------------------------------------
drop table if exists public.verification_code;

-- 3) Marque "invité" sur les comptes ----------------------------------
do $$
declare n bigint;
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'user'
      and column_name = 'invite'
  ) then
    execute 'select count(*) from public."user" where invite' into n;
    raise notice '% compte(s) créé(s) pour des invités sont conservés (seule la marque est retirée).', n;
  end if;
end $$;

alter table public."user" drop column if exists invite;

-- 4) Table invite : retour aux colonnes d'origine ---------------------
alter table public.invite
  drop column if exists id_user,
  drop column if exists type_invite,
  drop column if exists nom_entreprise,
  drop column if exists nom_representant,
  drop column if exists jours_prevus,
  drop column if exists consentement_le,
  drop column if exists cree_le,
  add column if not exists presence       int     default 0,
  add column if not exists last_scan_date text,
  add column if not exists ticket_envoyer boolean default false;

-- 5) Rechargement des invités 2025 ------------------------------------
delete from public.invite;

insert into public.invite
  (id, nom, prenom, statut, email, numero, valide,
   last_scan_date, presence, ticket_envoyer)
select
   id, nom, prenom, statut, email, numero, valide,
   last_scan_date, presence, ticket_envoyer
from archive_2025.invite;

-- Le compteur d'identifiants repart après le dernier invité restauré.
select setval(
  pg_get_serial_sequence('public.invite', 'id'),
  coalesce(max(id), 1),
  max(id) is not null
) from public.invite;

-- Contrôle : doit égaler le nombre archivé.
select (select count(*) from public.invite)                         as invites_restaures,
       (select nb_lignes from archive_2025.archive_info
         where nom_table = 'invite')                                as invites_archives;

rollback;  -- remplacer par "commit;" pour appliquer réellement
