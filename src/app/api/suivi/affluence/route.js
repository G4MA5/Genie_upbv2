import { route, preflight } from "@/lib/http";
import { limiter } from "@/lib/rateLimit";
import { contexteUtilisateur } from "@/lib/auth";
import { affluence } from "@/lib/affluence";

// Affluence sur le site : attendus (badges actifs) et présents (scans d'entrée
// et de sortie de la journée). Réservé aux responsables : comité technique, PCO,
// responsables de catégorie et de commission.
//   GET /api/suivi/affluence
// Réponse : { status, mis_a_jour_le, depuis,
//   total: { attendus, entres, sur_place, sortis, absents },
//   par_type: [{ type, libelle, attendus, entres, sur_place, sortis, absents }] }
export const GET = route(async ({ req }) => {
  const ctx = await contexteUtilisateur(req);
  limiter(`suivi-affluence:${ctx.user.id}`, 60, 60_000);
  return { corps: await affluence(ctx) };
}, { service: "api" });

export const OPTIONS = preflight;
