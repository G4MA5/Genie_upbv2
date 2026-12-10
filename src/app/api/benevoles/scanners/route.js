import { route, preflight } from "@/lib/http";
import { contexteUtilisateur } from "@/lib/auth";
import { valideEntier } from "@/lib/validation";
import { listerScanners } from "@/lib/dispositions";

// Tous les bénévoles qui ont le rôle « scanner », quel que soit leur
// rattachement, avec leur poste actuel et leurs prochaines plages.
// Réservé aux PCO et au comité technique. ?q=nom, &page=1, &limite=50.
export const GET = route(async ({ req }) => {
  const ctx = await contexteUtilisateur(req);
  const sp = new URL(req.url).searchParams;
  const corps = await listerScanners(ctx, {
    q: sp.get("q") || undefined,
    page: sp.get("page") ? valideEntier(sp.get("page"), "page") : 1,
    limite: sp.get("limite") ? Math.min(valideEntier(sp.get("limite"), "limite"), 200) : 50,
  });
  return { corps };
}, { service: "api" });

export const OPTIONS = preflight;
