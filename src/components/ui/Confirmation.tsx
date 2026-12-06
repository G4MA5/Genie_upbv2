import React from 'react';
import { createPortal } from 'react-dom';
import { Button } from './Button';
import { Modal } from './Modal';

interface Props {
  ouverte: boolean;
  titre: string;
  libelle: string;
  danger?: boolean;
  enCours?: boolean;
  onAnnuler: () => void;
  onConfirmer: () => void;
  children: React.ReactNode;
}

/** Demande de confirmation. Rendue dans la page pour s'afficher aussi depuis le menu lateral. */
export const Confirmation: React.FC<Props> = ({ ouverte, titre, libelle, danger, enCours, onAnnuler, onConfirmer, children }) => {
  if (!ouverte) return null;
  const annuler = () => { if (!enCours) onAnnuler(); };
  return createPortal(
    <Modal isOpen onClose={annuler} title={titre}>
      <div className="space-y-4">
        <div>{children}</div>
        <div className="flex gap-2">
          <Button type="button" variant="ghost" fullWidth disabled={enCours} onClick={annuler}>Annuler</Button>
          <Button type="button" variant={danger ? 'danger' : 'primary'} fullWidth disabled={enCours} onClick={onConfirmer}>
            {enCours ? 'En cours...' : libelle}
          </Button>
        </div>
      </div>
    </Modal>,
    document.body
  );
};
