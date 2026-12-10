import { route, preflight } from "@/lib/http";
import { limiter } from "@/lib/rateLimit";
import { contexteUtilisateur } from "@/lib/auth";
import { valideEntier } from "@/lib/validation";
import { rouvrirFormation } from "@/lib/formations";

// L'envoi des e-mails aux participants peut durer : durée maximale de la route.
export const maxDuration = 60;

// Remet une formation annulée ou clôturée à l'état normal. Corps : { notifier?: false }.
// Si elle était annulée, les participants sont prévenus. Les postes de présence retirés à
// l'annulation ne reviennent pas : le comité technique les réattribue.
export const POST = route(async ({ req, params, lireJson }) => {
  const ctx = await contexteUtilisateur(req);
  limiter(`formation-statut:${ctx.user.id}`, 30, 10 * 60_000);
  const { id } = await params;
  return { corps: await rouvrirFormation(ctx, valideEntier(id, "id"), await lireJson().catch(() => ({}))) };
}, { service: "api" });

export const OPTIONS = preflight;
