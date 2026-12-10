import { route, preflight } from "@/lib/http";
import { limiter } from "@/lib/rateLimit";
import { envoyerCodeConnexion } from "@/lib/accesBenevole";

// Connexion d'un bénévole déjà inscrit : envoie un code à l'e-mail. Corps : { email }.
// La réponse est la même que l'adresse corresponde ou non à un bénévole.
// Route publique. Voir docs/api-benevoles.md.
export const POST = route(async ({ ip, lireJson }) => {
  limiter(`benevole-connexion-code:${ip}`, 10, 10 * 60_000);
  return { corps: await envoyerCodeConnexion(await lireJson()) };
}, { service: "api" });

export const OPTIONS = preflight;
