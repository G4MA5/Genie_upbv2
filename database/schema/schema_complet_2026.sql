-- =====================================================================
-- GENIE UPB 2026 : SCHÉMA COMPLET DE LA BASE (PROPOSITION À VALIDER)
-- =====================================================================

begin ;
do $$
declare t text;
begin
  foreach t in array array['user', 'categorie', 'concours', 'equipe', 'super_user']
  loop
    if not exists (
      select 1 from pg_constraint
      where conrelid = format('public.%I', t)::regclass and contype = 'p'
    ) then
      execute format('alter table public.%I add primary key (id)', t);
    end if;
  end loop;
end $$;


-- PostgreSQL refuse de changer le type d'une colonne utilisée par une vue
-- ou par un déclencheur : on les retire ici, ils sont recréés plus bas.
-- (utile quand le script est relancé)
drop view if exists public.equipe_effectif;
drop trigger if exists membre_verifier_double_equipe on public.membre;

alter table public."user"      alter column id           type int;
alter table public.categorie   alter column id           type int;
alter table public.equipe      alter column id           type int;
alter table public.membre      alter column id           type int;
alter table public.membre      alter column id_equipe    type int;
alter table public.super_user  alter column id           type int;
alter table public.super_user  alter column id_categorie type int;
alter table public.concours    alter column id_categorie type int;
alter table public.concours    alter column id_createur  type int;
alter table public.presence    alter column id_membre    type int;

-- 0c) Restes de l'ancienne proposition invités --------------------------
-- Si l'ancien script des invités a déjà été lancé, il a créé des versions
-- plus anciennes de qrcode et activite, et un contrôle type_invite avec la
-- valeur 'etudiant'. On les remplace, mais seulement s'ils sont vides
-- (sinon le script s'arrête sans rien supprimer).
do $$
declare n bigint;
begin
  -- Ancien qrcode : pas encore de colonne id_materiel.
  if to_regclass('public.qrcode') is not null
     and not exists (
       select 1 from information_schema.columns
       where table_schema = 'public' and table_name = 'qrcode'
         and column_name = 'id_materiel'
     ) then
    execute 'select count(*) from public.qrcode' into n;
    if n > 0 then
      raise exception 'L''ancien qrcode contient % ligne(s) : à traiter à la main avant de relancer.', n;
    end if;
    if to_regclass('public.activite') is not null then
      execute 'select count(*) from public.activite' into n;
      if n > 0 then
        raise exception 'L''ancienne activite contient % ligne(s) : à traiter à la main avant de relancer.', n;
      end if;
      drop table public.activite;
    end if;
    drop table public.qrcode;
  end if;

  -- Ancien contrôle de type_invite (valeur 'etudiant' au lieu de 'etudiant_upb').
  if exists (
    select 1 from pg_constraint
    where conrelid = 'public.invite'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%type_invite%'
      and pg_get_constraintdef(oid) not like '%etudiant_upb%'
  ) then
    execute 'select count(*) from public.invite where type_invite is not null' into n;
    if n > 0 then
      raise exception '% invité(s) ont déjà un type_invite : à traiter à la main avant de relancer.', n;
    end if;
    alter table public.invite drop column type_invite;
  end if;
end $$;

-- =====================================================================
-- 1) RÉFÉRENTIELS : catégories, concours, calendrier, récompenses
-- =====================================================================

-- categorie : on ajoute les règles du cahier (taille d'équipe, quota).
alter table public.categorie
  add column if not exists description    text,
  add column if not exists taille_min     int,   -- Informatique 5, Économie 4
  add column if not exists taille_max     int,   
  add column if not exists quota_equipes  int;   -- nb max d'équipes (liste d'attente au-delà)

-- concours : champs du diagramme (horaire, salle, thème).
alter table public.concours
  add column if not exists horaire text,
  add column if not exists salle   text,
  add column if not exists theme   text;


-- =====================================================================
-- TODO: CA C'EST VRAIMENT A VALIDE HEIN
-- =====================================================================
-- create table public.calendrier (
--   id              int generated always as identity primary key,
--   id_concours     int references public.concours(id) on delete cascade,
--   titre           text not null,
--   description     text,
--   date_evenement  date not null,
--   type_evenement  text,            -- "evenement" du diagramme
--   sequence        int              -- ordre dans la journée
-- );

create table if not exists public.recompense (
  id           int generated always as identity primary key,
  id_concours  int not null references public.concours(id) on delete cascade,
  nom          text not null, -- pourquoi ? 
  rang         int,                -- 1 = premier prix
  prix         numeric(12,2),
  lot          text
);

