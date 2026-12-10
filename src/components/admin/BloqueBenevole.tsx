import React from 'react';
import { Navigate } from 'react-router-dom';
import { jeton } from '../../services/api';
import { session } from '../../lib/api';

/** Espace participant : un bénévole connecté (sans session de participant) est renvoyé vers sa page. */
export default function BloqueBenevole({ children }: { children: React.ReactNode }) {
  if (jeton.lire() && !session.get()) return <Navigate to="/scan" replace />;
  return <>{children}</>;
}
