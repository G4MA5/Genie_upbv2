-- =====================================================================
-- GENIE UPB : désactiver l'envoi d'e-mails par le service Python
--
-- A lancer par toi dans Supabase > SQL Editor, après relecture. Relançable.
--
-- MISE A JOUR : ce script N'EST PLUS NECESSAIRE. L'envoi des QR codes et des
-- e-mails d'acceptation des participants n'est plus géré par ce projet (confié
-- à quelqu'un d'autre). Ne le lancer que si cette personne remplace l'ancien
-- service Python. Si le script a DÉJÀ été lancé et que les e-mails
-- d'acceptation des équipes doivent repartir, utiliser les commandes de
-- réactivation en bas du fichier.
--
-- Contexte : deux déclencheurs appellent la fonction notify_member_review(),
-- qui envoie la ligne modifiée au service Python (adresse ngrok) :
--   - envoi_mail  sur la table equipe  (après chaque modification d'une équipe)
--   - envoi_mail1 sur la table membre  (après chaque modification d'un membre)
--
-- Le script DÉSACTIVE les deux déclencheurs, il ne les supprime pas : on peut
-- les réactiver (voir en bas). La fonction notify_member_review() n'est pas
-- touchée. Le déclencheur trg_accept_members (qui passe les membres en
-- "validés" quand une équipe est modifiée) reste ACTIF : il ne fait pas partie
-- du service Python.
--
-- ATTENTION : une fois les déclencheurs désactivés, valider une équipe
-- n'envoie plus aucun e-mail d'acceptation : les membres ne sont pas prévenus
-- tant que quelqu'un d'autre ne s'en charge pas.
-- =====================================================================

begin;

do $$
begin
  if exists (
    select 1 from pg_trigger
    where tgname = 'envoi_mail' and tgrelid = 'public.equipe'::regclass and not tgisinternal
  ) then
    execute 'alter table public.equipe disable trigger envoi_mail';
  end if;

  if exists (
    select 1 from pg_trigger
    where tgname = 'envoi_mail1' and tgrelid = 'public.membre'::regclass and not tgisinternal
  ) then
    execute 'alter table public.membre disable trigger envoi_mail1';
  end if;
end $$;

commit;

-- Vérification : envoi_mail et envoi_mail1 doivent être DESACTIVE,
-- trg_accept_members doit rester actif.
select c.relname as table_cible,
       t.tgname  as declencheur,
       case when t.tgenabled = 'D' then 'DESACTIVE' else 'actif' end as etat
from pg_trigger t
join pg_class c on c.oid = t.tgrelid
where not t.tgisinternal
  and c.relnamespace = 'public'::regnamespace
  and t.tgname in ('envoi_mail', 'envoi_mail1', 'trg_accept_members')
order by c.relname, t.tgname;

-- ---------------------------------------------------------------------
-- Pour tout remettre comme avant (à lancer seulement si besoin) :
--
--   alter table public.equipe enable trigger envoi_mail;
--   alter table public.membre enable trigger envoi_mail1;
-- ---------------------------------------------------------------------
