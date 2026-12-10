import { api } from './api';

export type StatutDemande = 'en_attente' | 'rencontre_demandee' | 'acceptee' | 'refusee';

export const LIBELLES_STATUT: Record<StatutDemande, string> = {
  en_attente: 'En attente',
  rencontre_demandee: 'Rencontre demandée',
  acceptee: 'Acceptée',
  refusee: 'Refusée',
};

export interface MaDemande {
  id: number;
  statut: StatutDemande;
  message: string | null;
  cree_le: string;
  decide_le: string | null;
  motif_refus: string | null;
}

export interface Candidatures {
  ouvertes: boolean;
  ouverture: string | null;
  cloture: string | null;
  message: string | null;
}

export interface ReponseAccesMatricule {
  statut: 'nouveau' | 'existant';
  etudiant: { nom?: string; prenom?: string; filiere?: string | null; niveau?: string | null };
  email_masque: string | null;
  candidatures: Candidatures;
}

export interface PersonneBenevole {
  prenom: string | null;
  nom: string | null;
  email: string | null;
  matricule: string | null;
}

export interface ReponseAccesVerifier {
  statut: 'cree' | 'existant';
  message: string;
  token: string;
  personne: PersonneBenevole;
  demande: { id: number; statut: StatutDemande } | null;
}

/** GET /api/benevoles/moi : profil de la personne connectee. */
export interface MoiBenevole {
  personne: PersonneBenevole;
  statut_demande: StatutDemande | null;
  equipe: { id: number | null; nom: string | null; type: 'commission' | 'categorie'; commission?: string } | null;
  responsable: { prenom: string | null; nom: string | null; telephone: string | null } | null;
  /** Toujours null tant que le serveur n'a aucune donnee de point de rendez-vous. */
  point_rendez_vous: string | null;
  rappels_planning: boolean;
}

export interface NotificationBenevole {
  id: number;
  titre: string;
  message: string;
  date_heure: string;
  lue: boolean;
}

export interface LigneDemande {
  id: number;
  statut: StatutDemande;
  message: string | null;
  cree_le: string;
  rencontre_demandee_le: string | null;
  rencontre: { date_heure: string; lieu: string } | null;
  decide_le: string | null;
  motif_refus: string | null;
  personne: {
    id: number;
    nom?: string;
    prenom?: string;
    email?: string;
    numero?: string;
    matricule?: string;
    filiere?: string;
    niveau?: string;
    genre?: string;
  };
}

export const benevolesApi = {
  // Inscription et connexion par code : routes publiques, sans jeton.
  accesMatricule: (matricule: string) =>
    api<ReponseAccesMatricule>('/api/benevoles/acces/matricule', { method: 'POST', body: { matricule }, public: true }),
  accesCode: (matricule: string, email: string) =>
    api<{ message: string; email: string }>('/api/benevoles/acces/code', { method: 'POST', body: { matricule, email }, public: true }),
  accesVerifier: (corps: { matricule: string; email: string; code: string; conditions_acceptees?: boolean; numero?: string; message?: string }) =>
    api<ReponseAccesVerifier>('/api/benevoles/acces/verifier', { method: 'POST', body: corps, public: true }),

  /** Connexions suivantes : e-mail et code, sans matricule. Reponse identique que l'adresse soit connue ou non. */
  connexionCode: (email: string) =>
    api<{ message: string }>('/api/benevoles/acces/connexion/code', { method: 'POST', body: { email }, public: true }),
  connexionVerifier: (corps: { email: string; code: string }) =>
    api<ReponseAccesVerifier>('/api/benevoles/acces/connexion/verifier', { method: 'POST', body: corps, public: true }),

  moi: () => api<MoiBenevole>('/api/benevoles/moi'),
  preferences: (rappels_planning: boolean) =>
    api<{ message: string; rappels_planning: boolean }>('/api/benevoles/moi/preferences', { method: 'POST', body: { rappels_planning } }),
  notifications: () =>
    api<{ non_lues: number; notifications: NotificationBenevole[] }>('/api/benevoles/notifications'),
  notificationLue: (id: number) =>
    api<{ message: string }>(`/api/benevoles/notifications/${id}/lue`, { method: 'POST', body: {} }),
  notificationsLues: () => api<{ message: string }>('/api/benevoles/notifications/lues', { method: 'POST', body: {} }),

  envoyerCode: () => api<{ message: string; email: string }>('/api/benevoles/code/envoyer', { method: 'POST' }),
  deposer: (corps: { code: string; message?: string }) =>
    api<{ message: string; id_demande: number; statut: StatutDemande }>('/api/benevoles/demande', {
      method: 'POST', body: corps,
    }),
  candidatures: () => api<{ candidatures: Candidatures }>('/api/benevoles/candidatures', { public: true }),
  maDemande: () => api<{ demande: MaDemande | null; candidatures?: Candidatures }>('/api/benevoles/demande'),
  /** Même appel, sans renvoi vers la connexion sur un 401 (le personnel n'a pas de demande). */
  maDemandeSilencieuse: () =>
    api<{ demande: MaDemande | null; candidatures?: Candidatures }>('/api/benevoles/demande', { public: true }),
  lister: (q: { statut?: string; q?: string; page?: number; limite?: number }) =>
    api<{ total: number; page: number; limite: number; demandes: LigneDemande[] }>('/api/benevoles/demandes', { query: q }),
  /** Convocation groupee : un seul rendez-vous pour plusieurs candidats. */
  convoquer: (corps: { ids_demandes: number[]; date_heure: string; lieu: string; note?: string }) =>
    api<{ message: string; ids_demandes_sans_email: number[] }>('/api/benevoles/rencontres', { method: 'POST', body: corps }),
  rencontre: (id: number, corps: { date_heure: string; lieu: string; note?: string }) =>
    api<{ message?: string; ids_demandes_sans_email?: number[] }>(`/api/benevoles/demandes/${id}/rencontre`, { method: 'POST', body: corps }),
  accepter: (id: number) => api<{ message?: string }>(`/api/benevoles/demandes/${id}/accepter`, { method: 'POST', body: {} }),
  refuser: (id: number, motif?: string) =>
    api<{ message?: string }>(`/api/benevoles/demandes/${id}/refuser`, { method: 'POST', body: motif ? { motif } : {} }),
};
