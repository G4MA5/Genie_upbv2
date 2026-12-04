import { api as apiEquipes } from '../lib/api';
import { useRessource } from './cache';
import { useDroits } from './droits';
import { LIBELLES_ROLES } from './personnel';
import { EquipeSuivie, suiviApi } from './suivi';

// Donnees reelles partagees par les ecrans d'administration.

export const PAS_DISPONIBLE = "Cette donnée n'est pas encore disponible.";
export const DECISION_INDISPONIBLE =
  "La validation et le refus ne sont pas encore disponibles depuis le site : rien n'a été enregistré.";

/** Dates et concours publics (service des inscriptions). */
export function useReferentiel() {
  return useRessource('referentiel', () => apiEquipes.referentiel(), 5 * 60_000);
}

/** Toutes les equipes visibles par la personne connectee, completees des tailles du concours. */
export function useSuivi() {
  const { droits } = useDroits();
  const suivi = useRessource(droits?.equipes_suivre ? 'suivi' : null, () => suiviApi.equipes());
  const referentiel = useReferentiel().donnees;

  const equipes: EquipeSuivie[] = (suivi.donnees?.equipes ?? []).map((e) => {
    const concours = referentiel?.concours.find((c) => c.id === e.concours.id);
    return {
      ...e,
      min_membres: e.min_membres ?? concours?.min_membres ?? null,
      max_membres: e.max_membres ?? concours?.max_membres ?? null,
    };
  });

  return { ...suivi, equipes, autorise: droits?.equipes_suivre ?? false };
}

/** Nom, initiales et role de la personne connectee (carte de profil des en-tetes). */
export function useProfil() {
  const { moi } = useDroits();
  const nom = moi ? `${moi.personne.prenom ?? ''} ${moi.personne.nom ?? ''}`.trim() : '';
  const role = moi?.droits.roles?.[0]?.role;
  return {
    nom: nom || 'Mon compte',
    initiales: initiales(nom) || '–',
    role: role ? (LIBELLES_ROLES[role] ?? role) : 'Personnel',
  };
}

export function initiales(nom: string): string {
  return nom
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((m) => m[0].toLocaleUpperCase('fr'))
    .join('');
}

/** « ECONOMIE » -> « Économie ». Un titre inconnu est affiche tel quel. */
export function libelleCategorie(titre: string): string {
  const cle = titre.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
  const connus: Record<string, string> = {
    technologie: 'Technologie',
    innovation: 'Innovation',
    economie: 'Économie',
    droit: 'Droit',
  };
  return connus[cle] ?? titre;
}

export function chefDe(e: EquipeSuivie) {
  return e.membres.find((m) => m.est_chef) ?? null;
}

export function dateCourte(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : d.toLocaleDateString('fr-FR');
}

export function dateLongue(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}
