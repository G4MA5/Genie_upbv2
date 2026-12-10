import React from 'react';
import { Navigate } from 'react-router-dom';
import { ApiError, jeton } from '../../services/api';
import { useDroits } from '../../services/droits';
import { Chargement } from '../ui/EtatRequete';
import { PageReservee } from './GardeAdmin';

/** Espace formateur : réservé aux personnes connectées qui ont le rôle de formateur (ou la gestion des formations). */
export default function GardeFormateur({ children }: { children: React.ReactNode }) {
  const { droits, chargement, erreur } = useDroits();

  if (!jeton.lire() || (erreur instanceof ApiError && erreur.status === 401)) return <Navigate to="/admin/connexion" replace />;
  if (chargement || !droits) return <div className="p-6"><Chargement /></div>;
  const autorise = droits.roles.some((r) => r.role === 'formateur') || droits.comite_technique || droits.pco;
  return autorise ? <>{children}</> : <PageReservee />;
}
