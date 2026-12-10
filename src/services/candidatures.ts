import { useRessource } from './cache';
import { benevolesApi } from './benevoles';

/** Vrai seulement quand le serveur dit que les candidatures sont ouvertes : le bouton
    « Devenir benevole » reste cache tant qu'on ne le sait pas. */
export function useCandidaturesOuvertes(): boolean {
  const { donnees } = useRessource('candidatures', () => benevolesApi.candidatures(), 60_000);
  return donnees?.candidatures.ouvertes === true;
}
