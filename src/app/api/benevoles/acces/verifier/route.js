import { route, preflight } from "@/lib/http";
import { limiter } from "@/lib/rateLimit";
import { verifierAcces } from "@/lib/accesBenevole";

// Étape 3 : contrôle le code et renvoie le jeton. Corps : { matricule, email, code, numero?, message? }.
// Route publique (sans jeton). Voir docs/api-benevoles.md.
export const POST = route(async ({ ip, lireJson }) => {
  limiter(`benevole-acces-verifier:${ip}`, 15, 10 * 60_000);
  return { corps: await verifierAcces(await lireJson()) };
}, { service: "api" });

export const OPTIONS = preflight;
