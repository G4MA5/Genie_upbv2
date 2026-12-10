import { route, preflight } from "@/lib/http";
import { limiter } from "@/lib/rateLimit";
import { contexteUtilisateur } from "@/lib/auth";
import { valideEntier } from "@/lib/validation";
import { creerPlage, listerPlages } from "@/lib/scanPostes";

// GET : planning des postes de scan (PCO et comité technique).
//   ?id_user=3, &type_poste=entree, &du=2027-01-27T00:00, &au=2027-01-28T00:00,
//   &annulees=true, &page=1, &limite=50
// POST : attribue un poste (comité technique).
//   Corps : { "id_user": 3, "type_poste": "entree|sortie|repas|materiel|presence_formation",
//             "contexte_repas": "petit_dejeuner|dejeuner|diner" (repas),
//             "id_seance": 4 (presence_formation),
//             "debut": "2027-01-27T07:00", "fin": "2027-01-27T12:00" }
export const GET = route(async ({ req }) => {
  const ctx = await contexteUtilisateur(req);
  const sp = new URL(req.url).searchParams;
  const corps = await listerPlages(ctx, {
    idUser: sp.get("id_user") || undefined,
    typePoste: sp.get("type_poste") || undefined,
    du: sp.get("du") || undefined,
    au: sp.get("au") || undefined,
    annulees: sp.get("annulees") === "true",
    page: sp.get("page") ? valideEntier(sp.get("page"), "page") : 1,
    limite: sp.get("limite") ? Math.min(valideEntier(sp.get("limite"), "limite"), 200) : 50,
  });
  return { corps };
}, { service: "api" });

export const POST = route(async ({ req, lireJson }) => {
  const ctx = await contexteUtilisateur(req);
  limiter(`scan-planning:${ctx.user.id}`, 300, 10 * 60_000);
  return { corps: await creerPlage(ctx, await lireJson()) };
}, { service: "api" });

export const OPTIONS = preflight;
