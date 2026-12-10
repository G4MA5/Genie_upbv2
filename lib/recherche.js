import { HttpError } from "./errors.js";

// Recherche par nom, prénom ou adresse : le texte saisi est inséré dans un
// filtre PostgREST `.or("nom.ilike.%...%,prenom.ilike.%...%")`. Ce filtre est une
// chaîne : tout caractère qui a un sens pour PostgREST (virgule, parenthèses,
// guillemets, deux-points, jokers) doit disparaître du texte, sinon la personne
// pourrait ajouter ses propres conditions. Une seule fonction pour tout le code.

const INTERDITS = /[,()%*\\"'`;:_<>{}[\]|&=!?#@$^~]/g;

// Renvoie le texte nettoyé (2 caractères au moins), ou lève une erreur 400.
export function texteRecherche(q) {
  const nettoye = String(q ?? "")
    .normalize("NFKC")
    .replace(INTERDITS, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
  if (nettoye.length < 2) {
    throw new HttpError(400, "La recherche doit contenir au moins 2 caractères.", "recherche_courte");
  }
  return nettoye;
}

// Filtre `.or()` sur les colonnes données (par exemple ["nom", "prenom", "email"]).
export function filtreRecherche(q, colonnes) {
  const texte = texteRecherche(q);
  return colonnes.map((c) => `${c}.ilike.%${texte}%`).join(",");
}
