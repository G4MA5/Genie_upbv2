import { route, preflight } from "@/lib/http";
import { contexteUtilisateur } from "@/lib/auth";
import { valideEntier } from "@/lib/validation";
import { listerBenevoles } from "@/lib/dispositions";

// Liste des bénévoles acceptés, avec leurs mises à disposition : PCO, comité
// technique et commission Logistique. ?q=nom, &disposition=sans|securite|repas|
// categorie|scanner, &page=1, &limite=50. Voir docs/api-scan.md.
export const GET = route(async ({ req }) => {
  const ctx = await contexteUtilisateur(req);
  const sp = new URL(req.url).searchParams;
  const corps = await listerBenevoles(ctx, {
    q: sp.get("q") || undefined,
    disposition: sp.get("disposition") || undefined,
    page: sp.get("page") ? valideEntier(sp.get("page"), "page") : 1,
    limite: sp.get("limite") ? Math.min(valideEntier(sp.get("limite"), "limite"), 200) : 50,
  });
  return { corps };
}, { service: "api" });

export const OPTIONS = preflight;
