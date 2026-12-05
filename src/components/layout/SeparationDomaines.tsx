import React, { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { redirectionDomaine } from '../../lib/domaines';

/** Renvoie chaque page sur le bon domaine ; rien n'est affiche pendant le renvoi. */
export const SeparationDomaines: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { pathname, search, hash } = useLocation();
  const cible = redirectionDomaine(window.location.hostname, pathname, search + hash);

  useEffect(() => {
    if (cible) window.location.replace(cible);
  }, [cible]);

  return cible ? null : <>{children}</>;
};
