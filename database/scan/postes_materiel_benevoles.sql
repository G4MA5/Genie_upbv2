-- =====================================================================
-- GENIE UPB 2026 : bénévoles, postes de scan, plannings et matériel
--
-- A lancer une fois dans Supabase (SQL Editor), AVANT de déployer le code
-- correspondant. Le fichier ne supprime aucune donnée, n'efface rien et
-- peut être relancé sans risque. Voir docs/parcours-benevole-scan.md.
--
-- Ce que le fichier ajoute :
--   1. rencontre_benevole : convocations groupées des candidats ;
--   2. benevole_disposition : rôles d'un bénévole accepté (sécurité, repas,
--      catégorie, scanner) et son rattachement ;
--   3. horaire_repas : horaires des repas, les mêmes pour tous ;
--   4. seance : formations créées par les responsables de catégorie (la base
--      n'en contient pas encore) ;
--   5. planning_scan : poste de scan d'un bénévole sur une plage horaire ;
--   6. materiel_type et materiel_mouvement : types de matériel à QR,
--      remises et retours, et deux vues de suivi ;
--   7. alerte_scan : trace des notifications envoyées (e-mail, puis SMS ou
--      WhatsApp plus tard) ;
--   8. activite : colonnes pour la séance, la plage de planning et
--      l'annulation motivée d'un scan.
-- =====================================================================

begin;

-- Nécessaire pour interdire deux postes en même temps pour un bénévole.
create extension if not exists btree_gist;

-- 1) Rencontres groupées -------------------------------------------------
-- Un PCO ou le comité technique convoque plusieurs candidats à la même
-- rencontre : la date et le lieu sont saisis une seule fois.
create table if not exists public.rencontre_benevole (
  id          int generated always as identity primary key,
  date_heure  timestamptz not null,
  lieu        text not null,
  note        text,
  cree_par    int references public."user"(id),
  cree_le     timestamptz not null default now()
);

alter table public.demande_benevole
  add column if not exists id_rencontre int references public.rencontre_benevole(id);

create index if not exists demande_benevole_par_rencontre
  on public.demande_benevole (id_rencontre) where id_rencontre is not null;

-- 2) Mise à disposition des bénévoles acceptés ---------------------------
-- La Logistique place un bénévole à la disposition d'un comité (commission)
-- ou d'une catégorie. Un bénévole peut cumuler plusieurs rôles : une ligne
-- par rôle. Le rôle "scanner" permet de recevoir un poste de scan.
create table if not exists public.benevole_disposition (
  id            int generated always as identity primary key,
  id_user       int not null references public."user"(id) on delete cascade,
  role          text not null
      check (role in ('securite', 'repas', 'categorie', 'scanner')),
  commission    text
      check (commission in ('securite', 'technique', 'logistique', 'communication')),
  id_categorie  int references public.categorie(id),
  actif         boolean not null default true,
  cree_par      int references public."user"(id),
  cree_le       timestamptz not null default now(),
  desactive_le  timestamptz,
  check (num_nonnulls(commission, id_categorie) = 1),
  check (role <> 'categorie' or id_categorie is not null)
);

create unique index if not exists benevole_disposition_unique
  on public.benevole_disposition (id_user, role, coalesce(commission, ''), coalesce(id_categorie, 0));

create index if not exists benevole_disposition_scanners
  on public.benevole_disposition (id_user) where actif and role = 'scanner';

-- 3) Horaires des repas --------------------------------------------------
-- Les mêmes pour tous les bénévoles. Table vide : à remplir (voir la fin
-- du fichier).
create table if not exists public.horaire_repas (
  contexte     text primary key
      check (contexte in ('petit_dejeuner', 'dejeuner', 'diner')),
  heure_debut  time not null,
  heure_fin    time not null,
  modifie_par  int references public."user"(id),
  modifie_le   timestamptz not null default now(),
  check (heure_fin > heure_debut)
);

-- 4) Formations ----------------------------------------------------------
-- La base de production n'a pas de table de formations : celle-ci est créée
-- vide. Ce sont les responsables de catégorie qui créent les formations de
-- leur catégorie ; les participants de la catégorie sont notifiés. Le poste
-- "présence formation" s'y rattache.
create table if not exists public.seance (
  id            int generated always as identity primary key,
  id_categorie  int not null references public.categorie(id),
  id_formateur  int references public."user"(id),
  titre         text not null,
  date_seance   date not null,
  heure_debut   time,
  heure_fin     time,
  lieu          text,
  lien_visio    text,
  cree_par      int references public."user"(id),
  cree_le       timestamptz not null default now()
);