-- =====================================================================
-- 2) PERSONNES : "user" (identité commune) + une table par type
-- =====================================================================

-- user = Utilisateur du diagramme. Identité de base de TOUT le monde
-- (nom, prenom, email, numero, filiere, niveau existent déjà).
alter table public."user"
  add column if not exists matricule text,      -- vide pour les externes
  add column if not exists genre     text,
  add column if not exists photo_url text,      -- photo du badge
  add column if not exists invite    boolean default false;  -- "marque invité"

-- Un matricule = une personne ; un e-mail = une personne.
-- (l'e-mail échoue s'il reste des doublons dans "user" : les nettoyer)
create unique index if not exists user_matricule_unique
  on public."user" (matricule) where matricule is not null;
create unique index if not exists user_email_unique
  on public."user" (lower(email)) where email is not null;

-- candidat = participant à une équipe. niveau/filiere restent dans "user"
-- (une seule source) ; ici ce qui est propre au candidat.
create table if not exists public.candidat (
  id_user                  int primary key references public."user"(id) on delete cascade,
  reglement_accepte_le     timestamptz,
  charte_ethique_acceptee_le timestamptz  -- charte de l'Informatique
);

-- super_user = Admin + ResponsableCatégorie du diagramme.
-- role : 'admin' ou 'chef_categorie' (valeurs existantes à confirmer).
alter table public.super_user
  add column if not exists id_user int references public."user"(id);

create table if not exists public.formateur (
  id_user       int primary key references public."user"(id) on delete cascade,
  specialite    text,
  id_categorie  int references public.categorie(id)
);

create table if not exists public.benevole (
  id_user     int primary key references public."user"(id) on delete cascade,
  commission  text      -- logistique, securite, technique, communication...
);

create table if not exists public.jury (
  id_user       int primary key references public."user"(id) on delete cascade,
  id_categorie  int not null references public.categorie(id),
  role          text not null default 'jury'
      check (role in ('jury', 'president_jury'))
);

-- invite : fiche propre aux invités.
-- Colonnes déjà là : nom, prenom, statut (= origine), email, numero, valide.
-- (presence, last_scan_date, ticket_envoyer : voir [CASSANT] section 11.)
alter table public.invite
  add column if not exists id_user          int references public."user"(id),
  add column if not exists type_invite      text
      -- etudiant_upb = étudiant de l'UPB (matricule vérifié, compte créé).
      -- particulier  = tout autre individu, y compris un étudiant d'une
      --                autre école (pas de matricule, pas de compte).
      check (type_invite in ('etudiant_upb', 'particulier', 'entreprise')),
  add column if not exists nom_entreprise   text,
  add column if not exists nom_representant text,
  add column if not exists jours_prevus     date[] default '{}',  -- indicatif
  add column if not exists consentement_le  timestamptz,
  add column if not exists cree_le          timestamptz default now();

create unique index if not exists invite_id_user_unique on public.invite (id_user);

-- =====================================================================
-- 3) ÉQUIPES : equipe + membre (lien utilisateur <-> équipe)
-- =====================================================================

-- equipe : chef = un compte ; un utilisateur ne crée qu'une équipe.
-- et un utilisateur ne fais partie que d'une equipe sauf les equipe participent a la categorie innovation 
alter table public.equipe
  add column if not exists id_chef          int references public."user"(id),
  add column if not exists id_encadreur     int references public.formateur(id_user),
  add column if not exists statut_inscription text not null default 'brouillon'
      check (statut_inscription in ('brouillon', 'soumise', 'validee',
                                    'refusee', 'liste_attente')),
  add column if not exists soumise_le       timestamptz,
  add column if not exists validee_par      int references public.super_user(id),
  add column if not exists validee_le       timestamptz,
  add column if not exists reglement_accepte_le timestamptz;

create unique index if not exists equipe_un_chef_une_equipe
  on public.equipe (id_chef) where id_chef is not null;

