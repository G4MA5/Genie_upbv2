import { route, preflight } from "@/lib/http";
import { limiter } from "@/lib/rateLimit";
import { contexteUtilisateur } from "@/lib/auth";
import { suivreHebergement, pointerHebergement } from "@/lib/hebergement";

//   GET  /api/hebergement?q=kone           demandes, personnes hébergées, détail par nuit
//   POST /api/hebergement { id_user, present }   note la présence pour la nuit en cours
export const GET = route(async ({ req }) => {
  const ctx = await contexteUtilisateur(req);
  limiter(`hebergement:${ctx.user.id}`, 90, 60_000);
  const q = new URL(req.url).searchParams.get("q")?.trim().slice(0, 80);
  return { corps: await suivreHebergement(ctx, { q: q || undefined }) };
}, { service: "api" });

export const POST = route(async ({ req, lireJson }) => {
  const ctx = await contexteUtilisateur(req);
  limiter(`hebergement-pointage:${ctx.user.id}`, 120, 60_000);
  return { corps: await pointerHebergement(ctx, await lireJson()) };
}, { service: "api" });

export const OPTIONS = preflight;
