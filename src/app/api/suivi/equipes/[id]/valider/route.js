import { route, preflight } from "@/lib/http";
import { limiter } from "@/lib/rateLimit";
import { contexteUtilisateur } from "@/lib/auth";
import { valideEntier } from "@/lib/validation";
import { deciderEquipe } from "@/lib/decisionsEquipes";

// La génération des badges et l'envoi des e-mails peuvent durer.
export const maxDuration = 60;

// Valide une équipe soumise ou en attente : badges QR créés et envoyés par e-mail.
// Réservé au responsable de la catégorie (avec le droit de modifier), aux PCO et au comité technique.
export const POST = route(async ({ req, params }) => {
  const ctx = await contexteUtilisateur(req);
  limiter(`equipe-decision:${ctx.user.id}`, 60, 10 * 60_000);
  const { id } = await params;
  return { corps: await deciderEquipe(ctx, valideEntier(id, "id"), "valider") };
}, { service: "api" });

export const OPTIONS = preflight;
