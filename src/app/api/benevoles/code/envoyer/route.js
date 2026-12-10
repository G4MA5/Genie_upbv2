import { route, preflight } from "@/lib/http";
import { limiter } from "@/lib/rateLimit";
import { contexteCandidature } from "@/lib/authCandidat";
import { envoyerCodeBenevole } from "@/lib/benevoles";

// Étape 1 de la candidature de bénévole : envoie un code de vérification à
// l'adresse e-mail du compte de la personne connectée. Le code est ensuite
// envoyé avec la demande (POST /api/benevoles/demande, champ "code").
export const POST = route(async ({ req }) => {
  const ctx = await contexteCandidature(req);
  limiter(`benevole-code:${ctx.user.id}`, 5, 10 * 60_000);
  return { corps: await envoyerCodeBenevole(ctx) };
}, { service: "api" });

export const OPTIONS = preflight;
