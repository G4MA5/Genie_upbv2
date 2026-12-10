// FAUSSE API DES PCO (développement et tests).
//
// Elle respecte le même contrat que l'API réelle des PCO :
//   POST /api/mock-pco/partenaire/verifier
//   En-tête : X-API-Key (exigé seulement si PCO_API_KEY est défini)
//   Corps   : { "matricule": "TEST0001" }
//   200 -> { status: "success", message, data: { matricule, nom, prenoms,
//           date_naissance, telephone, email, sexe, allergies_affection,
//           filiere, niveau } }
//   404 -> { status: "error", message: "Matricule inconnu" }
// (les valeurs sont fictives ; les champs sensibles sont présents exprès pour
// vérifier que l'API des invités les ignore)
//
// Pour utiliser la vraie API, il suffit de changer PCO_API_URL (adresse
// complète du point d'entrée) et PCO_API_KEY dans l'environnement. Cette
// route peut ensuite être supprimée.
//
// En production elle est désactivée, sauf si PCO_MOCK_ENABLED=true.

import { serviceAutorise } from "@/lib/http";

const ETUDIANTS = [
  { matricule: "TEST0001", nom: "KOUAME", prenoms: "Aya Marie", sexe: "F", filiere: "RIT", niveau: "L2" },
  { matricule: "TEST0002", nom: "TRAORE", prenoms: "Ibrahim", sexe: "M", filiere: "Genie Civil", niveau: "L1" },
  { matricule: "TEST0003", nom: "BAMBA", prenoms: "Fanta", sexe: "F", filiere: "Electronique", niveau: "L3" },
  { matricule: "TEST0004", nom: "N'GUESSAN", prenoms: "Yves Olivier", sexe: "M", filiere: "Informatique", niveau: "M1" },
  { matricule: "TEST0005", nom: "DIALLO", prenoms: "Mariam", sexe: "F", filiere: "Droit", niveau: "L2" },
];

function json(corps, status) {
  return new Response(JSON.stringify(corps), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

export async function POST(request) {
  if (!serviceAutorise("api") || (process.env.NODE_ENV === "production" && process.env.PCO_MOCK_ENABLED !== "true")) {
    return json({ erreur: "Introuvable" }, 404);
  }

  // Comme la vraie API, exige la clé si elle est configurée.
  const cle = process.env.PCO_API_KEY;
  if (cle && request.headers.get("x-api-key") !== cle) {
    return json({ erreur: "Non autorisé" }, 401);
  }

  let corps;
  try {
    corps = await request.json();
  } catch {
    return json({ erreur: "Corps invalide" }, 400);
  }
  const demande = typeof corps?.matricule === "string" ? corps.matricule.trim().toUpperCase() : "";
  if (!demande) return json({ erreur: "matricule requis" }, 400);

  const etudiant = ETUDIANTS.find((e) => e.matricule === demande);
  if (!etudiant) return json({ status: "error", message: "Matricule inconnu" }, 404);
  return json(
    {
      status: "success",
      message: "Vos informations ont été retrouvées.",
      data: {
        ...etudiant,
        date_naissance: "2000-01-01",
        telephone: "0000000000",
        email: "fictif@exemple.com",
        allergies_affection: "donnee fictive",
      },
    },
    200
  );
}
