-- =====================================================================
-- GENIE UPB 2026 : annulation de postes_materiel_benevoles.sql
--
-- A lancer SEULEMENT pour revenir en arrière. ATTENTION : ce fichier
-- SUPPRIME les tables créées par postes_materiel_benevoles.sql et les
-- données qu'elles contiennent (rencontres, mises à disposition, plannings,
-- types et mouvements de matériel, alertes, séances). Les tables
-- existantes (user, equipe, qrcode, demande_benevole, role_utilisateur...)
-- sont conservées ; seules les colonnes ajoutées à activite et à
-- demande_benevole sont retirées.
--
-- Avant de lancer : si des scans ont été faits avec un poste, exporter
-- activite. L'extension btree_gist est laissée en place.
-- =====================================================================

begin;

drop view if exists public.materiel_defectueux;
drop view if exists public.materiel_bilan;

alter table public.activite
  drop constraint if exists activite_annulation_check;

drop index if exists public.activite_par_planning;

alter table public.activite
  drop column if exists motif_annulation,
  drop column if exists annule_par,
  drop column if exists annule_le,
  drop column if exists id_planning,
  drop column if exists id_seance;

drop table if exists public.alerte_scan;
drop table if exists public.materiel_mouvement;
drop table if exists public.materiel_type;
drop table if exists public.planning_scan;
drop table if exists public.seance;
drop table if exists public.horaire_repas;
drop table if exists public.benevole_disposition;

drop index if exists public.demande_benevole_par_rencontre;

alter table public.demande_benevole
  drop column if exists id_rencontre;

drop table if exists public.rencontre_benevole;

commit;
