import { route, preflight } from "@/lib/http";
import { contexteUtilisateur } from "@/lib/auth";
import { mesStats } from "@/lib/planningBenevole";

// Les chiffres d'un jour pour la personne connectée : { postes, heures, scans }.
// ?jour=2026-12-07 (journée de concours de 5 h à 5 h) ; par défaut, aujourd'hui.
export const GET = route(async ({ req }) => {
  const ctx = await contexteUtilisateur(req);
  return { corps: await mesStats(ctx, { jour: new URL(req.url).searchParams.get("jour") || undefined }) };
}, { service: "api" });

export const OPTIONS = preflight;
