import { route, preflight } from "@/lib/http";
import { limiter } from "@/lib/rateLimit";
import { contexteUtilisateur } from "@/lib/auth";
import { valideEntier } from "@/lib/validation";
import { refuserDemande } from "@/lib/benevoles";

// Refuse la demande : le candidat reçoit un e-mail et pourra redéposer une demande.
// Corps facultatif : { "motif": "Effectif complet" }.
// Réservé aux PCO (avec le droit de modifier) et au comité technique. Voir docs/api-benevoles.md.
export const POST = route(async ({ req, params, lireJson }) => {
  const ctx = await contexteUtilisateur(req);
  limiter(`benevole-decision:${ctx.user.id}`, 120, 10 * 60_000);

  const { id } = await params;
  const corps = await lireJson();
  return { corps: await refuserDemande(ctx, valideEntier(id, "id"), corps) };
}, { service: "api" });

export const OPTIONS = preflight;
