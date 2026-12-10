import { route, preflight } from "@/lib/http";
import { limiter } from "@/lib/rateLimit";
import { contexteCandidature } from "@/lib/authCandidat";
import { deposerDemande, maDemande } from "@/lib/benevoles";

// Candidature de bénévole : la personne connectée (compte Genie UPB) dépose sa
// demande, après avoir reçu un code par e-mail (POST /api/benevoles/code/envoyer).
// Son matricule est vérifié auprès de l'API des PCO. Refusée pour les invités,
// les participants et les membres d'une équipe.
// Corps : { "code": "123456", "matricule": "KOUA1703980001", "numero": "0102030405", "message": "..." }
// (le matricule n'est obligatoire que s'il n'est pas déjà dans le profil)
export const POST = route(async ({ req, lireJson }) => {
  const ctx = await contexteCandidature(req);
  limiter(`benevole-demande:${ctx.user.id}`, 5, 10 * 60_000);

  const corps = await lireJson();
  return { status: 201, corps: await deposerDemande(ctx, corps) };
}, { service: "api" });

// Ma dernière demande et son état (pour l'espace personnel).
export const GET = route(async ({ req }) => {
  const ctx = await contexteCandidature(req);
  return { corps: await maDemande(ctx) };
}, { service: "api" });

export const OPTIONS = preflight;