-- membre : relation many-to-many "utilisateur <-> équipe" cassée en table.
-- Un membre peut ne pas avoir de compte : l'invitation « dort » avec son
-- matricule et part à la création du compte (cas Fatou du récit d'Awa).
alter table public.membre
  add column if not exists id_user            int references public."user"(id),
  add column if not exists matricule_invite   text,
  add column if not exists role_equipe        text not null default 'membre'
      check (role_equipe in ('chef', 'membre')),
  add column if not exists statut_invitation  text not null default 'en_attente'
      check (statut_invitation in ('en_attente', 'acceptee', 'refusee')),
  add column if not exists invite_le          timestamptz default now(),
  add column if not exists accepte_le         timestamptz;

-- Les anciennes colonnes de membre restent en place (section 10 désactivée),
-- mais nom_prenom et nom_equipe étaient OBLIGATOIRES : un membre créé par la
-- nouvelle conception (identité dans "user", équipe par id_equipe) n'a pas
-- besoin de les remplir. On lève l'obligation, sans supprimer les colonnes.
do $$
declare c text;
begin
  foreach c in array array['nom_prenom', 'nom_equipe']
  loop
    if exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'membre' and column_name = c
    ) then
      execute format('alter table public.membre alter column %I drop not null', c);
    end if;
  end loop;
end $$;

alter table public.membre
  drop constraint if exists membre_a_un_compte_ou_un_matricule;
alter table public.membre
  add constraint membre_a_un_compte_ou_un_matricule
  check (id_user is not null or matricule_invite is not null);

-- REGLE : un compte est dans UNE équipe, ou dans DEUX au maximum à condition
-- que l'une des deux au moins soit dans la catégorie Innovation.
-- (La catégorie d'une équipe : equipe -> concours -> categorie.)
-- On repère Innovation par un drapeau sur la catégorie, pas par son nom.
alter table public.categorie
  add column if not exists permet_double_equipe boolean not null default false;

-- A VERIFIER : marque la catégorie dont le titre contient "innovation".
update public.categorie
   set permet_double_equipe = true
 where lower(titre) like '%innovation%';

-- L'ancienne règle "une seule équipe par compte" est remplacée.
drop index if exists public.membre_un_compte_une_equipe;

-- Un compte ne peut pas être deux fois dans la MÊME équipe.
create unique index if not exists membre_unique_par_equipe
  on public.membre (id_equipe, id_user) where id_user is not null;

create or replace function public.verifier_double_equipe()
returns trigger language plpgsql as $$
declare
  nb       int;
  nb_innov int;
begin
  -- Un membre sans compte (invitation en sommeil) ou un refus : pas de contrôle.
  if new.id_user is null or new.statut_invitation = 'refusee' then
    return new;
  end if;

  -- Évite deux inscriptions simultanées du même compte.
  perform pg_advisory_xact_lock(new.id_user);

  -- Toutes les équipes du compte (hors refus), y compris celle qu'on ajoute.
  select count(*), count(*) filter (where c.permet_double_equipe)
    into nb, nb_innov
  from (
    select m.id_equipe
      from public.membre m
     where m.id_user = new.id_user
       and m.statut_invitation <> 'refusee'
       and m.id is distinct from new.id
    union all
    select new.id_equipe
  ) x
  join public.equipe e         on e.id = x.id_equipe
  left join public.concours co on co.id = e.id_concours
  left join public.categorie c on c.id = co.id_categorie;

  if nb > 2 then
    raise exception 'Un compte ne peut pas être dans plus de 2 équipes.';
  end if;
  if nb = 2 and nb_innov = 0 then
    raise exception 'Un compte ne peut être dans 2 équipes que si l''une est dans la catégorie Innovation.';
  end if;
  return new;
end $$;

drop trigger if exists membre_verifier_double_equipe on public.membre;
create trigger membre_verifier_double_equipe
  before insert or update of id_user, id_equipe, statut_invitation
  on public.membre
  for each row execute function public.verifier_double_equipe();

-- Effectif réel d'une équipe (nombreMembre du diagramme, calculé).
create or replace view public.equipe_effectif as
  select id_equipe,
         count(*) filter (where statut_invitation = 'acceptee') as nb_membres,
         count(*)                                              as nb_invites
  from public.membre
  group by id_equipe;

-- =====================================================================
-- 4) FORMATIONS : séances et ressources
-- =====================================================================

create table if not exists public.seance (
  id            int generated always as identity primary key,
  id_categorie  int references public.categorie(id),
  id_formateur  int references public.formateur(id_user),
  titre         text,
  date_seance   date not null,
  heure_debut   time,
  heure_fin     time,
  lieu          text,
  lien_visio    text            -- séance à distance
);

