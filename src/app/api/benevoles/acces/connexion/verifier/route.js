import { route, preflight } from "@/lib/http";
import { limiter } from "@/lib/rateLimit";
import { verifierCodeConnexion } from "@/lib/accesBenevole";

// Connexion d'un bénévole déjà inscrit : contrôle le code et renvoie le jeton de
// session. Corps : { email, code }. Même réponse que acces/verifier
// (token, personne, demande). Route publique.
export const POST = route(async ({ ip, lireJson }) => {
  limiter(`benevole-connexion-verifier:${ip}`, 15, 10 * 60_000);
  return { corps: await verifierCodeConnexion(await lireJson()) };
}, { service: "api" });

export const OPTIONS = preflight;
