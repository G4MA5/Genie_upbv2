import React, { useEffect, useState } from 'react';
import EnteteResponsable from './EnteteResponsable';

type Props = {
  titre: string;
  placeholder?: string;
  /** Appele (apres une courte pause) avec la recherche saisie ; sans lui, pas de barre de recherche. */
  onRecherche?: (valeur: string) => void;
  actions?: React.ReactNode;
  children: React.ReactNode;
};

/** Cadre commun des pages d'administration : meme mise en page que la page Personnel. */
export default function CadreAdmin({ titre, placeholder = 'Rechercher...', onRecherche, actions, children }: Props) {
  const [saisie, setSaisie] = useState('');
  useEffect(() => {
    if (!onRecherche) return;
    const t = window.setTimeout(() => onRecherche(saisie), 350);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saisie]);

  return (
    <div className="min-h-full bg-white px-4 pb-12 pt-5 font-sans text-[#0E1E4A] sm:px-7 lg:px-[38px] lg:pt-[31px]">
      <EnteteResponsable recherche={saisie} onRecherche={setSaisie} placeholder={placeholder} />
      <main className="mx-auto mt-[58px] w-full max-w-[1550px] lg:mt-[62px]">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h1 className="text-[32px] font-black leading-[1.16] tracking-[-0.035em] text-[#0E1E4A] sm:text-[40px] lg:text-[46px]">{titre}</h1>
          {actions}
        </div>
        {children}
      </main>
    </div>
  );
}
