import { route, preflight } from "@/lib/http";
import { limiter } from "@/lib/rateLimit";
import { contexteUtilisateur } from "@/lib/auth";
import { listerHorairesRepas, definirHoraireRepas } from "@/lib/scanPostes";

// GET : les horaires des trois repas, les mêmes pour tous (toute personne
// ayant un rôle).
// POST : fixe l'horaire d'un repas (comité technique).
//   Corps : { "contexte": "petit_dejeuner|dejeuner|diner", "heure_debut": "07:00", "heure_fin": "09:00" }
export const GET = route(async ({ req }) => {
  const ctx = await contexteUtilisateur(req);
  return { corps: await listerHorairesRepas(ctx) };
}, { service: "api" });

export const POST = route(async ({ req, lireJson }) => {
  const ctx = await contexteUtilisateur(req);
  limiter(`scan-planning:${ctx.user.id}`, 300, 10 * 60_000);
  return { corps: await definirHoraireRepas(ctx, await lireJson()) };
}, { service: "api" });

export const OPTIONS = preflight;
