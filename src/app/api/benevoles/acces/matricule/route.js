import { route, preflight } from "@/lib/http";
import { limiter } from "@/lib/rateLimit";
import { verifierMatricule } from "@/lib/accesBenevole";

// Étape 1 : vérifie le matricule auprès de l'API des PCO. Corps : { matricule }.
// Route publique (sans jeton). Voir docs/api-benevoles.md.
export const POST = route(async ({ ip, lireJson }) => {
  limiter(`benevole-acces-matricule:${ip}`, 20, 10 * 60_000);
  return { corps: await verifierMatricule(await lireJson()) };
}, { service: "api" });

export const OPTIONS = preflight;
