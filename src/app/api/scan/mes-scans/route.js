import { route, preflight } from "@/lib/http";
import { contexteUtilisateur } from "@/lib/auth";
import { valideEntier } from "@/lib/validation";
import { mesScans } from "@/lib/scans";

// L'historique de la personne connectée : scans acceptés et tentatives sans effet
// (déjà scanné, refusé), du plus récent au plus ancien.
// ?limite=20 (200 au plus), &du=<ISO>, &au=<ISO>, &resultat=valide|deja_scanne|refuse
export const GET = route(async ({ req }) => {
  const ctx = await contexteUtilisateur(req);
  const sp = new URL(req.url).searchParams;
  const limite = sp.get("limite") ? Math.min(valideEntier(sp.get("limite"), "limite"), 200) : 20;
  return {
    corps: await mesScans(ctx, {
      limite,
      du: sp.get("du") || undefined,
      au: sp.get("au") || undefined,
      resultat: sp.get("resultat") || undefined,
    }),
  };
}, { service: "api" });

export const OPTIONS = preflight;
