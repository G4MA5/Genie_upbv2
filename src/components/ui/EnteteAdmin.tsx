import React from 'react';
import { Menu } from 'lucide-react';
import { useOutletContext } from 'react-router-dom';

/** En-tete des ecrans d'administration reliés a l'API (bouton de menu sur mobile). */
export const EnteteAdmin: React.FC<{ titre: string; sous?: string; actions?: React.ReactNode }> = ({
  titre,
  sous,
  actions,
}) => {
  const ctx = useOutletContext<{ openAdminMenu?: () => void } | undefined>();
  return (
    <div className="flex items-start justify-between gap-3 mb-5">
      <div className="flex items-start gap-3">
        <button
          type="button"
          aria-label="Ouvrir la navigation"
          onClick={() => ctx?.openAdminMenu?.()}
          className="lg:hidden mt-1 p-2 rounded-xl bg-[#F1F4FA] text-[#0A1430]"
        >
          <Menu size={20} />
        </button>
        <div>
          <h1 className="text-[26px] font-extrabold text-[#0A1430] leading-tight">{titre}</h1>
          {sous && <p className="text-sm text-slate-500 mt-0.5">{sous}</p>}
        </div>
      </div>
      {actions}
    </div>
  );
};

export const AccesReserve: React.FC = () => (
  <div className="p-6 rounded-2xl bg-[#FBE6E3] text-[#B4281F] font-bold text-sm">Accès réservé.</div>
);
