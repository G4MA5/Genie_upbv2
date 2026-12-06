import { useState } from 'react';
import { Button } from './Button';

export const TAILLE_PAGE = 20;

/** Pagination d'une liste deja chargee. La page revient a 1 quand `cle` (filtres, recherche) change. */
export function usePagination<T>(elements: T[], cle: string, taille = TAILLE_PAGE) {
  const [etat, setEtat] = useState({ cle, page: 1 });
  if (etat.cle !== cle) setEtat({ cle, page: 1 });
  const pages = Math.max(1, Math.ceil(elements.length / taille));
  const page = Math.min(etat.cle === cle ? etat.page : 1, pages);
  return {
    page,
    pages,
    visibles: elements.slice((page - 1) * taille, page * taille),
    allerPage: (p: number) => setEtat({ cle, page: p }),
  };
}

export function Pagination({ page, pages, onPage }: { page: number; pages: number; onPage: (p: number) => void }) {
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-center gap-3 py-4 text-sm font-bold">
      <Button type="button" variant="ghost" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>Précédent</Button>
      <span>{page} / {pages}</span>
      <Button type="button" variant="ghost" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>Suivant</Button>
    </div>
  );
}
