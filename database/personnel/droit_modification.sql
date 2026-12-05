-- =====================================================================
-- GENIE UPB 2026 : droit de modification par comite
--
-- A lancer une fois dans Supabase (SQL Editor), AVANT de deployer le code.
-- Le fichier ne supprime rien et peut etre relance sans risque.
--
-- Regle : dans chaque comite, deux personnes au maximum peuvent modifier.
--   - PCO : 2 au total
--   - responsables de categorie : 2 par categorie
--   - responsables de commission : 2 par commission
--   - comite technique (super_user et commission technique) : sans limite
--     (le role super_user a toujours le droit, la colonne ne le concerne pas)
-- Les autres membres gardent la consultation.
-- =====================================================================

begin;

alter table public.role_utilisateur
  add column if not exists peut_modifier boolean not null default false;

alter table public.role_utilisateur
  drop constraint if exists role_utilisateur_modification_check;

alter table public.role_utilisateur
  add constraint role_utilisateur_modification_check
  check (not peut_modifier or role in ('super_user', 'pco', 'resp_categorie', 'resp_commission'));

create or replace function public.role_limite_modification()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  groupe text;
  deja   int;
begin
  -- Un role desactive perd le droit : il faudra le redonner apres reactivation.
  if not new.actif then
    new.peut_modifier := false;
  end if;

  if not new.peut_modifier
     or new.role = 'super_user'
     or (new.role = 'resp_commission' and new.commission = 'technique') then
    return new;
  end if;

  groupe := new.role
    || ':' || case when new.role = 'resp_categorie'  then new.id_categorie::text else '' end
    || ':' || case when new.role = 'resp_commission' then new.commission         else '' end;

  -- Empeche deux demandes simultanees de depasser la limite.
  perform pg_advisory_xact_lock(hashtext('role_modification:' || groupe));

  select count(*) into deja
  from public.role_utilisateur r
  where r.actif
    and r.peut_modifier
    and r.role = new.role
    and (new.role <> 'resp_categorie'  or r.id_categorie = new.id_categorie)
    and (new.role <> 'resp_commission' or r.commission   = new.commission)
    and r.id is distinct from new.id;

  if deja >= 2 then
    raise exception 'Deux personnes au maximum peuvent modifier dans ce comite.'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

drop trigger if exists role_limite_modification on public.role_utilisateur;

create trigger role_limite_modification
  before insert or update on public.role_utilisateur
  for each row execute function public.role_limite_modification();

commit;

-- ---------------------------------------------------------------------
-- Controle (facultatif) : qui a le droit de modifier, par comite.
--
--   select r.role, r.id_categorie, r.commission, u.nom, u.prenom
--   from public.role_utilisateur r
--   join public."user" u on u.id = r.id_user
--   where r.actif and r.peut_modifier
--   order by r.role, r.id_categorie, r.commission, u.nom;
--
-- Ensuite, le comite technique designe les personnes depuis la page
-- Personnel de l'administration.
-- ---------------------------------------------------------------------
