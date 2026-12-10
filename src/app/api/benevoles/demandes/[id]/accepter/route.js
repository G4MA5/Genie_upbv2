import { route, preflight } from "@/lib/http";
import { limiter } from "@/lib/rateLimit";
import { contexteUtilisateur } from "@/lib/auth";
import { valideEntier } from "@/lib/validation";
import { accepterDemande } from "@/lib/benevoles";

// Accepte la demande : le candidat devient bénévole et reçoit son badge par e-mail.
// Réservé aux PCO (avec le droit de modifier) et au comité technique. Voir docs/api-benevoles.md.
export const POST = route(async ({ req, params }) => {
  const ctx = await contexteUtilisateur(req);
  limiter(`benevole-decision:${ctx.user.id}`, 120, 10 * 60_000);

  const { id } = await params;
  return { corps: await accepterDemande(ctx, valideEntier(id, "id")) };
}, { service: "api" });

export const OPTIONS = preflight;
