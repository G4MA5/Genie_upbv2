import { useState } from 'react';
import { api as apiEquipes } from '../lib/api';
import { invaliderCache, useRessource } from './cache';
import { messageBackend, useDroits } from './droits';
import { LIBELLES_ROLES } from './personnel';
import { DecisionEquipe, EquipeSuivie, suiviApi } from './suivi';

// Donnees reelles partagees par les ecrans d'administration.

export const PAS_DISPONIBLE = "Cette donnée n'est pas encore disponible.";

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

const MESSAGE_DECISION: Record<DecisionEquipe, string> = {
  valider: 'validée',
  refuser: 'refusée',
  attente: 'mise en liste d’attente',
};

/** Valider, refuser, mettre en attente. Le droit affiche ici est recontrole par le serveur. */
export function useDecisionEquipe(recharger: () => void) {
  const { droits } = useDroits();
  const [enCours, setEnCours] = useState(false);

  const peutDecider = (idCategorie: number) =>
    !!droits?.equipes_modifier &&
    (droits.categories_modifiables === null || droits.categories_modifiables.includes(idCategorie));

  /** Renvoie le message a afficher ; ne leve pas. */
  const decider = async (equipe: { id: number; nom: string }, action: DecisionEquipe, motif?: string) => {
    setEnCours(true);
    try {
      const r = await suiviApi.decider(equipe.id, action, motif);
      const badges = r.badges !== undefined ? ` Les badges (${r.badges}) partent par e-mail dans les prochaines minutes.` : '';
      return { ok: true, message: `Équipe ${equipe.nom} ${MESSAGE_DECISION[action]}.${badges}` };
    } catch (e) {
      return { ok: false, message: messageBackend(e as Error) };
    } finally {
      invaliderCache('suivi');
      recharger();
      setEnCours(false);
    }
  };

  return { peutDecider, decider, enCours };
}

/** Avertissement quand valider depasse le nombre de places de la categorie. N'empeche rien. */
export function useAlerteQuota() {
  const categories = useSuivi().donnees?.categories ?? [];
  const concours = useReferentiel().donnees?.concours ?? [];
  return (idCategorie: number): string | null => {
    const c = categories.find((x) => x.id === idCategorie);
    if (!c) return null;
    const places = concours.find((x) => libelleCategorie(x.categorie) === libelleCategorie(c.titre))?.max_equipes;
    if (places == null || c.validee < places) return null;
    return `Attention : ${c.validee} équipes sont déjà validées en ${libelleCategorie(c.titre)}, pour ${places} places.`;
  };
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