create index if not exists seance_par_categorie
  on public.seance (id_categorie, date_seance);

-- 5) Planning des postes de scan ----------------------------------------
-- Une ligne = un poste sur une plage. Un seul poste actif à un instant
-- donné pour une personne (contrainte d'exclusion). Une plage retirée n'est
-- pas supprimée : annule_le est renseigné.
create table if not exists public.planning_scan (
  id                int generated always as identity primary key,
  id_user           int not null references public."user"(id),
  type_poste        text not null
      check (type_poste in ('entree', 'sortie', 'repas', 'materiel', 'presence_formation')),
  contexte_repas    text
      check (contexte_repas in ('petit_dejeuner', 'dejeuner', 'diner')),
  id_seance         int references public.seance(id),
  debut             timestamptz not null,
  fin               timestamptz not null,
  rappel_envoye_le  timestamptz,
  cree_par          int references public."user"(id),
  cree_le           timestamptz not null default now(),
  annule_le         timestamptz,
  annule_par        int references public."user"(id),
  check (fin > debut),
  check ((type_poste = 'repas') = (contexte_repas is not null)),
  check ((type_poste = 'presence_formation') = (id_seance is not null)),
  constraint planning_scan_un_poste_a_la_fois
    exclude using gist (id_user with =, tstzrange(debut, fin) with &&)
    where (annule_le is null)
);

create index if not exists planning_scan_par_user
  on public.planning_scan (id_user, debut) where annule_le is null;

-- Plages dont le rappel n'est pas encore parti.
create index if not exists planning_scan_rappels
  on public.planning_scan (debut) where annule_le is null and rappel_envoye_le is null;

-- 6) Matériel ------------------------------------------------------------
-- Un QR par TYPE d'élément (kit de la catégorie technologie, t-shirt...),
-- enregistré par le comité technique. Aucune quantité n'est saisie :
-- 'equipe' = un exemplaire par équipe (le kit), 'membre' = un par membre
-- de l'équipe (le t-shirt). Seul le badge du chef d'équipe est scanné.
create table if not exists public.materiel_type (
  id             int generated always as identity primary key,
  nom            text not null,
  description    text,
  id_categorie   int references public.categorie(id),
  quantite_par   text not null default 'equipe'
      check (quantite_par in ('equipe', 'membre')),
  jeton          uuid not null default gen_random_uuid() unique,  -- seul contenu du QR
  actif          boolean not null default true,
  cree_par       int references public."user"(id),
  cree_le        timestamptz not null default now()
);

create unique index if not exists materiel_type_nom_unique
  on public.materiel_type (lower(nom), coalesce(id_categorie, 0));

-- Remises et retours. Un retour défectueux ne sort rien du stock : il est
-- compté (vue materiel_defectueux) et peut déclencher un remplacement.
create table if not exists public.materiel_mouvement (
  id            int generated always as identity primary key,
  id_type       int not null references public.materiel_type(id),
  id_equipe     int not null references public.equipe(id),
  id_chef       int not null references public."user"(id),
  sens          text not null check (sens in ('remise', 'retour')),
  etat          text check (etat in ('bon', 'defectueux')),    -- retours seulement
  remplacement  boolean not null default false,                -- remises seulement
  quantite      int not null check (quantite > 0),             -- calculée par l'API
  id_scanneur   int references public."user"(id),
  id_planning   int references public.planning_scan(id),
  date_heure    timestamptz not null default now(),
  check ((sens = 'retour') = (etat is not null)),
  check (sens = 'remise' or not remplacement)
);

-- Une seule remise initiale par type et par équipe. Les remplacements
-- (remplacement = true) ne sont pas concernés.
create unique index if not exists materiel_une_remise_initiale
  on public.materiel_mouvement (id_type, id_equipe)
  where sens = 'remise' and not remplacement;

create index if not exists materiel_mouvement_par_equipe
  on public.materiel_mouvement (id_equipe, id_type);

-- Bilan par équipe et par type.
create or replace view public.materiel_bilan
with (security_invoker = true) as
select
  id_type,
  id_equipe,
  coalesce(sum(quantite) filter (where sens = 'remise'), 0)                          as remis,
  coalesce(sum(quantite) filter (where sens = 'remise' and remplacement), 0)         as remplaces,
  coalesce(sum(quantite) filter (where sens = 'retour' and etat = 'bon'), 0)         as rendus_bon,
  coalesce(sum(quantite) filter (where sens = 'retour' and etat = 'defectueux'), 0)  as rendus_defectueux
