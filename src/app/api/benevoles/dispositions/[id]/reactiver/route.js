import { route, preflight } from "@/lib/http";
import { limiter } from "@/lib/rateLimit";
import { contexteUtilisateur } from "@/lib/auth";
import { valideEntier } from "@/lib/validation";
import { reactiverDisposition } from "@/lib/dispositions";

// Réactive une mise à disposition retirée. Les postes annulés ne reviennent pas.
// Réservé à la commission Logistique (avec le droit de modifier) et au comité technique.
export const POST = route(async ({ req, params }) => {
  const ctx = await contexteUtilisateur(req);
  limiter(`benevole-dispo:${ctx.user.id}`, 200, 10 * 60_000);

  const { id } = await params;
  return { corps: await reactiverDisposition(ctx, valideEntier(id, "id")) };
}, { service: "api" });

export const OPTIONS = preflight;
