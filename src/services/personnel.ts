import { api } from './api';

export const ROLES_PERSONNEL = [
  'super_user', 'pco', 'resp_categorie', 'resp_commission', 'formateur', 'encadreur', 'jure', 'partenaire',
] as const;

export const LIBELLES_ROLES: Record<string, string> = {
  super_user: 'Comité technique',
  pco: 'PCO',
  resp_categorie: 'Responsable de catégorie',
  resp_commission: 'Responsable de commission',
  formateur: 'Formateur',
  encadreur: 'Encadreur',
  jure: 'Juré',
  partenaire: 'Partenaire',
  benevole: 'Bénévole',
};

/** Roles des comites, pour lesquels le droit de modifier s'attribue. */
export const ROLES_COMITE: readonly string[] = ['pco', 'resp_categorie', 'resp_commission'];

export const COMMISSIONS = ['securite', 'technique', 'logistique', 'communication'] as const;

export const LIBELLES_COMMISSIONS: Record<string, string> = {
  securite: 'Sécurité',
  technique: 'Technique',
  logistique: 'Logistique',
  communication: 'Communication',
};

export interface LignePersonnel {
  id_role: number;
  role: string;
  id_categorie: number | null;
  commission: string | null;
  actif: boolean;
  peut_modifier: boolean;
  /** Type du badge actif de la personne, ou null si elle n'en a pas. */
  badge_actif: string | null;
  personne: { id: number; nom?: string; prenom?: string; email?: string };
}

export const personnelApi = {
  creer: (corps: Record<string, unknown>) =>
    api<{ message: string; id_user: number; id_role: number; badge_type: string; compte_cree: boolean; email_envoye: boolean; identifiants_envoyes: boolean | null }>(
      '/api/personnel', { method: 'POST', body: corps }),
  lister: (q: { role?: string; q?: string; actif?: boolean; page?: number; limite?: number }) =>
    api<{ total: number; page: number; limite: number; personnel: LignePersonnel[] }>('/api/personnel', { query: q }),
  desactiver: (idRole: number) =>
    api<{ message: string }>(`/api/personnel/${idRole}/desactiver`, { method: 'POST', body: {} }),
  droitModification: (idRole: number, autoriser: boolean) =>
    api<{ message: string }>(`/api/personnel/${idRole}/droit-modification`, { method: 'POST', body: { autoriser } }),
  reactiver: (idRole: number) =>
    api<{ message: string }>(`/api/personnel/${idRole}/reactiver`, { method: 'POST', body: {} }),
};
