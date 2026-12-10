import { route, preflight } from "@/lib/http";
import { limiter } from "@/lib/rateLimit";
import { contexteUtilisateur } from "@/lib/auth";
import { valideEntier } from "@/lib/validation";
import { convoquerRencontre } from "@/lib/benevoles";

// Convoque un seul candidat à une rencontre (cas particulier de la rencontre
// groupée). Corps : { "date_heure": "2026-12-10T10:00", "lieu": "Bureau du PCO", "note": "..." }.
// Réservé aux PCO (avec le droit de modifier) et au comité technique.
// Voir docs/api-benevoles.md.
export const POST = route(async ({ req, params, lireJson }) => {
  const ctx = await contexteUtilisateur(req);
  limiter(`benevole-decision:${ctx.user.id}`, 120, 10 * 60_000);

  const { id } = await params;
  const corps = await lireJson();
  return { corps: await convoquerRencontre(ctx, { ...corps, ids_demandes: [valideEntier(id, "id")] }) };
}, { service: "api" });

export const OPTIONS = preflight;
