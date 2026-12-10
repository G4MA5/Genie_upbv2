import { route, preflight } from "@/lib/http";
import { limiter } from "@/lib/rateLimit";
import { contexteUtilisateur } from "@/lib/auth";
import { valideEntier } from "@/lib/validation";
import { modifierFormation } from "@/lib/formations";

// L'envoi des e-mails aux participants peut durer : durée maximale de la route.
export const maxDuration = 60;

// Modifie une formation. Corps : les champs à changer (titre, date_seance, heure_debut,
// heure_fin, lieu, lien_visio, id_formateur), plus "notifier" : par défaut les participants
// sont prévenus si la date, l'heure, le lieu ou le lien changent ; "notifier": true renvoie
// l'annonce. Réservé aux responsables de la catégorie (avec le droit de modifier), aux PCO
// et au comité technique.
export const POST = route(async ({ req, params, lireJson }) => {
  const ctx = await contexteUtilisateur(req);
  limiter(`formation:${ctx.user.id}`, 60, 10 * 60_000);
  const { id } = await params;
  return { corps: await modifierFormation(ctx, valideEntier(id, "id"), await lireJson()) };
}, { service: "api" });

export const OPTIONS = preflight;
