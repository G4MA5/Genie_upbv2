import { api } from './api';

// Hebergement : demandes faites a l'inscription et presence reelle, nuit par nuit.

export interface PersonneHebergement {
  id_user: number;
  nom: string;
  prenom: string;
  filiere: string | null;
  niveau: string | null;
  genre: string | null;
  numero: string | null;
  demande: boolean;
  cette_nuit: boolean;
  nuits: number;
}

export interface ReponseHebergement {
  /** false tant que le script database/hebergement.sql n'a pas ete lance. */
  actif: boolean;
  nuit: string;
  peut_pointer: boolean;
  total: { demandes: number; heberges: number; cette_nuit: number };
  par_nuit: { nuit: string; personnes: number }[];
  personnes: PersonneHebergement[];
}

export const hebergementApi = {
  suivre: (q?: string) => api<ReponseHebergement>('/api/hebergement', { query: { q } }),
  pointer: (idUser: number, present: boolean) =>
    api<{ nuit: string }>('/api/hebergement', { method: 'POST', body: { id_user: idUser, present } }),
};
