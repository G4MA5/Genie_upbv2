import React from 'react';

/** Etats communs des ecrans relies a l'API : chargement et erreur (avec bouton reessayer). */
export const Chargement: React.FC<{ texte?: string }> = ({ texte = 'Chargement...' }) => (
  <div className="py-10 text-center text-sm font-semibold text-slate-500">{texte}</div>
);

export const Erreur: React.FC<{ message: string; onRetry?: () => void }> = ({ message, onRetry }) => (
  <div className="p-4 rounded-xl bg-[#FBE6E3] text-[#B4281F] text-sm font-semibold flex items-center justify-between gap-3">
    <span>{message}</span>
    {onRetry && (
      <button type="button" onClick={onRetry} className="shrink-0 underline font-extrabold">
        Réessayer
      </button>
    )}
  </div>
);

export const Succes: React.FC<{ message: string }> = ({ message }) => (
  <div className="p-4 rounded-xl bg-[#DFF2E7] text-[#17744B] text-sm font-semibold">{message}</div>
);

export function formaterDate(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
}
