import { route, preflight } from "@/lib/http";
import { limiter } from "@/lib/rateLimit";
import { contexteUtilisateur } from "@/lib/auth";
import { valideEntier } from "@/lib/validation";
import { annulerPlage } from "@/lib/scanPostes";

// Retire un poste du planning (la plage est annulée, pas supprimée).
// Réservé au comité technique.
export const POST = route(async ({ req, params }) => {
  const ctx = await contexteUtilisateur(req);
  limiter(`scan-planning:${ctx.user.id}`, 300, 10 * 60_000);

  const { id } = await params;
  return { corps: await annulerPlage(ctx, valideEntier(id, "id")) };
}, { service: "api" });

export const OPTIONS = preflight;
