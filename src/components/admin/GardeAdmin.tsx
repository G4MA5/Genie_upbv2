import React from 'react';
import { Navigate } from 'react-router-dom';
import { ApiError, jeton, MDP_A_CHANGER, PAGE_MOT_DE_PASSE } from '../../services/api';
import { messageBackend, premierePageAutorisee, useDroits } from '../../services/droits';
import { AccesReserve, EnteteAdmin } from '../ui/EnteteAdmin';
import { Chargement, Erreur } from '../ui/EtatRequete';

type Props = {
  /** Sans droit precise : il suffit d'avoir acces a au moins un ecran d'administration. */
  droit?:
    | 'personnel_gerer'
    | 'badges_voir_benevoles'
    | 'equipes_suivre'
    | 'benevoles_voir_demandes'
    | 'benevoles_voir'
    | 'scan_postes_voir'
    | 'materiel_voir'
    | 'formations_voir'
    | 'hebergement_voir';
  children: React.ReactNode;
};

/** Page refusee : l'en-tete garde le bouton de menu accessible sur mobile. */
export const PageReservee: React.FC = () => (
  <div className="p-5 lg:p-8 font-['Nunito',sans-serif]">
    <EnteteAdmin titre="Administration" />
    <AccesReserve />
  </div>
);

/**
 * Garde des pages d'administration reliees a l'API (confort d'affichage : le serveur
 * recontrole chaque droit). Sans jeton ou sur 401 : connexion du personnel.
 * Droit manquant ou 403 : acces reserve.
 */
export default function GardeAdmin({ droit, children }: Props) {
  const { droits, chargement, erreur, reessayer } = useDroits();

  if (erreur instanceof ApiError && erreur.status === 401) return <Navigate to="/admin/connexion" replace />;
  if (erreur instanceof ApiError && erreur.code === MDP_A_CHANGER) return <Navigate to={PAGE_MOT_DE_PASSE} replace />;
  if (erreur instanceof ApiError && erreur.status === 403) return <PageReservee />;
  if (!jeton.lire()) return <Navigate to="/admin/connexion" replace />;
  if (chargement) return <div className="p-6"><Chargement /></div>;
  if (!droits) {
    return erreur ? (
      <div className="p-5 lg:p-8">
        <EnteteAdmin titre="Administration" />
        <Erreur message={messageBackend(erreur)} onRetry={reessayer} />
      </div>
    ) : (
      <div className="p-6"><Chargement /></div>
    );
  }
  const permis = droit ? droits[droit] : premierePageAutorisee(droits) !== null;
  if (!permis) return <PageReservee />;

  return <>{children}</>;
}
