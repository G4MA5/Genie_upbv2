import { route, preflight } from "@/lib/http";
import { limiter } from "@/lib/rateLimit";
import { contexteUtilisateur } from "@/lib/auth";
import { synchroniserScans } from "@/lib/scansHorsLigne";

// Envoie les scans faits sans connexion (100 au plus par appel).
// Corps : { "scans": [{ "id_client": "<uuid>", "jeton": "<QR>", "scanne_le": "2027-01-27T08:12:30Z" }] }
// Réponse : { resultats: [{ id_client, statut: "enregistre|refuse|deja_recu|erreur", resultat }] }
// Un scan renvoyé avec le même id_client n'est enregistré qu'une fois.
export const maxDuration = 60;

export const POST = route(async ({ req, lireJson }) => {
  const ctx = await contexteUtilisateur(req);
  limiter(`scan-synchro:${ctx.user.id}`, 120, 10 * 60_000);
  return { corps: await synchroniserScans(ctx, await lireJson()) };
}, { service: "api" });

export const OPTIONS = preflight;
