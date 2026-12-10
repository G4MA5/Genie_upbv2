import { route, preflight } from "@/lib/http";
import { limiter } from "@/lib/rateLimit";
import { contexteUtilisateur } from "@/lib/auth";
import { convoquerRencontre } from "@/lib/benevoles";

// Rencontre groupée : convoque plusieurs candidats en une seule fois.
// Corps : { "ids_demandes": [3, 5, 8], "date_heure": "2026-12-10T10:00", "lieu": "Bureau du PCO", "note": "..." }
// Réservé aux PCO (avec le droit de modifier) et au comité technique.
// Voir docs/api-benevoles.md.
export const POST = route(async ({ req, lireJson }) => {
  const ctx = await contexteUtilisateur(req);
  limiter(`benevole-decision:${ctx.user.id}`, 120, 10 * 60_000);
  return { corps: await convoquerRencontre(ctx, await lireJson()) };
}, { service: "api" });

export const OPTIONS = preflight;
