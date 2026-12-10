import { route, preflight } from "@/lib/http";
import { limiter } from "@/lib/rateLimit";
import { contexteUtilisateur } from "@/lib/auth";
import { valideEntier } from "@/lib/validation";
import { annulerFormation } from "@/lib/formations";

// L'envoi des e-mails aux participants peut durer : durée maximale de la route.
export const maxDuration = 60;

// Annule une formation. Corps : { motif (3 à 300 caractères, obligatoire), notifier?: false }.
// Les postes de présence à venir sont retirés ; les participants sont prévenus par e-mail
// sauf notifier: false. Réservé aux responsables de la catégorie (avec le droit de modifier),
// aux PCO et au comité technique.
export const POST = route(async ({ req, params, lireJson }) => {
  const ctx = await contexteUtilisateur(req);
  limiter(`formation-statut:${ctx.user.id}`, 30, 10 * 60_000);
  const { id } = await params;
  return { corps: await annulerFormation(ctx, valideEntier(id, "id"), await lireJson()) };
}, { service: "api" });

export const OPTIONS = preflight;
