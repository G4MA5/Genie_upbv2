import { route, preflight } from "@/lib/http";
import { limiter } from "@/lib/rateLimit";
import { contexteUtilisateur } from "@/lib/auth";
import { peutCreerPersonnel, exiger } from "@/lib/permissions";
import { valideEntier } from "@/lib/validation";
import { desactiverRole } from "@/lib/personnel";

// Désactive un rôle du personnel ({id} = identifiant du rôle, champ id_role de
// la liste). Réservé aux PCO et au comité technique. Le rôle reste en base et
// peut être réactivé. Le BADGE reste actif : voir la réponse (badge_actif) et
// POST /api/badges/{id}/desactiver (comité technique).
export const POST = route(async ({ req, params }) => {
  const ctx = await contexteUtilisateur(req);
  exiger(peutCreerPersonnel(ctx), "Seuls les PCO et le comité technique peuvent retirer un rôle.");
  limiter(`personnel-role:${ctx.user.id}`, 60, 10 * 60_000);

  const { id } = await params;
  return { corps: await desactiverRole(ctx, valideEntier(id, "id")) };
}, { service: "api" });

export const OPTIONS = preflight;
