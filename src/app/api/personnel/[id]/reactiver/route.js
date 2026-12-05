import { route, preflight } from "@/lib/http";
import { limiter } from "@/lib/rateLimit";
import { contexteUtilisateur } from "@/lib/auth";
import { peutCreerPersonnel, exiger } from "@/lib/permissions";
import { valideEntier } from "@/lib/validation";
import { reactiverRole } from "@/lib/personnel";

// Réactive un rôle du personnel précédemment désactivé ({id} = identifiant du
// rôle). Réservé aux PCO et au comité technique.
export const POST = route(async ({ req, params }) => {
  const ctx = await contexteUtilisateur(req);
  exiger(peutCreerPersonnel(ctx), "Vous n'avez pas le droit de réactiver un rôle.");
  limiter(`personnel-role:${ctx.user.id}`, 60, 10 * 60_000);

  const { id } = await params;
  return { corps: await reactiverRole(ctx, valideEntier(id, "id")) };
}, { service: "api" });

export const OPTIONS = preflight;
