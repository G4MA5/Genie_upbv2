import { route, preflight } from "@/lib/http";
import { limiter } from "@/lib/rateLimit";
import { envoyerCodeAcces } from "@/lib/accesBenevole";

// Étape 2 : envoie le code par e-mail. Corps : { matricule, email }.
// Route publique (sans jeton). Voir docs/api-benevoles.md.
export const POST = route(async ({ ip, lireJson }) => {
  limiter(`benevole-acces-code:${ip}`, 10, 10 * 60_000);
  return { corps: await envoyerCodeAcces(await lireJson()) };
}, { service: "api" });

export const OPTIONS = preflight;
