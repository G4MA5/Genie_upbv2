import { route, preflight } from "@/lib/http";
import { limiter } from "@/lib/rateLimit";
import { contexteUtilisateur } from "@/lib/auth";
import { valideEntier } from "@/lib/validation";
import { suivreEquipes } from "@/lib/suivi";

// Suivi des équipes par catégorie (lecture seule).
//   GET /api/suivi/equipes?categorie=1&etat=soumise&q=kone
// Responsable de catégorie : sa catégorie. PCO et comité technique : toutes.
export const GET = route(async ({ req }) => {
  const ctx = await contexteUtilisateur(req);
  limiter(`suivi-equipes:${ctx.user.id}`, 60, 60_000);

  const sp = new URL(req.url).searchParams;
  return {
    corps: await suivreEquipes(ctx, {
      categorie: sp.get("categorie") ? valideEntier(sp.get("categorie"), "categorie") : undefined,
      etat: sp.get("etat") || undefined,
      q: sp.get("q")?.slice(0, 80) || undefined,
    }),
  };
}, { service: "api" });

export const OPTIONS = preflight;
