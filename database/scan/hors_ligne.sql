-- =====================================================================
-- GENIE UPB 2026 : scan sans connexion
--
-- A lancer une fois dans Supabase (SQL Editor), AVANT de déployer le code
-- de synchronisation. Le fichier ne supprime rien et peut être relancé sans
-- risque.
--
-- Chaque scan fait hors ligne reçoit un identifiant créé sur l'appareil
-- (id_client). Envoyé deux fois, il n'est enregistré qu'une fois.
-- synchronise_le garde l'heure d'arrivée sur le serveur : un scan dont
-- synchronise_le est renseigné a été fait hors ligne. Voir docs/api-scan.md.
-- =====================================================================

begin;

alter table public.activite
  add column if not exists id_client      uuid,
  add column if not exists synchronise_le timestamptz;

create unique index if not exists activite_id_client_unique
  on public.activite (id_client) where id_client is not null;

commit;

-- ---------------------------------------------------------------------
-- Annulation (seulement pour revenir en arrière) :
--
--   drop index if exists public.activite_id_client_unique;
--   alter table public.activite drop column if exists id_client,
--                               drop column if exists synchronise_le;
-- ---------------------------------------------------------------------
