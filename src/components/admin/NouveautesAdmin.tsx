import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, ClipboardList, HeartHandshake, Package, ScanLine, UsersRound } from 'lucide-react';
import { type Droits, useDroits } from '../../services/droits';
import { Button } from '../ui/Button';

/** A changer a chaque nouvelle annonce : le message s'affiche alors de nouveau. */
const VERSION = '2026-12-11';
const CLE = 'genie_nouveautes_vues';

const NOUVEAUTES: { titre: string; texte: string; icone: typeof Package; visible: (d: Droits) => boolean }[] = [
  {
    titre: 'Validation des équipes',
    texte: 'Validez un dossier, mettez une équipe en liste d’attente ou refusez avec un motif.',
    icone: UsersRound,
    visible: (d) => d.equipes_suivre,
  },
  {
    titre: 'Candidatures bénévoles',
    texte: 'Proposez une rencontre, puis acceptez ou refusez chaque candidature.',
    icone: ClipboardList,
    visible: (d) => d.benevoles_voir_demandes,
  },
  {
    titre: 'Bénévoles et postes',
    texte: 'Mettez les bénévoles à disposition et attribuez les postes et les horaires.',
    icone: HeartHandshake,
    visible: (d) => d.benevoles_voir || d.scan_postes_voir,
  },
  {
    titre: 'Matériel',
    texte: 'Indiquez le stock de départ et suivez ce qui reste disponible.',
    icone: Package,
    visible: (d) => d.materiel_voir,
  },
  {
    titre: 'Formations',
    texte: 'Planifiez les séances dans le calendrier et choisissez les formateurs dans une liste.',
    icone: CalendarDays,
    visible: (d) => d.formations_voir,
  },
  {
    titre: 'Application de scan',
    texte: 'Les bénévoles scannent badges et matériel et suivent leur planning sur /scan.',
    icone: ScanLine,
    visible: () => true,
  },
];

const dejaVu = () => {
  try {
    return localStorage.getItem(CLE) === VERSION;
  } catch {
    return false;
  }
};

/**
 * Annonce des mises a jour aux comptes de l'administration. Elle ne se ferme qu'avec son bouton,
 * puis ne revient plus sur ce navigateur tant que VERSION ne change pas.
 */
export default function NouveautesAdmin() {
  const { droits } = useDroits();
  const [vu, setVu] = useState(dejaVu);

  if (vu || !droits) return null;

  const fermer = () => {
    try {
      localStorage.setItem(CLE, VERSION);
    } catch {
      // stockage indisponible : le message reviendra au prochain chargement
    }
    setVu(true);
  };

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0A1430]/70 p-4 backdrop-blur-sm font-['Nunito',sans-serif]">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="nouveautes-titre"
        className="flex max-h-[92vh] w-full max-w-[720px] flex-col overflow-hidden rounded-[28px] bg-white shadow-2xl"
      >
        <div className="bg-gradient-to-br from-[#0A1430] to-[#2457D5] px-6 py-6 text-white sm:px-8">
          <p className="text-[12px] font-extrabold uppercase tracking-widest text-[#FF9A3D]">Mise à jour</p>
          <h2 id="nouveautes-titre" className="mt-1 text-[26px] font-black leading-tight sm:text-[30px]">
            Du nouveau sur l’administration
          </h2>
          <p className="mt-1 text-[14px] font-semibold text-white/80">Voici ce qui a changé depuis votre dernière visite.</p>
        </div>

        <div className="grid flex-1 gap-3 overflow-y-auto p-5 sm:grid-cols-2 sm:p-6">
          {NOUVEAUTES.filter((n) => n.visible(droits)).map(({ titre, texte, icone: Icone }) => (
            <div key={titre} className="rounded-[18px] border border-[#EEF1F7] bg-[#F7F9FD] p-4">
              <span className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-gradient-to-b from-[#FF9A3D] to-[#E8621A] text-white">
                <Icone size={20} strokeWidth={2.4} aria-hidden="true" />
              </span>
              <h3 className="mt-3 text-[16px] font-extrabold text-[#0E1E4A]">{titre}</h3>
              <p className="mt-1 text-[13px] font-semibold leading-snug text-[#6A7189]">{texte}</p>
            </div>
          ))}
        </div>

        <div className="border-t border-[#EEF1F7] p-4 sm:px-6">
          <Button type="button" fullWidth autoFocus onClick={fermer}>
            OK, j’ai compris
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
}
