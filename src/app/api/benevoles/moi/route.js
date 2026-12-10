import { route, preflight } from "@/lib/http";
import { contexteUtilisateur } from "@/lib/auth";
import { moi } from "@/lib/profilBenevole";

// GET : le profil de la personne connectée (jeton bénévole ou de connexion) :
//   { personne: { prenom, nom, email, matricule }, statut_demande,
//     equipe: { id, nom, type } | null, responsable: { prenom, nom, telephone } | null,
//     point_rendez_vous: null, rappels_planning }
export const GET = route(async ({ req }) => {
  const ctx = await contexteUtilisateur(req);
  return { corps: await moi(ctx) };
}, { service: "api" });

export const OPTIONS = preflight;
