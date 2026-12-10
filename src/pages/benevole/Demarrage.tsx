import React, { useEffect, useState } from 'react';
import { mascotte } from './ecrans/commun';

let dejaMontre = false;

/** Écran de démarrage : mascotte et barre, une seule fois par ouverture de l'application. */
export default function Demarrage() {
  const [etat, setEtat] = useState<'visible' | 'sortie' | 'fini'>(dejaMontre ? 'fini' : 'visible');
  useEffect(() => {
    if (dejaMontre) return;
    const a = setTimeout(() => setEtat('sortie'), 2500);
    const b = setTimeout(() => {
      dejaMontre = true;
      setEtat('fini');
    }, 2950);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, []);
  if (etat === 'fini') return null;
  return (
    <div className={`bnv-splash ${etat === 'sortie' ? 'ready' : ''}`} role="status" aria-label="Chargement de GÉNIE UPB">
      <img className="bnv-splash-robot" src={mascotte} alt="" />
      <div className="bnv-splash-title">GÉNIE UPB</div>
      <div className="bnv-splash-track" />
    </div>
  );
}
