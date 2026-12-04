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

function entree(cle: string): Entree {
  const session = jeton.lire();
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
