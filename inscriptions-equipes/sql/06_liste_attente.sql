-- Mise en liste d'attente d'une equipe soumise.
-- A lancer dans l'editeur SQL de Supabase AVANT de deployer le service. Rejouable.
alter table public.equipe add column if not exists liste_attente_le timestamptz;
