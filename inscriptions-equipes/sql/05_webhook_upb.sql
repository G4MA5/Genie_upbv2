-- Webhook de l'API UPB : synchronisation des données étudiantes déjà copiées dans notre base.
-- Ajouts uniquement (aucune table existante n'est modifiée en dehors d'une colonne ajoutée à "user").

-- Dernière synchronisation du dossier avec l'API UPB (webhook ou relecture à l'ouverture de l'espace)
alter table public."user" add column if not exists upb_synchro_le timestamptz;

-- Notifications reçues : anti-doublon (une livraison peut arriver plusieurs fois) et journal
create table if not exists public.upb_webhook_recu (
  id bigint primary key,                 -- X-UPB-Delivery / champ "id" de la notification
  evenement text not null,               -- etudiant.modifie, etudiant.supprime
  matricule text,
  ancien_matricule text,
  champs_modifies text[] not null default '{}',
  tentatives integer not null default 1,
  recu_le timestamptz not null default now(),
  traite_le timestamptz,                 -- null tant que la relecture n'a pas abouti
  resultat text                          -- modifie : filiere, email… / a_jour / introuvable / aucun_compte
);
create index if not exists upb_webhook_recu_matricule_idx on public.upb_webhook_recu (matricule);

-- Table interne au backend : aucun accès via l'API publique Supabase
alter table public.upb_webhook_recu enable row level security;