from public.materiel_mouvement
group by id_type, id_equipe;

-- Décompte des objets défectueux par type, vu par la Logistique, le comité
-- technique et les PCO. a_remplacer = défectueux rendus pas encore remplacés.
create or replace view public.materiel_defectueux
with (security_invoker = true) as
select
  t.id as id_type,
  t.nom,
  coalesce(sum(b.rendus_defectueux), 0)                                as defectueux,
  coalesce(sum(b.remplaces), 0)                                        as remplaces,
  coalesce(sum(b.rendus_defectueux), 0) - coalesce(sum(b.remplaces), 0) as a_remplacer
from public.materiel_type t
left join public.materiel_bilan b on b.id_type = t.id
group by t.id, t.nom;

-- 7) Notifications envoyées ---------------------------------------------
-- Rappel de planning non respecté, scan hors contexte, objets défectueux,
-- nouvelle formation (une ligne par personne notifiée). Le canal est l'e-mail
-- pour l'instant ; 'sms' et 'whatsapp' sont prévus pour plus tard (Brevo).
-- Sert à ne pas envoyer deux fois la même notification et à garder une trace.
create table if not exists public.alerte_scan (
  id           int generated always as identity primary key,
  type         text not null
      check (type in ('rappel_planning', 'mauvais_contexte', 'objet_defectueux', 'formation')),
  canal        text not null default 'email'
      check (canal in ('email', 'sms', 'whatsapp')),
  id_user      int references public."user"(id) on delete set null,
  id_planning  int references public.planning_scan(id) on delete set null,
  id_seance    int references public.seance(id) on delete set null,
  detail       text,
  cree_le      timestamptz not null default now(),
  envoye_le    timestamptz
);

create index if not exists alerte_scan_a_envoyer
  on public.alerte_scan (cree_le) where envoye_le is null;

-- 8) activite : séance, plage de planning, annulation motivée -----------
-- Colonnes ajoutées, aucune ligne modifiée. Une erreur de scan n'est jamais
-- supprimée : le comité technique l'annule avec un motif.
alter table public.activite
  add column if not exists id_seance        int references public.seance(id),
  add column if not exists id_planning      int references public.planning_scan(id),
  add column if not exists annule_le        timestamptz,
  add column if not exists annule_par       int references public."user"(id),
  add column if not exists motif_annulation text;

alter table public.activite
  drop constraint if exists activite_annulation_check;

alter table public.activite
  add constraint activite_annulation_check
  check (annule_le is null or motif_annulation is not null);

create index if not exists activite_par_planning
  on public.activite (id_planning) where id_planning is not null;

-- 9) Données personnelles : RLS activé, aucune règle publique -----------
-- Les tables ne sont lues et écrites que par l'API (clé service role).
alter table public.rencontre_benevole   enable row level security;
alter table public.benevole_disposition enable row level security;
alter table public.horaire_repas        enable row level security;
alter table public.seance               enable row level security;
alter table public.planning_scan        enable row level security;
alter table public.materiel_type        enable row level security;
alter table public.materiel_mouvement   enable row level security;
alter table public.alerte_scan          enable row level security;

revoke all on public.materiel_bilan      from anon, authenticated;
revoke all on public.materiel_defectueux from anon, authenticated;

commit;

-- ---------------------------------------------------------------------
-- A faire à la main, une fois : les horaires des repas, les mêmes pour
-- tous. Les heures ci-dessous sont des EXEMPLES à adapter avant de lancer.
--
--   insert into public.horaire_repas (contexte, heure_debut, heure_fin) values
--     ('petit_dejeuner', '07:00', '09:00'),
--     ('dejeuner',       '12:00', '14:00'),
--     ('diner',          '19:00', '21:00')
--   on conflict (contexte) do nothing;
--
-- Controle (facultatif) : les tables sont bien créées.
--
--   select table_name from information_schema.tables
--   where table_schema = 'public'
--     and table_name in ('rencontre_benevole', 'benevole_disposition',
--                        'horaire_repas', 'seance', 'planning_scan',
--                        'materiel_type', 'materiel_mouvement', 'alerte_scan',
--                        'materiel_bilan', 'materiel_defectueux')
--   order by table_name;
--
-- Les formations (table seance) sont vides : les responsables de catégorie
-- les créeront depuis l'administration avant l'ouverture des postes de
-- présence formation.
-- ---------------------------------------------------------------------
