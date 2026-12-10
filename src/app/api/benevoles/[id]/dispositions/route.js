import { route, preflight } from "@/lib/http";
import { limiter } from "@/lib/rateLimit";
import { contexteUtilisateur } from "@/lib/auth";
import { valideEntier } from "@/lib/validation";
import { ajouterDisposition } from "@/lib/dispositions";

// Place un bénévole accepté à la disposition d'un comité ou d'une catégorie.
// [id] = identifiant de la personne (id_user).
// Corps : { "role": "securite|repas|categorie|scanner", "commission": "technique" }
//      ou { "role": "categorie", "id_categorie": 2 }   (une commission OU une catégorie)
// Réservé à la commission Logistique (avec le droit de modifier) et au comité technique.
export const POST = route(async ({ req, params, lireJson }) => {
  const ctx = await contexteUtilisateur(req);
  limiter(`benevole-dispo:${ctx.user.id}`, 200, 10 * 60_000);

  const { id } = await params;
  return { corps: await ajouterDisposition(ctx, valideEntier(id, "id"), await lireJson()) };
}, { service: "api" });

export const OPTIONS = preflight;
