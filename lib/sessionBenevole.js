import { signerToken, lireToken } from "./securite.js";

// Session d'un bénévole connecté par code e-mail (sans compte Supabase).
//
// Le jeton est signé avec APP_SECRET (voir securite.js) et ne contient que
// l'identifiant de la ligne user. Il est accepté par contexteUtilisateur
// (lib/auth.js) : les rôles sont relus en base à chaque appel, donc un rôle
// retiré ou un badge désactivé prend effet tout de suite.

const USAGE = "session_benevole";
const HEURES = Number(process.env.BENEVOLE_SESSION_HEURES) > 0 ? Number(process.env.BENEVOLE_SESSION_HEURES) : 720;

export function creerSession(idUser) {
  return signerToken({ p: USAGE, id: idUser }, Math.round(HEURES * 3600));
}

// Renvoie l'identifiant user, ou null si ce n'est pas un jeton de session
// bénévole valide (forme, signature, usage ou expiration).
export function lireSession(jeton) {
  if (typeof jeton !== "string" || jeton.split(".").length !== 2) return null;
  try {
    const charge = lireToken(jeton, USAGE);
    return Number.isInteger(charge.id) && charge.id > 0 ? charge.id : null;
  } catch {
    return null;
  }
}
