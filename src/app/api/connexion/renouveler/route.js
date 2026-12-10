import { route, preflight } from "@/lib/http";
import { HttpError } from "@/lib/errors";
import { limiter } from "@/lib/rateLimit";
import { clientSansSession } from "@/lib/supabaseClient";

// Renouvelle la session du personnel sans redemander le mot de passe.
// Corps : { "refresh_token": "..." } (reçu à la connexion ou au renouvellement précédent).
// Réponse : { status: "ok", token, refresh_token, expires_at }. Le jeton de
// renouvellement change à chaque fois : le front garde le nouveau.
export const POST = route(async ({ ip, lireJson }) => {
  limiter(`renouveler:${ip}`, 30, 10 * 60_000);

  const corps = await lireJson();
  const refresh = typeof corps?.refresh_token === "string" ? corps.refresh_token.trim() : "";
  if (!refresh || refresh.length > 500) {
    throw new HttpError(401, "Votre session a expiré. Reconnectez-vous.", "non_connecte");
  }

  const { data, error } = await clientSansSession().auth.refreshSession({ refresh_token: refresh });
  if (error || !data?.session) {
    throw new HttpError(401, "Votre session a expiré. Reconnectez-vous.", "non_connecte");
  }

  return {
    corps: {
      status: "ok",
      token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      expires_at: data.session.expires_at ?? null,
    },
  };
}, { service: "api" });

export const OPTIONS = preflight;