-- ressource : fichiers échangés. Un formateur envoie des supports
-- ('support') ; une équipe dépose ses livrables ('livrable').
create table if not exists public.ressource (
  id            int generated always as identity primary key,
  type          text not null check (type in ('support', 'livrable')),
  nom_fichier   text not null,
  chemin        text,           -- chemin dans Supabase Storage
  id_formateur  int references public.formateur(id_user),
  id_equipe     int references public.equipe(id),
  date_depot    timestamptz not null default now(),
  date_limite   timestamptz,
  version       int not null default 1,
  check (num_nonnulls(id_formateur, id_equipe) = 1)
);

-- =====================================================================
-- 5) ÉVALUATION : critères, affectations, notes, résultats
-- =====================================================================

create table if not exists public.critere (
  id           int generated always as identity primary key,
  id_concours  int not null references public.concours(id) on delete cascade,
  libelle      text not null,
  ponderation  numeric(5,2) not null check (ponderation > 0)
);

-- many-to-many jury <-> équipe cassée en table.
create table if not exists public.affectation_jury (
  id_jury    int not null references public.jury(id_user) on delete cascade,
  id_equipe  int not null references public.equipe(id)    on delete cascade,
  primary key (id_jury, id_equipe)
);
-- Règle métier (dans l'API) : un juré ne note pas une équipe qu'il a encadrée.

create table if not exists public.note (
  id               int generated always as identity primary key,
  id_jury          int not null references public.jury(id_user),
  id_equipe        int not null references public.equipe(id),
  id_critere       int not null references public.critere(id),
  valeur           numeric(5,2) not null check (valeur >= 0),
  date_note        timestamptz not null default now(),
  derniere_modif   timestamptz not null default now(),
  verrouillee      boolean not null default false,
  unique (id_jury, id_equipe, id_critere)
);

create table if not exists public.resultat (
  id             int generated always as identity primary key,
  id_equipe      int not null unique references public.equipe(id),
  id_concours    int references public.concours(id),
  total          numeric(7,2),
  rang           int,
  id_recompense  int references public.recompense(id),
  publie_le      timestamptz     -- invisible hors jury tant que vide
);

-- =====================================================================
-- 6) TERRAIN : bénévoles, incidents, matériel
-- =====================================================================

create table if not exists public.benevole_affectation (
  id              int generated always as identity primary key,
  id_benevole     int not null references public.benevole(id_user) on delete cascade,
  id_responsable  int references public.super_user(id),
  role            text,
  permanence      text,
  date_affectation date,
  periode         text            -- matin, midi, soir, nuit
);

create table if not exists public.incident (
  id             int generated always as identity primary key,
  id_signaleur   int not null references public.benevole(id_user),
  id_concerne    int references public."user"(id),
  type           text not null
      check (type in ('infirmerie', 'securite', 'logistique', 'organisation')),
  statut         text not null default 'ouvert'
      check (statut in ('ouvert', 'en_cours', 'clos')),
  description    text,           -- jamais de détail médical
  date_incident  timestamptz not null default now()
);

create table if not exists public.materiel (
  id          int generated always as identity primary key,
  nom         text not null,
  type        text,
  nombre      int not null default 1,
  disponible  boolean not null default true,
  etat        text not null default 'bon' check (etat in ('bon', 'defectueux'))
);

-- =====================================================================
-- 7) BADGES ET SCANS : qrcode + activite
-- =====================================================================

-- qrcode : badge d'une personne OU étiquette d'un matériel.
create table if not exists public.qrcode (
  id            int generated always as identity primary key,
  id_user       int references public."user"(id),
  id_materiel   int references public.materiel(id),
  type          text not null
      check (type in ('participant', 'invite', 'jure', 'encadreur', 'formateur',
                      'organisateur', 'partenaire', 'materiel')),
  jeton         uuid not null default gen_random_uuid() unique,  -- seul contenu du QR
  actif         boolean not null default true,
  cree_le       timestamptz not null default now(),
  desactive_le  timestamptz,
  check (num_nonnulls(id_user, id_materiel) = 1)
);
-- Un seul badge ACTIF par personne / par matériel (réédition = ancien désactivé).
create unique index if not exists qrcode_un_actif_par_user
  on public.qrcode (id_user) where actif and id_user is not null;
create unique index if not exists qrcode_un_actif_par_materiel
  on public.qrcode (id_materiel) where actif and id_materiel is not null;

