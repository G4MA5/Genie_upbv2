import { useCallback, useEffect, useRef, useState } from 'react';
import { jeton } from './api';

// Cache en memoire (jamais ecrit sur le disque) : une page deja vue se reaffiche
// immediatement, puis se met a jour en arriere-plan. Lie au jeton de la session.

interface Entree {
  session: string | null;
  donnees?: unknown;
  recuLe: number;
  enCours?: Promise<unknown>;
}

const memoire = new Map<string, Entree>();

/**
 * Identite de la session, stable quand le jeton est renouvele : sinon chaque
 * renouvellement (toutes les heures) viderait le cache et refaire toutes les requetes.
 * Jeton Supabase : `sub` ; jeton benevole : `corps.signature` avec `id` dans le corps.
 */
function identiteSession(): string | null {
  const t = jeton.lire();
  if (!t) return null;
  try {
    const partie = t.split('.')[t.split('.').length === 3 ? 1 : 0];
    const base64 = partie.replace(/-/g, '+').replace(/_/g, '/');
    const corps = JSON.parse(atob(base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')));
    const id = corps.sub ?? corps.id;
    if (id !== undefined && id !== null) return `${t.split('.').length === 3 ? 'a' : 's'}:${id}`;
  } catch {
    /* jeton illisible : on retombe sur le jeton lui-meme */
  }
  return t;
}

/** Oublie tout (deconnexion) : les donnees d'une personne ne restent pas en memoire pour la suivante. */
export function viderCache() {
  memoire.clear();
}

function entree(cle: string): Entree {
  const session = identiteSession();
  let e = memoire.get(cle);
  if (!e || e.session !== session) {
    e = { session, recuLe: 0 };
    memoire.set(cle, e);
  }
  return e;
}

function demander<T>(cle: string, charger: () => Promise<T>): Promise<T> {
  const e = entree(cle);
  if (!e.enCours) {
    e.enCours = charger()
      .then((d) => {
        e.donnees = d;
        e.recuLe = Date.now();
        return d;
      })
      .finally(() => {
        e.enCours = undefined;
      });
  }
  return e.enCours as Promise<T>;
}

/** Marque comme perimees toutes les donnees dont la cle commence par `prefixe` (apres une modification). */
export function invaliderCache(...prefixes: string[]) {
  for (const [cle, e] of memoire) if (prefixes.some((p) => cle.startsWith(p))) e.recuLe = 0;
}

/**
 * Familles de donnees qui dependent les unes des autres : une modification d'un
 * cote rend l'autre perimee. Une seule table, pour ne rien oublier d'une page a l'autre.
 *  - personnes : une demande acceptee cree un role, un badge et une mise a disposition ;
 *    un role de personnel change la liste des formateurs ; un badge change la fiche.
 *  - postes    : une mise a disposition (scanner) ou un poste change les plannings et les scanners.
 *  - formations : une seance change le planning des formations, la liste des postes de presence
 *    et l'espace du formateur.
 */
export const FAMILLES = {
  personnes: ['personnel:', 'benevoles:', 'dispositions:', 'badges:', 'scanners:', 'formateurs', 'suivi'],
  postes: ['scanners:', 'plages:', 'dispositions:', 'benevole:planning', 'benevole:stats', 'benevole:poste'],
  formations: ['formations', 'assiduite:', 'planning:', 'mes-seances', 'seances:'],
  materiel: ['materiel'],
} as const;

/** Invalide une ou plusieurs familles (voir FAMILLES). */
export function invaliderFamille(...familles: (keyof typeof FAMILLES)[]) {
  invaliderCache(...familles.flatMap((f) => FAMILLES[f]));
}

/**
 * Donnees d'une requete, partagees entre les ecrans. `cle` null : rien n'est demande.
 * `chargement` n'est vrai que s'il n'y a encore rien a afficher.
 */
export function useRessource<T>(cle: string | null, charger: () => Promise<T>, fraicheur = 30_000) {
  const [donnees, setDonnees] = useState<T | null>(() => (cle ? ((entree(cle).donnees as T) ?? null) : null));
  const [erreur, setErreur] = useState<unknown>(null);
  const [essai, setEssai] = useState(0);
  const chargeur = useRef(charger);
  chargeur.current = charger;

  useEffect(() => {
    if (!cle) {
      setDonnees(null);
      return;
    }
    let actif = true;
    const e = entree(cle);
    setDonnees((e.donnees as T) ?? null);
    setErreur(null);
    if (e.donnees === undefined || Date.now() - e.recuLe > fraicheur) {
      demander(cle, () => chargeur.current())
        .then((d) => actif && setDonnees(d))
        .catch((err) => actif && setErreur(err));
    }
    return () => {
      actif = false;
    };
  }, [cle, essai, fraicheur]);

  const recharger = useCallback(() => {
    if (cle) entree(cle).recuLe = 0;
    setEssai((n) => n + 1);
  }, [cle]);

  return { donnees, erreur, chargement: !!cle && donnees === null && !erreur, recharger };
}
