import React from 'react';
import { useOutletContext } from 'react-router-dom';
import { Mail, Menu, Search } from 'lucide-react';
import { useProfil } from '../../services/donneesAdmin';

type Props = {
  recherche: string;
  onRecherche: (valeur: string) => void;
  placeholder: string;
};

/** Barre superieure des ecrans responsable : meme presentation que les pages existantes. */
export default function EnteteResponsable({ recherche, onRecherche, placeholder }: Props) {
  const ctx = useOutletContext<{ openAdminMenu?: () => void } | undefined>();
  const profil = useProfil();

  return (
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <button
          type="button"
          onClick={() => ctx?.openAdminMenu?.()}
          aria-label="Ouvrir la navigation"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F5F6FA] lg:hidden"
        >
          <Menu size={21} />
        </button>

        <label className="flex h-[57px] w-full max-w-[450px] items-center gap-3 rounded-full bg-[#F5F6FA] px-[22px]">
          <span className="sr-only">{placeholder}</span>
          <input
            type="search"
            value={recherche}
            onChange={(e) => onRecherche(e.target.value)}
            placeholder={placeholder}
            className="min-w-0 flex-1 bg-transparent text-[15px] font-medium text-[#0E1E4A] outline-none placeholder:text-[#8993AE]"
          />
          <Search size={17} className="shrink-0 text-[#8993AE]" />
        </label>
      </div>

      <div className="flex items-center gap-[15px]">
        <div aria-label="Messagerie" className="relative flex h-[52px] w-[52px] items-center justify-center rounded-full bg-[#F6F7FB]">
          <Mail size={20} strokeWidth={2.5} />
        </div>

        <div className="flex items-center gap-3 rounded-[22px] bg-white px-[9px] py-[8px] shadow-[0_12px_35px_rgba(18,38,81,0.08)]">
          <div className="flex h-[47px] w-[47px] shrink-0 items-center justify-center rounded-full bg-[#E0E9FF] font-mono text-[17px] font-bold text-[#2457D5]">
            {profil.initiales}
          </div>
          <div className="hidden pr-[8px] sm:block">
            <p className="text-[17px] font-extrabold leading-tight text-[#0A1430]">{profil.nom}</p>
            <p className="mt-1 text-[12px] text-[#8290AF]">{profil.role}</p>
          </div>
        </div>
      </div>
    </header>
  );
}
