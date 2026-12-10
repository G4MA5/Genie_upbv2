import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, X } from 'lucide-react';
import { messageBackend } from '../../services/droits';

export interface PersonneChoisie {
  id: number;
  nom: string;
  detail?: string;
}

type Props = {
  label: string;
  /** Plusieurs personnes à la fois, avec « Tout sélectionner ». */
  multiple?: boolean;
  /** Recherche par nom : appelée à la saisie (et une fois au départ avec une saisie vide). */
  chercher: (q: string) => Promise<PersonneChoisie[]>;
  valeur: PersonneChoisie[];
  onChange: (v: PersonneChoisie[]) => void;
  placeholder?: string;
  /** Appelée si la recherche échoue (le parent peut proposer autre chose). */
  onErreur?: (e: unknown) => void;
};

/** Choix d'une ou plusieurs personnes par recherche sur le nom : l'identifiant reste caché. */
export default function ChoixPersonnes({ label, multiple, chercher, valeur, onChange, placeholder = 'Rechercher par nom...', onErreur }: Props) {
  const [saisie, setSaisie] = useState('');
  const [resultats, setResultats] = useState<PersonneChoisie[]>([]);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);
  const fonction = useRef(chercher);
  fonction.current = chercher;
  const rappel = useRef(onErreur);
  rappel.current = onErreur;

  useEffect(() => {
    let actif = true;
    setChargement(true);
    const t = window.setTimeout(async () => {
      try {
        const r = await fonction.current(saisie.trim());
        if (!actif) return;
        setResultats(r);
        setErreur(null);
      } catch (e) {
        if (!actif) return;
        setErreur(messageBackend(e));
        rappel.current?.(e);
      } finally {
        if (actif) setChargement(false);
      }
    }, saisie ? 300 : 0);
    return () => {
      actif = false;
      window.clearTimeout(t);
    };
  }, [saisie]);

  const choisi = (id: number) => valeur.some((v) => v.id === id);
  const basculer = (p: PersonneChoisie) => {
    if (!multiple) return onChange(choisi(p.id) ? [] : [p]);
    onChange(choisi(p.id) ? valeur.filter((v) => v.id !== p.id) : [...valeur, p]);
  };
  const toutChoisir = () => {
    const tous = resultats.every((r) => choisi(r.id));
    onChange(tous ? valeur.filter((v) => !resultats.some((r) => r.id === v.id)) : [...valeur, ...resultats.filter((r) => !choisi(r.id))]);
  };

  const [ouvert, setOuvert] = useState(false);
  const conteneur = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ouvert) return;
    const dehors = (e: MouseEvent) => {
      if (conteneur.current && !conteneur.current.contains(e.target as Node)) setOuvert(false);
    };
    document.addEventListener('mousedown', dehors);
    return () => document.removeEventListener('mousedown', dehors);
  }, [ouvert]);

  const choisir = (p: PersonneChoisie) => {
    basculer(p);
    if (!multiple) setOuvert(false);
  };

  return (
    <div className="w-full text-left" ref={conteneur}>
      <label className="block text-xs font-bold text-[#0A1430] uppercase tracking-wider mb-1.5">{label}</label>
      {valeur.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {valeur.map((v) => (
            <span key={v.id} className="inline-flex items-center gap-1 rounded-full bg-[#E0E9FF] px-3 py-1 text-xs font-bold text-[#2457D5]">
              {v.nom}
              <button type="button" aria-label={`Retirer ${v.nom}`} onClick={() => onChange(valeur.filter((x) => x.id !== v.id))} className="cursor-pointer">
                <X size={13} />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="relative">
        <button
          type="button"
          onClick={() => setOuvert((o) => !o)}
          aria-haspopup="listbox"
          aria-expanded={ouvert}
          className={`flex w-full items-center justify-between rounded-xl border bg-white px-4 py-3 text-left text-sm text-[#0A1430] focus:outline-none focus:ring-2 focus:ring-[#E8742A] cursor-pointer ${ouvert ? 'border-[#E8742A]' : 'border-slate-200'}`}
        >
          <span className={valeur.length ? 'font-semibold' : 'text-slate-400'}>
            {multiple ? (valeur.length ? 'Ajouter une autre personne' : 'Choisir des personnes') : valeur.length ? 'Changer' : 'Choisir une personne'}
          </span>
          <ChevronDown size={18} className={`text-slate-400 transition-transform ${ouvert ? 'rotate-180' : ''}`} />
        </button>

        {ouvert && (
          <div className="absolute left-0 right-0 z-30 mt-1 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_12px_30px_rgba(10,20,48,0.15)]">
            <div className="border-b border-slate-100 p-2">
              <input
                type="search"
                autoFocus
                value={saisie}
                onChange={(e) => setSaisie(e.target.value)}
                placeholder={placeholder}
                className="w-full rounded-lg bg-[#F6F7FA] px-3 py-2 text-sm text-[#0A1430] outline-none"
              />
            </div>
            <div role="listbox" className="max-h-56 overflow-y-auto">
              {multiple && resultats.length > 1 && (
                <button type="button" onClick={toutChoisir} className="w-full border-b border-slate-100 px-4 py-2 text-left text-xs font-black uppercase tracking-wide text-[#2457D5] hover:bg-[#F6F7FA] cursor-pointer">
                  {resultats.every((r) => choisi(r.id)) ? 'Tout désélectionner' : 'Tout ajouter'} ({resultats.length})
                </button>
              )}
              {chargement && <p className="px-4 py-3 text-xs text-slate-400">Recherche...</p>}
              {!chargement && erreur && <p className="px-4 py-3 text-xs font-semibold text-[#B4281F]">{erreur}</p>}
              {!chargement && !erreur && resultats.length === 0 && <p className="px-4 py-3 text-xs text-slate-400">Aucun résultat.</p>}
              {!chargement &&
                resultats.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    role="option"
                    aria-selected={choisi(p.id)}
                    onClick={() => choisir(p)}
                    className={`flex w-full items-center gap-3 border-b border-slate-50 px-4 py-2.5 text-left text-sm hover:bg-[#F6F7FA] cursor-pointer ${choisi(p.id) ? 'bg-[#EEF3FF]' : ''}`}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block font-bold text-[#0A1430]">{p.nom}</span>
                      {p.detail && <span className="block text-xs text-slate-400">{p.detail}</span>}
                    </span>
                    {choisi(p.id) && <Check size={16} className="shrink-0 text-[#2457D5]" />}
                  </button>
                ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
