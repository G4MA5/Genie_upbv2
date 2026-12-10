import { route, preflight } from "@/lib/http";
import { limiter } from "@/lib/rateLimit";
import { contexteUtilisateur } from "@/lib/auth";
import { enregistrerScan } from "@/lib/scans";

// Enregistre un scan avec le poste en cours de la personne connectée.
// Corps : { "jeton": "<contenu du QR>" }
// Réponse : { resultat: "accepte|deja|refuse", couleur: "vert|orange|rouge", enregistre, message, personne, ... }
// Sans poste en cours : 403 (pas_scanner ou pas_de_poste) avec le message à afficher.
// Voir docs/api-scan.md.
export const POST = route(async ({ req, lireJson }) => {
  const ctx = await contexteUtilisateur(req);
  limiter(`scan:${ctx.user.id}`, 600, 10 * 60_000);
  return { corps: await enregistrerScan(ctx, await lireJson()) };
}, { service: "api" });

export const OPTIONS = preflight;
