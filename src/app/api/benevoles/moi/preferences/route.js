import { route, preflight } from "@/lib/http";
import { contexteUtilisateur } from "@/lib/auth";
import { modifierPreferences } from "@/lib/profilBenevole";

// Modifie les préférences. Corps : { "rappels_planning": true | false }.
// POST (comme toute modification de l'API), pas PATCH.
export const POST = route(async ({ req, lireJson }) => {
  const ctx = await contexteUtilisateur(req);
  return { corps: await modifierPreferences(ctx, await lireJson()) };
}, { service: "api" });

export const OPTIONS = preflight;
