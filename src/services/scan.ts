import { api } from './api';
import type { Disposition, Personne } from './dispositions';

export type TypePoste = 'entree' | 'sortie' | 'repas' | 'materiel' | 'presence_formation';
export type ContexteRepas = 'petit_dejeuner' | 'dejeuner' | 'diner';

export const LIBELLES_POSTE: Record<TypePoste, string> = {
  entree: 'Entrée',
  sortie: 'Sortie',
  repas: 'Repas',
  materiel: 'Matériel',
  presence_formation: 'Présence en formation',
};

export const LIBELLES_REPAS: Record<ContexteRepas, string> = {
  petit_dejeuner: 'Petit-déjeuner',
  dejeuner: 'Déjeuner',
  diner: 'Dîner',
};

export interface Plage {
  id: number;
  id_user: number;
  type_poste: TypePoste;
  contexte_repas: ContexteRepas | null;
  formation: { id: number; titre: string; date_seance: string; heure_debut: string; heure_fin: string; lieu: string | null } | null;
  debut: string;
  fin: string;
  annule_le: string | null;
  horaire_repas?: { heure_debut: string; heure_fin: string } | null;
  personne?: { id: number; nom?: string; prenom?: string };
}

export interface LigneScanner {
  personne: Personne;
  dispositions: Disposition[];
  poste_actuel: Plage | null;
  prochaines_plages: Plage[];
}

export interface HoraireRepas {
  contexte: ContexteRepas;
  heure_debut: string | null;
  heure_fin: string | null;
}

export type Couleur = 'vert' | 'orange' | 'rouge';

export interface ResultatScan {
  resultat?: 'accepte' | 'deja' | 'refuse';
  couleur: Couleur;
  enregistre?: boolean;
  message: string;
  code?: string | null;
  personne?: { nom?: string; prenom?: string; type_badge?: string } | null;
  poste?: unknown;
  id_scan?: number | null;
  redirection?: { message: string; benevoles: { nom: string; prenom: string }[] } | null;
  equipe?: { nom_equipe?: string | null } | null;
  element?: { nom?: string } | null;
  remplacement_possible?: boolean;
  /** Numero du badge scanne. */
  billet?: number;
  /** Donnees du badge et de la personne ; le front compose l'affichage. */
  profil?: { type_badge?: string; filiere?: string | null; niveau?: string | null; genre?: string | null } | null;
  /** Pour un "deja scanne" : le scan deja fait. */
  premier_scan?: { date_heure: string; par: { nom?: string; prenom?: string } | null; poste: string | null } | null;
}

export interface StatsPlage {
  valides: number;
  deja_scannes: number;
  refuses: number;
}

/** Plage de GET /api/scan/mon-planning (toute la journee, terminees comprises). */
export interface PlagePlanning {
  id: number;
  debut: string;
  fin: string;
  type_poste: TypePoste;
  libelle: string;
  contexte_repas: ContexteRepas | null;
  formation: Plage['formation'];
  lieu: string | null;
  horaire_repas: { heure_debut: string; heure_fin: string } | null;
  statut: 'a_venir' | 'en_cours' | 'termine';
  stats: StatsPlage;
}

export interface StatsJour {
  postes: number;
  heures: number;
  scans: number;
}

export interface MonPoste {
  poste: Plage | null;
  prochaines: Plage[];
  code?: string | null;
  message?: string | null;
}

export type ResultatScanListe = 'valide' | 'deja_scanne' | 'refuse';

export interface MonScan {
  id: number;
  /** Identifiant unique de la ligne (clé React) : `id` ne l'est pas. */
  cle: string;
  resultat: ResultatScanListe;
  message: string | null;
  origine: 'scan' | 'tentative';
  /** null pour une tentative. */
  type_event: string | null;
  poste: string | null;
  date_heure: string;
  annule: boolean;
  personne: { nom: string; prenom: string } | null;
}

export const scanApi = {
  scanners: (q: { q?: string; page?: number; limite?: number }) =>
    api<{ total: number; page: number; limite: number; scanners: LigneScanner[] }>('/api/benevoles/scanners', { query: q }),
  planning: (q: { id_user?: number; type_poste?: string; du?: string; au?: string; annulees?: boolean; page?: number; limite?: number }) =>
    api<{ total: number; page: number; limite: number; plages: Plage[] }>('/api/scan/planning', { query: q }),
  creerPlage: (corps: {
    id_user: number;
    type_poste: TypePoste;
    contexte_repas?: ContexteRepas;
    id_seance?: number;
    debut: string;
    fin: string;
  }) => api<{ message: string; plage: Plage }>('/api/scan/planning', { method: 'POST', body: corps }),
  annulerPlage: (id: number) =>
    api<{ message: string }>(`/api/scan/planning/${id}/annuler`, { method: 'POST', body: {} }),
  horaires: () => api<{ horaires: HoraireRepas[] }>('/api/scan/horaires-repas'),
  definirHoraire: (corps: { contexte: ContexteRepas; heure_debut: string; heure_fin: string }) =>
    api<{ message: string }>('/api/scan/horaires-repas', { method: 'POST', body: corps }),
  annulerScan: (id: number, motif: string) =>
    api<{ message: string }>(`/api/scan/activites/${id}/annuler`, { method: 'POST', body: { motif } }),

  // Application de scan
  monPoste: () => api<MonPoste>('/api/scan/mon-poste'),
  scanner: (jeton: string) => api<ResultatScan>('/api/scan', { method: 'POST', body: { jeton } }),
  mesScans: (resultat?: ResultatScanListe) =>
    api<{ scans: MonScan[] }>('/api/scan/mes-scans', { query: resultat ? { resultat } : undefined }),
  monPlanning: (q: { du?: string; au?: string } = {}) =>
    api<{ du: string; au: string; stats: StatsJour; plages: PlagePlanning[] }>('/api/scan/mon-planning', { query: q }),
  mesStats: (jour?: string) => api<StatsJour & { jour: string }>('/api/scan/mes-stats', { query: { jour } }),
  materiel: (corps: { sens: 'remise' | 'retour'; jeton_badge: string; jeton_type: string; etat?: 'bon' | 'defectueux' }) =>
    api<ResultatScan>('/api/scan/materiel', { method: 'POST', body: corps }),
};

/** Libelle d'un poste, par exemple « Repas : Déjeuner ». */
export function libellePlage(p: Pick<Plage, 'type_poste' | 'contexte_repas' | 'formation'>): string {
  let t = LIBELLES_POSTE[p.type_poste] ?? p.type_poste;
  if (p.type_poste === 'repas' && p.contexte_repas) t += ` : ${LIBELLES_REPAS[p.contexte_repas] ?? p.contexte_repas}`;
  if (p.type_poste === 'presence_formation' && p.formation) t += ` : ${p.formation.titre}`;
  return t;
}
