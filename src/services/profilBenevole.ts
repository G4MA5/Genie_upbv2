// Informations d'affichage du bénévole, gardées sur le téléphone après la première inscription.
// Le matricule sert à demander un code avec l'e-mail seul aux connexions suivantes (le serveur
// l'exige encore) ; il n'ouvre aucun accès : il faut toujours le code reçu par e-mail.

const CLE = 'genie_benevole_profil';

export interface ProfilBenevole {
  matricule?: string;
  prenom?: string;
  nom?: string;
  email?: string;
}

export const profilBenevole = {
  lire(): ProfilBenevole {
    try {
      return JSON.parse(localStorage.getItem(CLE) ?? '{}') as ProfilBenevole;
    } catch {
      return {};
    }
  },
  ecrire(partiel: ProfilBenevole) {
    try {
      const nouveau = { ...profilBenevole.lire(), ...Object.fromEntries(Object.entries(partiel).filter(([, v]) => v)) };
      localStorage.setItem(CLE, JSON.stringify(nouveau));
    } catch {
      /* stockage indisponible */
    }
  },
};

export function nomComplet(p: ProfilBenevole): string {
  return `${p.prenom ?? ''} ${p.nom ?? ''}`.trim();
}

export function initiales(p: ProfilBenevole): string {
  const a = `${(p.prenom ?? '').charAt(0)}${(p.nom ?? '').charAt(0)}`.trim();
  return (a || (p.email ?? '?').slice(0, 2)).toUpperCase();
}
