import { api } from './api';

// Suivi des equipes par categorie (backend Next.js, lecture seule).

export type EtatEquipe = 'brouillon' | 'soumise' | 'validee' | 'refusee';

export const ETATS_EQUIPE: EtatEquipe[] = ['brouillon', 'soumise', 'validee', 'refusee'];

export const LIBELLES_ETATS: Record<EtatEquipe, string> = {
  brouillon: 'Brouillon',
  soumise: 'Soumise',
  validee: 'Validée',
  refusee: 'Refusée',
};

export interface CompteurCategorie {
  id: number;
  titre: string;
  total: number;
  brouillon: number;
  soumise: number;
  validee: number;
  refusee: number;
}

export interface ConditionEquipe {
  code: string;
  libelle: string;
  ok: boolean;
  detail?: string | null;
}

export interface MembreSuivi {
  id_user: number;
  est_chef: boolean;
  matricule: string | null;
  nom: string;
  prenom: string;
  filiere: string | null;
  niveau: string | null;
  genre: string | null;
  email: string | null;
  numero: string | null;
}

export interface EquipeSuivie {
  id: number;
  nom: string;
  etat: EtatEquipe;
  categorie: { id: number; titre: string };
  concours: { id: number; titre: string };
  cree_le: string | null;
  soumise_le: string | null;
  validee_le: string | null;
  motif_refus: string | null;
  nombre_membres: number;
  min_membres: number | null;
  max_membres: number | null;
  places_restantes: number | null;
  /** null = information indisponible (ne veut pas dire que tout est rempli). */
  conditions: ConditionEquipe[] | null;
  membres: MembreSuivi[];
}

export interface ReponseSuivi {
  conditions_disponibles: boolean;
  total: number;
  categories: CompteurCategorie[];
  equipes: EquipeSuivie[];
}

export const suiviApi = {
  equipes: (q: { categorie?: number; etat?: EtatEquipe; q?: string } = {}) =>
    api<ReponseSuivi>('/api/suivi/equipes', { query: q }),
};

/** Equipe a laquelle un etudiant pourrait etre oriente : une condition manque et il reste une place. */
export function estIncompleteAvecPlaces(e: EquipeSuivie): boolean {
  return e.conditions !== null && e.conditions.some((c) => !c.ok) && (e.places_restantes ?? 0) > 0;
}
