import { useState } from 'react';
import { Download } from 'lucide-react';
import { messageBackend } from '../../services/droits';
import { suiviApi } from '../../services/suivi';
import { useRessource } from '../../services/cache';
import { dateLongue } from '../../services/donneesAdmin';
import { Chargement, Erreur } from '../ui/EtatRequete';

const taille = (octets: number | null) =>
  octets == null ? '' : octets < 1024 * 1024 ? `${Math.max(1, Math.round(octets / 1024))} Ko` : `${(octets / 1024 / 1024).toFixed(1).replace('.', ',')} Mo`;

/** Documents de projet déposés par une équipe, avec téléchargement. */
export default function DocumentsEquipe({ idEquipe }: { idEquipe: number }) {
  const liste = useRessource(`documents:${idEquipe}`, () => suiviApi.documents(idEquipe));
  const [enCours, setEnCours] = useState<number | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const telecharger = async (idDocument: number) => {
    setEnCours(idDocument);
    setErreur(null);
    try {
      // Le lien force le téléchargement : la page reste affichée.
      window.location.assign((await suiviApi.lienDocument(idEquipe, idDocument)).url);
    } catch (e) {
      setErreur(messageBackend(e));
    } finally {
      setEnCours(null);
    }
  };

  if (liste.erreur) return <Erreur message={messageBackend(liste.erreur)} onRetry={liste.recharger} />;
  if (!liste.donnees) return <Chargement />;
  if (liste.donnees.documents.length === 0) return <p>Aucun document déposé.</p>;

  return (
    <div className="space-y-2">
      {liste.donnees.documents.map((d) => (
        <div key={d.id} className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="break-all font-bold text-[#0E1E4A]">{d.nom}</p>
            <p className="text-[12px]">{[taille(d.taille), d.date ? `déposé le ${dateLongue(d.date)}` : ''].filter(Boolean).join(' · ')}</p>
          </div>
          <button
            type="button"
            disabled={enCours === d.id}
            onClick={() => telecharger(d.id)}
            className="inline-flex items-center gap-2 rounded-full bg-[#0E1E4A] px-4 py-2 text-[13px] font-extrabold text-white disabled:opacity-60"
          >
            <Download size={15} />
            {enCours === d.id ? 'Préparation...' : 'Télécharger'}
          </button>
        </div>
      ))}
      {erreur && <Erreur message={erreur} />}
    </div>
  );
}
