import { api } from './api';

/** Etat d'une seance : annulee et cloturee viennent d'un responsable, le reste se deduit de l'heure (serveur). */
export type EtatSeance = 'a_venir' | 'non_demarree' | 'en_cours' | 'terminee' | 'cloturee' | 'annulee';

/** Statut enregistre : une seance doit etre demarree a la main pour recevoir des scans de presence. */
export type StatutSeance = 'prevue' | 'en_cours' | 'cloturee' | 'annulee';

export const LIBELLES_ETATS_SEANCE: Record<EtatSeance, string> = {
  a_venir: 'À venir',
  non_demarree: 'Non démarrée',
  en_cours: 'En cours',
  terminee: 'Terminée',
  cloturee: 'Clôturée',
  annulee: 'Annulée',
};

export interface Seance {
  etat?: EtatSeance;
  statut?: StatutSeance;
  motif_statut?: string | null;
  id: number;
  id_categorie: number;
  id_formateur: number | null;
  titre: string;
  date_seance: string;
  heure_debut: string | null;
  heure_fin: string | null;
  lieu: string | null;
  lien_visio: string | null;
  /** Titre de la categorie (la liste du serveur renvoie le texte). */
  categorie?: string | { id?: number; titre?: string } | null;
  formateur?: { id?: number; nom?: string; prenom?: string } | null;
}

/** Séance vue par son formateur (GET /api/formations/mes-seances). */
export interface SeanceFormateur {
  etat?: EtatSeance;
  statut?: StatutSeance;
  motif_statut?: string | null;
  id: number;
  id_categorie: number;
  id_formateur: number | null;
  titre: string;
  date_seance: string;
  heure_debut: string | null;
  heure_fin: string | null;
  lieu: string | null;
  lien_visio: string | null;
  categorie: string | null;
  presents: number;
}

export interface PresenceSeance {
  id: number;
  date_heure: string;
  /** null : le badge scanné n'est plus rattaché à une personne. */
  personne: { id: number; nom?: string; prenom?: string; matricule?: string } | null;
}

export interface Notification {
  destinataires: number;
  envoyes: number;
  echecs: number;
}

export interface CorpsSeance {
  id_categorie?: number;
  titre?: string;
  date_seance?: string;
  heure_debut?: string | null;
  heure_fin?: string | null;
  lieu?: string | null;
  lien_visio?: string | null;
  id_formateur?: number | null;
  notifier?: boolean;
}

export interface MembreAssiduite {
  id_user: number;
  nom: string | null;
  prenom: string | null;
  matricule: string | null;
  presents: number;
  absents: number;
  taux: number | null;
}

export interface EquipeAssiduite {
  id: number;
  nom: string;
  categorie: { id: number; titre: string | null };
  nombre_seances: number;
  nombre_membres: number;
  /** null = aucune seance terminee : pas de taux a afficher. */
  taux: number | null;
  membres: MembreAssiduite[];
}

export interface ReponseAssiduite {
  categories: { id: number; titre: string; nombre_seances: number }[];
  total: number;
  equipes: EquipeAssiduite[];
}

export const formationsApi = {
  /** GET /api/formations/assiduite : presences aux formations par equipe (seances terminees). */
  assiduite: (categorie?: number) => api<ReponseAssiduite>('/api/formations/assiduite', { query: { categorie } }),
  /** GET /api/formations/formateurs : formateurs actifs, pour choisir celui d'une seance. */
  formateurs: (q?: string) =>
    api<{ total: number; formateurs: { id: number; nom: string | null; prenom: string | null }[] }>('/api/formations/formateurs', { query: { q, limite: 30 } }),
  mesSeances: (q: { du?: string; au?: string } = {}) =>
    api<{ total: number; seances: SeanceFormateur[] }>('/api/formations/mes-seances', { query: q }),
  presences: (id: number) =>
    api<{ seance: { id: number; titre: string; date_seance: string }; total: number; presences: PresenceSeance[] }>(`/api/formations/${id}/presences`),
  lister: (q: { id_categorie?: number; du?: string; au?: string; page?: number; limite?: number }) =>
    api<{ total: number; page: number; limite: number; formations: Seance[] }>('/api/formations', { query: q }),
  creer: (corps: CorpsSeance) =>
    api<{ message: string; formation: Seance; notification: Notification | null }>('/api/formations', { method: 'POST', body: corps }),
  /** Motif obligatoire. Retire les postes de presence a venir et previent les participants (sauf notifier: false). */
  annuler: (id: number, motif: string, notifier = true) =>
    api<{ message: string; formation: Seance; postes_retires: number; notification: Notification | null }>(`/api/formations/${id}/annuler`, { method: 'POST', body: { motif, notifier } }),
  /** Demarre la seance : la presence peut etre scannee a partir de la. */
  demarrer: (id: number) => api<{ message: string; formation: Seance }>(`/api/formations/${id}/demarrer`, { method: 'POST', body: {} }),
  /** La seance compte comme terminee tout de suite et ne recoit plus de scan. */
  cloturer: (id: number) => api<{ message: string; formation: Seance }>(`/api/formations/${id}/cloturer`, { method: 'POST', body: {} }),
  rouvrir: (id: number, notifier = true) =>
    api<{ message: string; formation: Seance; notification: Notification | null }>(`/api/formations/${id}/rouvrir`, { method: 'POST', body: { notifier } }),
  modifier: (id: number, corps: CorpsSeance) =>
    api<{ message: string; formation: Seance; notification: Notification | null }>(`/api/formations/${id}/modifier`, { method: 'POST', body: corps }),
};

/** Phrase d'information sur les participants prevenus. */
export function phraseNotification(n: Notification | null | undefined): string {
  if (!n) return '';
  const prevenus = `${n.envoyes} participant${n.envoyes > 1 ? 's' : ''} prévenu${n.envoyes > 1 ? 's' : ''} par e-mail`;
  return n.echecs > 0 ? `${prevenus}, ${n.echecs} échec${n.echecs > 1 ? 's' : ''}` : prevenus;
}
