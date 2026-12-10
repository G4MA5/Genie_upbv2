-- =====================================================================
-- GENIE UPB 2026 : adapter les déclencheurs EXISTANTS au schéma complet
--
-- A lancer APRES schema_complet_2026.sql. Peut être relancé sans danger.
--
-- Déclencheurs déjà présents dans la base (relevés par requête) :
--   equipe : envoi_mail           -> notify_member_review()  (e-mail)
--   equipe : trg_accept_members   -> accept_all_members()
--   membre : envoi_mail1          -> notify_member_review()  (e-mail)
--
-- Deux points ne marchent plus tels quels avec le schéma complet :
--
-- 1) accept_all_members() cherche les membres par membre.nom_equipe.
--    Un membre créé par la nouvelle conception est lié par id_equipe, donc
--    nom_equipe reste vide et plus aucun membre n'est validé. De plus la
--    fonction se déclenche à CHAQUE modification d'une équipe, ce qui
--    validerait les membres dès le statut "soumise". Elle est réécrite :
--    elle ne valide les membres que lorsque l'équipe est validée.
--
-- 2) notify_member_review() envoie la ligne modifiée (equipe ou membre) au
--    service d'e-mails (service Python). On ne sait PAS quels champs ce
--    service lit : le code du service n'a pas été vu. Un déclencheur
--    optionnel (remplir_membre_compat) est préparé en commentaire dans ce
--    fichier ; il n'est pas actif. A trancher après lecture du service.
--
-- Le script annuler_schema_complet.sql remet la version d'origine de
-- accept_all_members() et retire le nouveau déclencheur.
-- =====================================================================

begin;

-- 1) DESACTIVE : recopie des champs pour le service d'e-mails ------------
-- Cette partie repose sur une SUPPOSITION : je n'ai pas vu le code du
-- service Python et je ne sais pas quels champs il lit. Elle reste en
-- commentaire tant qu'on n'a pas vérifié ce service.
/*
create or replace function public.remplir_membre_compat()
returns trigger language plpgsql as $$
declare
  v_user public."user"%rowtype;
  v_nom  text;
begin
  if new.id_user is not null then
    select * into v_user from public."user" where id = new.id_user;
    if found then
      new.nom_prenom := coalesce(new.nom_prenom,
                                 trim(v_user.nom || ' ' || coalesce(v_user.prenom, '')));
      new.email      := coalesce(new.email, v_user.email);
    end if;
  end if;

  if new.id_equipe is not null then
    select nom_equipe into v_nom from public.equipe where id = new.id_equipe;
    if found then
      new.nom_equipe := coalesce(new.nom_equipe, v_nom);
    end if;
  end if;

  return new;
end $$;

drop trigger if exists membre_remplir_compat on public.membre;
create trigger membre_remplir_compat
  before insert or update of id_user, id_equipe
  on public.membre
  for each row execute function public.remplir_membre_compat();
*/

-- 2) Validation des membres quand l'équipe est validée ------------------
-- Le déclencheur trg_accept_members existe déjà et reste attaché à equipe :
-- on remplace seulement le code de la fonction.
-- Déclenchement :
--   - ancienne méthode : equipe.statut passe à true ;
--   - nouvelle méthode : equipe.statut_inscription passe à 'validee'.
-- Effet : membre.statut passe à true pour les membres de l'équipe qui n'ont
-- pas refusé l'invitation. Recherche par id_equipe, et aussi par nom_equipe
-- pour les anciennes lignes.
create or replace function public.accept_all_members()
returns trigger language plpgsql as $$
begin
  if (new.statut is true and old.statut is distinct from true)
     or (new.statut_inscription = 'validee'
         and old.statut_inscription is distinct from 'validee') then
    update public.membre
       set statut = true
     where (id_equipe = new.id or nom_equipe = new.nom_equipe)
       and statut_invitation <> 'refusee'
       and statut is distinct from true;
  end if;
  return new;
end $$;

commit;
