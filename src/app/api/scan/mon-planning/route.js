import { route, preflight } from "@/lib/http";
import { contexteUtilisateur } from "@/lib/auth";
import { monPlanning } from "@/lib/planningBenevole";

// Le planning complet de la personne connectée : toutes les plages de la période,
// terminées comprises, avec statut (a_venir, en_cours, termine) et compteurs de
// scans. ?du=2026-12-07T05:00&au=2026-12-08T05:00 (ISO, UTC) ; par défaut, la
// journée de concours en cours. Inclut aussi stats : { postes, heures, scans }.
export const GET = route(async ({ req }) => {
  const ctx = await contexteUtilisateur(req);
  const sp = new URL(req.url).searchParams;
  return { corps: await monPlanning(ctx, { du: sp.get("du") || undefined, au: sp.get("au") || undefined }) };
}, { service: "api" });

export const OPTIONS = preflight;
