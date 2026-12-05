// Le sous-domaine admin sert uniquement a l'administration ; le site principal ne l'affiche pas.
// Les redirections de vercel.json ne couvrent que les adresses tapees ou rechargees : ce
// controle couvre aussi la navigation interne (liens, retour en arriere).

const HOTE_ADMIN = 'admin.le-genie-upb.com';
const HOTES_PUBLICS = ['le-genie-upb.com', 'www.le-genie-upb.com'];
const SITE_PUBLIC = 'https://www.le-genie-upb.com';

const estAdmin = (chemin: string) => chemin === '/admin' || chemin.startsWith('/admin/');

/** Adresse vers laquelle quitter la page courante, ou null s'il faut l'afficher. */
export function redirectionDomaine(hote: string, chemin: string, suite = ''): string | null {
  if (hote === HOTE_ADMIN) {
    if (chemin === '/') return '/admin/connexion';
    // Le lien « definir mon mot de passe » arrive sur le sous-domaine.
    if (estAdmin(chemin) || chemin === '/reset-password') return null;
    return SITE_PUBLIC + chemin + suite;
  }
  if (HOTES_PUBLICS.includes(hote) && estAdmin(chemin)) return SITE_PUBLIC + '/';
  return null;
}
