// Trois adresses : le site public, l'administration, et l'application de scan avec tout le
// parcours benevole (candidature, suivi, scan, badge).
// Les redirections de vercel.json ne couvrent que les adresses tapees ou rechargees : ce
// controle couvre aussi la navigation interne (liens, retour en arriere).

const HOTE_ADMIN = 'admin.le-genie-upb.com';
const HOTE_SCAN = 'scan.le-genie-upb.com';
const SITE_SCAN = 'https://scan.le-genie-upb.com';
const SITE_ADMIN = 'https://admin.le-genie-upb.com';
const HOTES_PUBLICS = ['le-genie-upb.com', 'www.le-genie-upb.com'];
const SITE_PUBLIC = 'https://www.le-genie-upb.com';

const estAdmin = (chemin: string) => chemin === '/admin' || chemin.startsWith('/admin/');
const estBenevole = (chemin: string) =>
  chemin === '/scan' || chemin.startsWith('/scan/') || chemin === '/benevole/inscription' ||
  chemin.startsWith('/espace/benevole') || chemin === '/espace/badge';

/** Adresse vers laquelle quitter la page courante, ou null s'il faut l'afficher. */
export function redirectionDomaine(hote: string, chemin: string, suite = ''): string | null {
  if (hote === HOTE_SCAN) {
    if (chemin === '/') return '/scan';
    // Le personnel qui scanne se connecte ici : la session est propre a chaque adresse.
    if (estBenevole(chemin) || chemin === '/admin/connexion' || chemin === '/reset-password') return null;
    if (estAdmin(chemin) || chemin === '/formateur' || chemin.startsWith('/formateur/')) return SITE_ADMIN + chemin + suite;
    return SITE_PUBLIC + chemin + suite;
  }
  if (hote === HOTE_ADMIN) {
    if (chemin === '/') return '/admin/connexion';
    if (estBenevole(chemin)) return SITE_SCAN + chemin + suite;
    // Le lien « definir mon mot de passe » arrive sur le sous-domaine.
    if (estAdmin(chemin) || chemin === '/reset-password') return null;
    // Espace du formateur : il se connecte ici, son jeton n'existe pas sur le site principal.
    if (chemin === '/formateur' || chemin.startsWith('/formateur/')) return null;
    return SITE_PUBLIC + chemin + suite;
  }
  if (HOTES_PUBLICS.includes(hote)) {
    if (estBenevole(chemin)) return SITE_SCAN + chemin + suite;
    if (estAdmin(chemin)) return SITE_PUBLIC + '/';
  }
  return null;
}
