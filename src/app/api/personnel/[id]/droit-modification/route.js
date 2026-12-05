import { route, preflight } from "@/lib/http";
import { limiter } from "@/lib/rateLimit";
import { contexteUtilisateur } from "@/lib/auth";
import { peutAttribuerModification, exiger } from "@/lib/permissions";
import { valideEntier } from "@/lib/validation";
import { definirDroitModification } from "@/lib/personnel";

// POST /api/personnel/{id_role}/droit-modification  { "autoriser": true | false }
// Désigne les membres d'un comité qui peuvent modifier (deux au maximum, sans
// limite pour le comité technique). Réservé au comité technique.
export const POST = route(async ({ req, params, lireJson }) => {
  const ctx = await contexteUtilisateur(req);
  exiger(peutAttribuerModification(ctx), "Seul le comité technique désigne les personnes qui peuvent modifier.");
  limiter(`personnel-droit:${ctx.user.id}`, 60, 10 * 60_000);

  const { id } = await params;
  const { autoriser } = await lireJson();
  return { corps: await definirDroitModification(valideEntier(id, "id"), autoriser) };
}, { service: "api" });

export const OPTIONS = preflight;
