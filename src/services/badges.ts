import { api, apiBlob, BADGES_URL } from './api';

export const TYPES_BADGE = ['invite', 'jure', 'encadreur', 'formateur', 'organisateur', 'partenaire', 'benevole'] as const;

export interface LigneBadge {
  id: number;
  type: string;
  actif: boolean;
  cree_le: string;
  desactive_le: string | null;
  personne: { id: number; nom?: string; prenom?: string; email?: string };
}

const base = { base: BADGES_URL };

export const badgesApi = {
  lister: (q: { type?: string; actif?: boolean; q?: string; page?: number; limite?: number }) =>
    api<{ total: number; page: number; limite: number; badges: LigneBadge[] }>('/api/badges', { ...base, query: q }),
  /** Image PNG renvoyee en URL d'objet (a liberer avec URL.revokeObjectURL). */
  imageMoi: async () => URL.createObjectURL((await apiBlob('/api/badges/moi', base)).blob),
  imageBadge: async (id: number) => URL.createObjectURL((await apiBlob(`/api/badges/${id}/image`, base)).blob),
  telecharger: async (q: { format: 'zip' | 'pdf'; par_page?: 6 | 12; type?: string; actif?: boolean; q?: string }) => {
    const { blob, headers } = await apiBlob('/api/badges/telecharger', { ...base, query: q });
    return { blob, ignores: Number(headers.get('X-Badges-Ignores') ?? 0) };
  },
  desactiver: (id: number, motif: string) =>
    api<{ message?: string }>(`/api/badges/${id}/desactiver`, { ...base, method: 'POST', body: { motif } }),
  reemettre: (idUser: number, type?: string) =>
    api<{ message: string; email_envoye: boolean }>('/api/badges/reemettre', {
      ...base, method: 'POST', body: type ? { id_user: idUser, type } : { id_user: idUser },
    }),
};
