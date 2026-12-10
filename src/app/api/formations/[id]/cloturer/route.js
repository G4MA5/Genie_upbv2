import { route, preflight } from "@/lib/http";
import { limiter } from "@/lib/rateLimit";
import { contexteUtilisateur } from "@/lib/auth";
import { valideEntier } from "@/lib/validation";
import { cloturerFormation } from "@/lib/formations";

// Clôture une formation démarrée : elle compte comme terminée tout de suite et ne reçoit
// plus de scan de présence. Corps : aucun. Réservé au formateur de la séance, aux responsables
// de la catégorie (avec le droit de modifier), aux PCO et au comité technique.
export const POST = route(async ({ req, params }) => {
  const ctx = await contexteUtilisateur(req);
  limiter(`formation-statut:${ctx.user.id}`, 30, 10 * 60_000);
  const { id } = await params;
  return { corps: await cloturerFormation(ctx, valideEntier(id, "id")) };
}, { service: "api" });

export const OPTIONS = preflight;
