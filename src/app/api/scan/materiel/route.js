import { route, preflight } from "@/lib/http";
import { limiter } from "@/lib/rateLimit";
import { contexteUtilisateur } from "@/lib/auth";
import { scannerMateriel } from "@/lib/materiel";

// Remise ou retour de matériel, pour une personne qui a un poste Matériel en cours.
// Corps : { "sens": "remise" | "retour", "jeton_badge": "<QR du chef d'équipe>",
//           "jeton_type": "<QR du type de matériel>", "etat": "bon" | "defectueux" (retour) }
// Même forme de réponse que POST /api/scan (vert, orange, rouge). Après un retour
// défectueux, `remplacement_possible` est vrai : renvoyer une remise avec les mêmes jetons.
export const POST = route(async ({ req, lireJson }) => {
  const ctx = await contexteUtilisateur(req);
  limiter(`scan:${ctx.user.id}`, 600, 10 * 60_000);
  return { corps: await scannerMateriel(ctx, await lireJson()) };
}, { service: "api" });

export const OPTIONS = preflight;
