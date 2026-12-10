import { route, preflight } from "@/lib/http";
import { limiter } from "@/lib/rateLimit";
import { contexteUtilisateur } from "@/lib/auth";
import { assiduiteFormations } from "@/lib/assiduite";

// Assiduité aux formations par équipe (séances terminées seulement).
//   GET /api/formations/assiduite?categorie=1
// Responsable de catégorie : sa catégorie. PCO et comité technique : toutes.
// Réponse : { status, categories: [{ id, titre, nombre_seances }], total,
//   equipes: [{ id, nom, categorie, nombre_seances, nombre_membres, taux,
//     membres: [{ id_user, nom, prenom, matricule, presents, absents, taux }] }] }
// taux = null quand aucune séance n'est encore terminée.
export const GET = route(async ({ req }) => {
  const ctx = await contexteUtilisateur(req);
  limiter(`formations-assiduite:${ctx.user.id}`, 30, 60_000);
  const sp = new URL(req.url).searchParams;
  return { corps: await assiduiteFormations(ctx, { categorie: sp.get("categorie") || undefined }) };
}, { service: "api" });

export const OPTIONS = preflight;
