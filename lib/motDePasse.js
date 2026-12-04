import { randomInt } from "node:crypto";
import { HttpError } from "./errors.js";

// Mot de passe provisoire donné à la création d'un compte du personnel. Il est
// différent pour chaque personne et doit être changé à la première connexion :
// tant que le compte porte app_metadata.mdp_provisoire, l'API refuse tout le
// reste (voir lib/auth.js). Seul le serveur peut écrire app_metadata.

// Sans les caractères qui se confondent (0 et O, 1, I et L).
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const FORMAT_PROVISOIRE = /^UPB-[A-Z2-9]{4}-[A-Z2-9]{4}$/i;

const bloc = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");

export function genererMotDePasseProvisoire() {
  return `UPB-${bloc()}-${bloc()}`;
}

export function doitChangerMotDePasse(compte) {
  return compte?.app_metadata?.mdp_provisoire === true;
}

export function valideNouveauMotDePasse(valeur) {
  if (typeof valeur !== "string" || valeur.length < 8 || valeur.length > 72) {
    throw new HttpError(400, "Le mot de passe doit contenir entre 8 et 72 caractères.", "mdp_invalide");
  }
  if (FORMAT_PROVISOIRE.test(valeur.trim())) {
    throw new HttpError(400, "Choisissez un mot de passe différent du mot de passe provisoire.", "mdp_provisoire_refuse");
  }
  return valeur;
}
