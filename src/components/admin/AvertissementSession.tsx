import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ApiError, jeton, messageErreur, renouvelerSession } from '../../services/api';
import { deconnecter } from '../../services/droits';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';

/** La fenetre s'ouvre quand il reste ce nombre de secondes avant la fin de la session. */
const SEUIL_SECONDES = 120;

function minutesSecondes(total: number): string {
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/**
 * Previent le personnel que sa session va se terminer et lui demande s'il veut rester connecte.
 * Ne fait rien pour les autres sessions (candidats, benevoles) : seule une session renouvelable
 * (jeton de renouvellement garde a la connexion) est surveillee.
 */
export default function AvertissementSession() {
  const navigate = useNavigate();
  const [reste, setReste] = useState<number | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const retourConnexion = useCallback(
    (expiree: boolean) => {
      const versScan = window.location.pathname.startsWith('/scan');
      const parametres = [expiree ? 'expiree=1' : '', versScan ? 'suite=/scan' : ''].filter(Boolean).join('&');
      deconnecter();
      setReste(null);
      setErreur(null);
      navigate(`/admin/connexion${parametres ? `?${parametres}` : ''}`, { replace: true });
    },
    [navigate]
  );

  useEffect(() => {
    const verifier = () => {
      const fin = jeton.expiration();
      if (!fin || !jeton.lire()) {
        setReste(null);
        return;
      }
      const secondes = Math.round((fin - Date.now()) / 1000);
      if (secondes <= 0) {
        retourConnexion(true);
        return;
      }
      setReste(secondes <= SEUIL_SECONDES ? secondes : null);
    };
    verifier();
    const minuteur = window.setInterval(verifier, 1000);
    document.addEventListener('visibilitychange', verifier);
    return () => {
      window.clearInterval(minuteur);
      document.removeEventListener('visibilitychange', verifier);
    };
  }, [retourConnexion]);

  const rester = async () => {
    setEnCours(true);
    setErreur(null);
    try {
      if (!(await renouvelerSession())) retourConnexion(true);
      else setReste(null);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) retourConnexion(true);
      else setErreur(messageErreur(e));
    } finally {
      setEnCours(false);
    }
  };

  if (reste === null) return null;

  return (
    <Modal isOpen onClose={rester} title="Votre session va expirer">
      <div className="space-y-4">
        <p>
          Pour votre sécurité, votre session se termine dans <b>{minutesSecondes(reste)}</b>. Voulez-vous rester connecté ?
        </p>
        {erreur && <p className="font-semibold text-[#B4281F]">{erreur}</p>}
        <div className="flex gap-2">
          <Button type="button" variant="ghost" fullWidth disabled={enCours} onClick={() => retourConnexion(false)}>
            Me déconnecter
          </Button>
          <Button type="button" fullWidth disabled={enCours} onClick={rester}>
            {enCours ? 'En cours...' : 'Rester connecté'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
