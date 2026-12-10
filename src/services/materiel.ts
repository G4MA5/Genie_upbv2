import { api, apiBlob } from './api';

export type QuantitePar = 'equipe' | 'membre';

export interface TypeMateriel {
  id: number;
  nom: string;
  description: string | null;
  id_categorie: number | null;
  quantite_par: QuantitePar;
  actif: boolean;
  /** Stock de départ ; null pour un type enregistré avant le suivi du stock. */
  stock_initial: number | null;
  /** Stock de départ moins les remises, plus les retours en bon état ; null si le stock n'est pas suivi. */
  stock_disponible: number | null;
  /** Exemplaires actuellement chez les équipes. */
  sorti?: number;
  defectueux: number;
  a_remplacer: number;
}

export interface BilanType {
  id_type: number;
  nom: string;
  defectueux: number;
  remplaces: number;
  a_remplacer: number;
}

export interface BilanEquipe {
  id_equipe: number;
  nom_equipe: string | null;
  remis: number;
  remplaces: number;
  rendus_bon: number;
  rendus_defectueux: number;
}

export const materielApi = {
  types: () => api<{ types: TypeMateriel[] }>('/api/materiel/types'),
  creer: (corps: { nom: string; stock_initial: number; description?: string; id_categorie?: number; quantite_par: QuantitePar }) =>
    api<{ message: string }>('/api/materiel/types', { method: 'POST', body: corps }),
  /** Change le stock de départ (réapprovisionnement). */
  definirStock: (id: number, stock_initial: number) =>
    api<{ message: string }>(`/api/materiel/types/${id}/stock`, { method: 'POST', body: { stock_initial } }),
  desactiver: (id: number) => api<{ message: string }>(`/api/materiel/types/${id}/desactiver`, { method: 'POST', body: {} }),
  reactiver: (id: number) => api<{ message: string }>(`/api/materiel/types/${id}/reactiver`, { method: 'POST', body: {} }),
  /** Le QR demande le jeton : on le recupere en blob puis on en fait une adresse locale. */
  qr: async (id: number) => (await apiBlob(`/api/materiel/types/${id}/qr`)).blob,
  bilan: (idType?: number) =>
    api<{ types: BilanType[]; equipes?: BilanEquipe[] }>('/api/materiel/bilan', { query: { id_type: idType } }),
};
