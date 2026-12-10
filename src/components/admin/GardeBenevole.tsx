import React from 'react';
import { Navigate } from 'react-router-dom';
import { jeton } from '../../services/api';

/**
 * Pages du bénévole. Il se connecte par code (matricule, e-mail, code) et garde son jeton à part
 * de celui des participants. Sans jeton, retour au formulaire.
 */
export default function GardeBenevole({ children }: { children: React.ReactNode }) {
  if (!jeton.lire()) return <Navigate to="/scan" replace />;
  return <>{children}</>;
}
