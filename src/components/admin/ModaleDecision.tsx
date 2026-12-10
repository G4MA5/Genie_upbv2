import { DecisionEquipe } from '../../services/suivi';

const TEXTES: Record<DecisionEquipe, { titre: string; effet: string; bouton: string; couleur: string }> = {
  valider: {
    titre: 'Valider l’équipe',
    effet: 'Les badges QR sont créés et envoyés par e-mail aux membres.',
    bouton: 'Valider',
    couleur: 'bg-[#177A4F]',
  },
  refuser: {
    titre: 'Refuser l’équipe',
    effet: 'Les membres reçoivent le motif par e-mail. Le chef d’équipe peut corriger et soumettre à nouveau.',
    bouton: 'Confirmer le refus',
    couleur: 'bg-[#DC2626]',
  },
  attente: {
    titre: 'Mettre en liste d’attente',
    effet: 'Les membres sont prévenus par e-mail. Vous pourrez ensuite valider ou refuser.',
    bouton: 'Mettre en attente',
    couleur: 'bg-[#0E1E4A]',
  },
};

interface Props {
  action: DecisionEquipe;
  equipe: string;
  motif: string;
  alerte?: string | null;
  onMotif: (v: string) => void;
  enCours: boolean;
  onAnnuler: () => void;
  onConfirmer: () => void;
}

/** Confirmation d'une decision sur une equipe (liste et fiche). */
export function ModaleDecision({ action, equipe, motif, alerte, onMotif, enCours, onAnnuler, onConfirmer }: Props) {
  const t = TEXTES[action];
  const incomplet = action === 'refuser' && motif.trim().length < 3;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-[#0A1430]/70 p-4"
      onMouseDown={(e) => e.target === e.currentTarget && !enCours && onAnnuler()}
    >
      <section role="dialog" aria-modal="true" aria-labelledby="decision-titre" className="w-full max-w-md rounded-[24px] bg-white p-6 shadow-2xl">
        <h2 id="decision-titre" className="text-xl font-black text-[#0A1430]">{t.titre}</h2>
        <p className="mt-2 break-words text-sm text-slate-500">
          Équipe : <strong>{equipe}</strong>. {t.effet}
        </p>

        {action === 'valider' && alerte && (
          <p role="alert" className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm font-bold text-amber-800">
            {alerte}
          </p>
        )}

        {action === 'refuser' && (
          <label className="mt-5 block">
            <span className="mb-2 block text-sm font-bold">Motif du refus</span>
            <textarea
              value={motif}
              onChange={(e) => onMotif(e.target.value)}
              rows={4}
              maxLength={500}
              placeholder="Précisez le motif (3 caractères au moins)"
              className="w-full resize-none rounded-xl border border-slate-200 p-4 text-sm outline-none focus:border-[#2F6BF0]"
            />
          </label>
        )}

        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row">
          <button type="button" onClick={onAnnuler} disabled={enCours} className="flex-1 rounded-xl bg-slate-100 px-4 py-3 text-sm font-extrabold disabled:opacity-50">
            Annuler
          </button>
          <button
            type="button"
            onClick={onConfirmer}
            disabled={enCours || incomplet}
            className={`flex-1 rounded-xl px-4 py-3 text-sm font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-50 ${t.couleur}`}
          >
            {enCours ? 'Envoi en cours…' : t.bouton}
          </button>
        </div>
      </section>
    </div>
  );
}
