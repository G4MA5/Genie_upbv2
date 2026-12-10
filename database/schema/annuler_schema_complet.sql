-- =====================================================================
-- GENIE UPB : ANNULER LE SCHÉMA COMPLET 2026
-- Revenir au schéma « invités seulement » (invites/schema_invites.sql).
--
-- Ce script défait ce qu'a fait schema/schema_complet_2026.sql :
--   * supprime les tables ajoutées : calendrier, recompense, candidat,
--     formateur, benevole, jury, seance, ressource, critere,
--     affectation_jury, note, resultat, benevole_affectation, incident,
--     materiel, qrcode, activite (et la vue equipe_effectif) ;
--   * retire la règle « 2 équipes max, dont Innovation » (trigger) ;
--   * retire les colonnes ajoutées à equipe, membre, super_user, categorie,
--     concours et user.photo_url ;
--   * remet l'obligation (NOT NULL) sur membre.nom_prenom et
--     membre.nom_equipe, que le schéma complet avait levée ;
--   * remet les colonnes héritées de 2025 seulement si elles manquent
--     (equipe : membres, nom_capitaine, statut ; membre : nom_prenom,
--     nom_equipe, presence, genre, niveau, filiere, statut,
--     last_scan_date, ticket_envoyer ; invite : presence, last_scan_date,
--     ticket_envoyer). Comme le schéma complet ne les supprime plus
--     (section 10 désactivée), elles sont normalement déjà là : rien n'est
--     modifié à ce niveau, et le déclencheur trg_accept_members n'est pas
--     touché.
--
-- Ce qui reste (partie invités) : user.matricule / genre / invite,
-- les colonnes de invite, verification_code et jour_concours.
-- Le type des identifiants (int) n'est pas modifié.
--
-- APRÈS ce script, lancer invites/schema_invites.sql : il recrée qrcode et
-- activite dans leur version « invités seulement ».
--
-- SÉCURITÉ : le script s'arrête sans rien supprimer si une des tables qui
-- vont disparaître (ou equipe / membre) contient des données.
-- Il se termine par ROLLBACK : tel quel, il ne change rien. Pour appliquer,
-- remplacer la dernière ligne par "commit;".
-- =====================================================================

begin;

-- 0) Garde-fou : aucune donnée à perdre --------------------------------
do $$
declare
  t text;
  n bigint;
begin
  foreach t in array array[
    'calendrier', 'recompense', 'candidat', 'formateur', 'benevole', 'jury',
    'seance', 'ressource', 'critere', 'affectation_jury', 'note', 'resultat',
    'benevole_affectation', 'incident', 'materiel', 'qrcode', 'activite',
    'equipe', 'membre'
  ]
  loop
    if to_regclass(format('public.%I', t)) is not null then
      execute format('select count(*) from public.%I', t) into n;
      if n > 0 then
        raise exception
          'La table % contient % ligne(s) : les exporter (CSV) puis les vider avant d''annuler.',
          t, n;
      end if;
    end if;
  end loop;
end $$;

-- 1) Vue, règle des équipes, déclencheurs adaptés -----------------------
drop view if exists public.equipe_effectif;

-- Déclencheur ajouté par adapter_triggers_existants.sql.
drop trigger if exists membre_remplir_compat on public.membre;
drop function if exists public.remplir_membre_compat();

-- Version d'ORIGINE de accept_all_members() (celle de la base avant
-- adapter_triggers_existants.sql). Le déclencheur trg_accept_members reste
-- attaché à equipe, seul le code de la fonction est remis.
create or replace function public.accept_all_members()
returns trigger language plpgsql as $$
begin
  update membre
     set statut = true
   where nom_equipe = new.nom_equipe
     and statut is distinct from true;
  return new;
end $$;

drop trigger if exists membre_verifier_double_equipe on public.membre;
drop function if exists public.verifier_double_equipe();
drop index if exists public.membre_unique_par_equipe;
drop index if exists public.membre_un_compte_une_equipe;

-- 2) equipe : retirer les ajouts, remettre les colonnes d'origine -------
-- (à faire AVANT de supprimer "formateur" et "super_user" liés)
drop index if exists public.equipe_un_chef_une_equipe;
alter table public.equipe
  drop column if exists id_chef,
  drop column if exists id_encadreur,
  drop column if exists statut_inscription,
  drop column if exists soumise_le,
  drop column if exists validee_par,
  drop column if exists validee_le,
  drop column if exists reglement_accepte_le,
  add column if not exists membres       jsonb,
  add column if not exists nom_capitaine text,
  add column if not exists statut        boolean;

-- 3) membre : retirer les ajouts, remettre les colonnes d'origine -------
alter table public.membre
  drop constraint if exists membre_a_un_compte_ou_un_matricule;
alter table public.membre
  drop column if exists id_user,
  drop column if exists matricule_invite,
  drop column if exists role_equipe,
  drop column if exists statut_invitation,
  drop column if exists invite_le,
  drop column if exists accepte_le,
  add column if not exists nom_prenom      text,
  add column if not exists nom_equipe      text,
  add column if not exists presence        int default 0,
  add column if not exists genre           text,
  add column if not exists niveau          text,
  add column if not exists filiere         text,
  add column if not exists statut          boolean,
  add column if not exists last_scan_date  text,
  add column if not exists ticket_envoyer  boolean default false;

-- nom_prenom et nom_equipe étaient obligatoires : on remet l'obligation
-- (la table est vide, vérifié par le garde-fou du début).
alter table public.membre
  alter column nom_prenom set not null,
  alter column nom_equipe set not null;

-- 4) Les autres tables existantes : retirer les ajouts ------------------
alter table public.super_user drop column if exists id_user;

alter table public.categorie
  drop column if exists description,
  drop column if exists taille_min,
  drop column if exists taille_max,
  drop column if exists quota_equipes,
  drop column if exists permet_double_equipe;

alter table public.concours
  drop column if exists horaire,
  drop column if exists salle,
  drop column if exists theme;

alter table public."user" drop column if exists photo_url;

-- 5) invite : remettre les colonnes de suivi d'origine ------------------
alter table public.invite
  add column if not exists presence       int default 0,
  add column if not exists last_scan_date text,
  add column if not exists ticket_envoyer boolean default false;

-- 6) Supprimer les tables du schéma complet -----------------------------
-- (une seule commande : l'ordre entre elles n'a pas d'importance)
drop table if exists
  public.activite, public.qrcode, public.note, public.resultat,
  public.affectation_jury, public.critere, public.ressource, public.seance,
  public.incident, public.benevole_affectation, public.materiel,
  public.recompense, public.jury, public.benevole, public.formateur,
  public.candidat, public.calendrier;

-- Contrôle : ces tables ne doivent plus exister.
select t as table_encore_presente
from unnest(array[
  'calendrier', 'recompense', 'candidat', 'formateur', 'benevole', 'jury',
  'seance', 'ressource', 'critere', 'affectation_jury', 'note', 'resultat',
  'benevole_affectation', 'incident', 'materiel', 'qrcode', 'activite'
]) as t
where to_regclass('public.' || t) is not null;

rollback;  -- remplacer par "commit;" pour appliquer réellement
