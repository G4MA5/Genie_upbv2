import { useRessource } from './cache';
import { libelleCategorie } from './donneesAdmin';
import { suiviApi } from './suivi';

/** Categories (identifiant et titre) fournies par le suivi des equipes ; null tant qu'elles ne sont pas connues. */
export function useCategories(actif: boolean) {
  const suivi = useRessource(actif ? 'suivi' : null, () => suiviApi.equipes());
  const liste = suivi.donnees?.categories ?? null;
  const titre = (id: number | null | undefined) => {
    if (id == null) return '';
    const c = liste?.find((x) => x.id === id);
    return c ? libelleCategorie(c.titre) : `catégorie ${id}`;
  };
  return { categories: liste, titre };
}
