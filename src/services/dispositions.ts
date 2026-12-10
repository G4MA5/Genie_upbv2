import { api } from './api';

export type RoleDisposition = 'securite' | 'repas' | 'categorie' | 'scanner';
export type CommissionDisposition = 'securite' | 'technique' | 'logistique' | 'communication';

export const LIBELLES_DISPOSITION: Record<RoleDisposition, string> = {
  securite: 'Sécurité',
  repas: 'Repas',
  categorie: 'Catégorie',
  scanner: 'Scanner',
};

export const LIBELLES_COMMISSION_DISPOSITION: Record<CommissionDisposition, string> = {
  securite: 'Sécurité',
  technique: 'Technique',
  logistique: 'Logistique',
  communication: 'Communication',
};

export interface Personne {
  id: number;
  nom: string;
  prenom: string;
  email?: string;
  numero?: string;
  matricule?: string;
  genre?: string;
  filiere?: string;
  niveau?: string;
}

export interface Disposition {
  id: number;
  role: RoleDisposition;
  commission: CommissionDisposition | null;
  id_categorie: number | null;
  actif?: boolean;
}

export interface LigneBenevole {
  personne: Personne;
  dispositions: Disposition[];
}

export const dispositionsApi = {
  lister: (q: { q?: string; disposition?: string; page?: number; limite?: number }) =>
    api<{ total: number; page: number; limite: number; benevoles: LigneBenevole[] }>('/api/benevoles', { query: q }),
  ajouter: (idUser: number, corps: { role: RoleDisposition; commission?: string; id_categorie?: number }) =>
    api<{ message: string }>(`/api/benevoles/${idUser}/dispositions`, { method: 'POST', body: corps }),
  retirer: (id: number) =>
    api<{ message: string; plages_annulees?: number }>(`/api/benevoles/dispositions/${id}/retirer`, { method: 'POST', body: {} }),
  reactiver: (id: number) =>
    api<{ message: string }>(`/api/benevoles/dispositions/${id}/reactiver`, { method: 'POST', body: {} }),
};
