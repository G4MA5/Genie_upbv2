import { api } from './api';

// Suivi des equipes par categorie et decisions (backend Next.js).

export type EtatEquipe = 'brouillon' | 'soumise' | 'attente' | 'validee' | 'refusee';
export type DecisionEquipe = 'valider' | 'refuser' | 'attente';

export const ETATS_EQUIPE: EtatEquipe[] = ['brouillon', 'soumise', 'attente', 'validee', 'refusee'];

export const LIBELLES_ETATS: Record<EtatEquipe, string> = {
  brouillon: 'Brouillon',
  soumise: 'Soumise',
  attente: 'Liste d’attente',
  validee: 'Validée',
  refusee: 'Refusée',
};

export interface CompteurCategorie {
  id: number;
  titre: string;
  total: number;
  brouillon: number;
  soumise: number;
  attente: number;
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
  /** Personne qui a validé l'équipe (null si inconnue). */
  validee_par: { id: number; nom: string | null; prenom: string | null } | null;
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

export interface LigneAffluence {
  type: string;
  libelle: string;
  attendus: number;
  entres: number;
  sur_place: number;
  sortis: number;
  absents: number;
}

export interface ReponseAffluence {
  mis_a_jour_le: string;
  depuis: string;
  total: Omit<LigneAffluence, 'type' | 'libelle'>;
  par_type: LigneAffluence[];
  /** Personnes differentes entrees sur toute la competition. */
  cumul: {
    depuis: string | null;
    total: number;
    par_type: { type: string; libelle: string; personnes: number }[];
    par_jour: { jour: string; personnes: number }[];
  };
}

export const suiviApi = {
  /** Le serveur controle les droits et l'etat de l'equipe ; ses messages de refus s'affichent tels quels. */
  decider: (id: number, action: DecisionEquipe, motif?: string) =>
    api<{ etat: EtatEquipe; badges?: number; emails_envoyes?: number }>(`/api/suivi/equipes/${id}/${action}`, {
      method: 'POST',
      body: action === 'refuser' ? { motif } : {},
    }),
  /** Attendus (badges actifs) face aux entrees et sorties scannees aujourd'hui. */
  affluence: () => api<ReponseAffluence>('/api/suivi/affluence'),
  /** Documents de projet déposés par une équipe (catégorie Innovation). */
  documents: (id: number) =>
    api<{ documents: { id: number; nom: string; taille: number | null; date: string | null }[] }>(`/api/suivi/equipes/${id}/documents`),
  lienDocument: (id: number, idDocument: number) => api<{ url: string }>(`/api/suivi/equipes/${id}/documents/${idDocument}`),
  equipes: (q: { categorie?: number; etat?: EtatEquipe; q?: string } = {}) =>
    api<ReponseSuivi>('/api/suivi/equipes', { query: q }),
};

/** Equipe a laquelle un etudiant pourrait etre oriente : une condition manque et il reste une place. */
export function estIncompleteAvecPlaces(e: EquipeSuivie): boolean {
  return e.conditions !== null && e.conditions.some((c) => !c.ok) && (e.places_restantes ?? 0) > 0;
}
