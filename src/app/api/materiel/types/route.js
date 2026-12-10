import { route, preflight } from "@/lib/http";
import { limiter } from "@/lib/rateLimit";
import { contexteUtilisateur } from "@/lib/auth";
import { creerType, listerTypes } from "@/lib/materiel";

// GET : les types de matériel à QR, avec le décompte des défectueux
//   (comité technique, PCO, Logistique).
// POST : enregistre un type (comité technique).
//   Corps : { "nom": "Kit technologie", "description": "...", "id_categorie": 2,
//             "quantite_par": "equipe" | "membre" }
//   quantite_par : "equipe" = un exemplaire par équipe (kit), "membre" = un par membre (t-shirt).
//   id_categorie : facultatif, réserve le type aux équipes de cette catégorie.
export const GET = route(async ({ req }) => {
  const ctx = await contexteUtilisateur(req);
  return { corps: await listerTypes(ctx) };
}, { service: "api" });

export const POST = route(async ({ req, lireJson }) => {
  const ctx = await contexteUtilisateur(req);
  limiter(`materiel-gestion:${ctx.user.id}`, 200, 10 * 60_000);
  return { corps: await creerType(ctx, await lireJson()) };
}, { service: "api" });

export const OPTIONS = preflight;
