import { route, preflight } from "@/lib/http";
import { limiter } from "@/lib/rateLimit";
import { contexteUtilisateur } from "@/lib/auth";
import { valideEntier } from "@/lib/validation";
import { deciderEquipe } from "@/lib/decisionsEquipes";

// La génération des badges et l'envoi des e-mails peuvent durer.
export const maxDuration = 60;

// Refuse une équipe. Corps : { motif (3 à 500 caractères) }. Les membres sont prévenus.
// Réservé au responsable de la catégorie (avec le droit de modifier), aux PCO et au comité technique.
export const POST = route(async ({ req, params, lireJson }) => {
  const ctx = await contexteUtilisateur(req);
  limiter(`equipe-decision:${ctx.user.id}`, 60, 10 * 60_000);
  const { id } = await params;
  return { corps: await deciderEquipe(ctx, valideEntier(id, "id"), "refuser", await lireJson()) };
}, { service: "api" });

export const OPTIONS = preflight;
