-- Statut d'une séance de formation : prévue, en cours, clôturée ou annulée.
--
-- À lancer à la main dans le SQL Editor de Supabase, AVANT de déployer le code
-- qui lit ces colonnes (assiduité, démarrage, clôture, annulation). Peut être
-- relancé sans risque.
--
--   prevue     pas encore démarrée (état de départ de toutes les séances).
--   en_cours   démarrée à la main par le formateur ou un responsable : la présence se scanne.
--   cloturee   close à la main : elle compte comme terminée, plus aucun scan.
--   annulee    annulée (motif obligatoire) : ignorée dans l'assiduité, plus aucun scan.
--
-- Rien n'est supprimé ni modifié dans les données existantes : toutes les séances
-- deviennent « prevue ». Une séance doit être démarrée pour recevoir des scans.

alter table public.seance
  add column if not exists statut        text not null default 'prevue',
  add column if not exists motif_statut  text,
  add column if not exists statut_le     timestamptz,
  add column if not exists statut_par    int references public."user"(id),
  add column if not exists demarree_le   timestamptz;

alter table public.seance drop constraint if exists seance_statut_check;
alter table public.seance
  add constraint seance_statut_check check (statut in ('prevue', 'en_cours', 'cloturee', 'annulee'));

-- Pour annuler ce script :
--   alter table public.seance drop constraint if exists seance_statut_check;
--   alter table public.seance drop column if exists statut, drop column if exists motif_statut,
--     drop column if exists statut_le, drop column if exists statut_par, drop column if exists demarree_le;
