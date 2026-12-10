import { route, preflight } from "@/lib/http";
import { limiter } from "@/lib/rateLimit";
import { contexteUtilisateur } from "@/lib/auth";
import { valideEntier } from "@/lib/validation";
import { definirActifType } from "@/lib/materiel";

// Désactive un type de matériel : son QR n'est plus accepté. Comité technique.
export const POST = route(async ({ req, params }) => {
  const ctx = await contexteUtilisateur(req);
  limiter(`materiel-gestion:${ctx.user.id}`, 200, 10 * 60_000);
  const { id } = await params;
  return { corps: await definirActifType(ctx, valideEntier(id, "id"), false) };
}, { service: "api" });

export const OPTIONS = preflight;
