import { route, preflight } from "@/lib/http";
import { limiter } from "@/lib/rateLimit";
import { contexteUtilisateur } from "@/lib/auth";
import { valideEntier } from "@/lib/validation";
import { annulerScan } from "@/lib/scans";

// Annule un scan erroné. Corps : { "motif": "Badge scanné deux fois par erreur" } (obligatoire).
// Rien n'est supprimé. Réservé au comité technique.
export const POST = route(async ({ req, params, lireJson }) => {
  const ctx = await contexteUtilisateur(req);
  limiter(`scan-correction:${ctx.user.id}`, 300, 10 * 60_000);

  const { id } = await params;
  return { corps: await annulerScan(ctx, valideEntier(id, "id"), await lireJson()) };
}, { service: "api" });

export const OPTIONS = preflight;