-- activite : chaque scan. Le poste du bénévole porte le contexte.
create table if not exists public.activite (
  id            int generated always as identity primary key,
  id_qrcode     int not null references public.qrcode(id),
  type_event    text not null
      check (type_event in ('entree', 'sortie', 'repas_matin', 'repas_midi',
                            'repas_soir', 'materiel_demande', 'materiel_retour',
                            'presence_formation')),
  date_heure    timestamptz not null default now(),
  poste         text,
  id_scanneur   int references public.benevole(id_user),
  id_seance     int references public.seance(id),     -- si presence_formation
  id_materiel   int references public.materiel(id)    -- si remise / retour
);
create index if not exists activite_qrcode_date on public.activite (id_qrcode, date_heure desc);

-- Journée de concours : remise à zéro à 5 h (heure d'Abidjan).
create or replace function public.jour_concours(ts timestamptz)
returns date language sql immutable as $$
  select ((ts at time zone 'Africa/Abidjan') - interval '5 hours')::date
$$;

-- =====================================================================
-- 8) VÉRIFICATION DE L'E-MAIL PAR CODE
-- =====================================================================

create table if not exists public.verification_code (
  id         int generated always as identity primary key,
  email      text not null,
  code_hash  text not null,                -- jamais le code en clair
  expire_le  timestamptz not null,         -- ex. 10 minutes
  essais     int not null default 0,       -- bloqué à 5
  utilise    boolean not null default false,
  cree_le    timestamptz not null default now()
);
create index if not exists verification_code_email
  on public.verification_code (lower(email), cree_le desc);

-- =====================================================================
-- 9) SÉCURITÉ : RLS activé, aucune règle publique
-- Les nouvelles tables ne sont lues et écrites que par l'API (clé
-- service role). Les tables existantes ne sont pas modifiées ici.
-- =====================================================================

-- (les tables absentes, comme calendrier tant qu'il est en commentaire,
-- sont simplement ignorées)
do $$
declare t text;
begin
  foreach t in array array[
    'calendrier', 'recompense', 'candidat', 'formateur', 'benevole', 'jury',
    'seance', 'ressource', 'critere', 'affectation_jury', 'note', 'resultat',
    'benevole_affectation', 'incident', 'materiel', 'qrcode', 'activite',
    'verification_code'
  ]
  loop
    if to_regclass(format('public.%I', t)) is not null then
      execute format('alter table public.%I enable row level security', t);
    end if;
  end loop;
end $$;

-- =====================================================================
-- 10) [DESACTIVE] Suppression des colonnes héritées de 2025
-- =====================================================================
-- Cette section est EN COMMENTAIRE volontairement. La base contient des
-- déclencheurs et des fonctions écrits à la main que ce fichier ne connaît
-- pas. Exemple trouvé : le déclencheur trg_accept_members sur equipe dépend
-- de la colonne equipe.statut, ce qui bloquait la suppression.
--
-- Avant de réactiver, l'équipe doit :
--   1. lister les déclencheurs et fonctions existants (requêtes ci-dessous) ;
--   2. décider quoi garder, remplacer ou supprimer (trg_accept_members
--      compris) ;
--   3. seulement ensuite décommenter les lignes voulues.
--
-- Requête 1 : les déclencheurs des tables du projet.
--   select event_object_table as table_cible, trigger_name,
--          action_timing, event_manipulation, action_statement
--   from information_schema.triggers
--   where trigger_schema = 'public'
--   order by event_object_table, trigger_name;
--
-- Requête 2 : le code des fonctions du schéma public.
--   select p.proname as fonction, pg_get_functiondef(p.oid) as code
--   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--   where n.nspname = 'public'
--   order by p.proname;
--
-- Les colonnes héritées qui resteraient en place sont simplement inutilisées
-- par la nouvelle conception. Les données de 2025 existent dans archive_2025.
--
-- -- membre : ces infos vivent maintenant dans "user" (identité) et "activite".
-- -- "email" est CONSERVÉ : il sert à inviter un membre sans compte.
-- alter table public.membre
--   drop column if exists nom_prenom,
--   drop column if exists nom_equipe,
--   drop column if exists genre,
--   drop column if exists niveau,
--   drop column if exists filiere,
--   drop column if exists statut,
--   drop column if exists presence,
--   drop column if exists last_scan_date,
--   drop column if exists ticket_envoyer;
--
-- -- equipe : membres (jsonb) -> table membre ; nom_capitaine -> id_chef ;
-- -- statut (boolean) -> statut_inscription.
-- alter table public.equipe
--   drop column if exists membres,
--   drop column if exists nom_capitaine,
--   drop column if exists statut;
--
-- -- invite : le suivi des scans passe par "activite".
-- alter table public.invite
--   drop column if exists presence,
--   drop column if exists last_scan_date,
--   drop column if exists ticket_envoyer;

commit;
