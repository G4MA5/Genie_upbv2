import { useCallback, useEffect, useState } from 'react';
import { api, ApiError, jeton } from './api';
import { viderCache } from './cache';

export interface Droits {
  roles: { role: string; id_categorie: number | null; commission: string | null; peut_modifier: boolean }[];
  comite_technique: boolean;
  pco: boolean;
  resp_logistique: boolean;
  personnel_creer: boolean;
  /** Consulter la page Personnel. */
  personnel_gerer: boolean;
  /** Creer, desactiver et reactiver du personnel. */
  personnel_modifier: boolean;
  /** Designer qui peut modifier dans les comites. */
  attribuer_modification: boolean;
  creer_comite_technique: boolean;
  badges_voir_tous: boolean;
  badges_voir_benevoles: boolean;
  badges_telecharger: boolean;
  badges_desactiver: boolean;
  badges_reemettre: boolean;
  benevoles_voir_demandes: boolean;
  benevoles_decider: boolean;
  benevoles_voir: boolean;
  benevoles_repartir: boolean;
  scan_postes_voir: boolean;
  scan_postes_gerer: boolean;
  formations_voir: boolean;
  formations_creer: boolean;
  materiel_voir: boolean;
  materiel_gerer: boolean;
  equipes_suivre: boolean;
  affluence_voir: boolean;
  hebergement_voir: boolean;
  formations_presences: boolean;
  presences_voir: boolean;
  /** null = toutes les categories. */
  categories_suivies: number[] | null;
  equipes_modifier: boolean;
  /** null = toutes les categories. */
  categories_modifiables: number[] | null;
}

export interface Moi {
  personne: { id: number; nom: string; prenom: string; email: string };
  droits: Droits;
}

let cache: Moi | null = null;
let enCours: Promise<Moi> | null = null;

/**
 * GET /api/droits : qui suis-je et que puis-je faire (confort d'affichage uniquement).
 * Ne redirige jamais : c'est la garde des pages protegees qui decide quoi faire d'un 401.
 */
export function chargerMoi(force = false): Promise<Moi> {
  if (force) {
    cache = null;
    enCours = null;
  }
  if (cache) return Promise.resolve(cache);
  if (enCours) return enCours;
  const demande: Promise<Moi> = api<Moi>('/api/droits', { public: true })
    .then((r) => {
      const moi = { personne: r.personne, droits: r.droits };
      if (enCours === demande) cache = moi;
      return moi;
    })
    .catch((e) => {
      if (e instanceof ApiError && e.status === 401) deconnecter();
      throw e;
    })
    .finally(() => {
      if (enCours === demande) enCours = null;
    });
  enCours = demande;
  return demande;
}

export function deconnecter() {
  viderCache();
  cache = null;
  enCours = null;
  jeton.ecrire(null);
}

/** Premiere page d'administration autorisee, ou null s'il n'y en a aucune. */
export function premierePageAutorisee(d: Droits): string | null {
  if (d.personnel_gerer) return '/admin/personnel';
  if (d.equipes_suivre) return '/admin/equipes';
  if (d.badges_voir_benevoles) return '/admin/badges';
  if (d.benevoles_voir_demandes) return '/admin/candidatures';
  if (d.benevoles_voir) return '/admin/benevoles';
  if (d.scan_postes_voir) return '/admin/postes-scan';
  if (d.materiel_voir) return '/admin/materiel';
  // Comites en consultation : le tableau de bord (personnes sur le site)
  if (d.affluence_voir) return '/admin/dashboard';
  if (d.formations_voir) return '/admin/formations';
  return null;
}

/** Champ `message` renvoye par le backend, tel quel. */
export function messageBackend(err: unknown): string {
  return err instanceof ApiError ? err.message : 'Une erreur est survenue. Veuillez réessayer.';
}

/** Droits de la personne connectee. `droits` vaut null si non connecte ou pas encore charges. */
export function useDroits() {
  const [moi, setMoi] = useState<Moi | null>(cache);
  const [chargement, setChargement] = useState(!cache && !!jeton.lire());
  const [erreur, setErreur] = useState<unknown>(null);
  const [essai, setEssai] = useState(0);

  useEffect(() => {
    if (!jeton.lire()) {
      setMoi(null);
      setChargement(false);
      return;
    }
    let actif = true;
    setErreur(null);
    if (!cache) setChargement(true);
    chargerMoi()
      .then((m) => actif && setMoi(m))
      .catch((e) => actif && setErreur(e))
      .finally(() => actif && setChargement(false));
    return () => {
      actif = false;
    };
  }, [essai]);

  const reessayer = useCallback(() => setEssai((n) => n + 1), []);

  return { moi, droits: moi?.droits ?? null, chargement, erreur, reessayer };
}
