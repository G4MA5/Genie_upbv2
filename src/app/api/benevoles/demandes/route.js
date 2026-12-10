import { route, preflight } from "@/lib/http";
import { contexteUtilisateur } from "@/lib/auth";
import { peutVoirDemandesBenevoles, exiger } from "@/lib/permissions";
import { valideEntier } from "@/lib/validation";
import { listerDemandes } from "@/lib/benevoles";

// Liste des demandes de bénévoles : PCO et comité technique. ?statut=en_attente|rencontre_demandee|acceptee|refusee|toutes
// (par défaut : les demandes en cours), &q=nom, &page=1, &limite=50
export const GET = route(async ({ req }) => {
  const ctx = await contexteUtilisateur(req);
  exiger(peutVoirDemandesBenevoles(ctx), "Vous n'avez pas accès aux demandes de bénévoles.");

  const sp = new URL(req.url).searchParams;
  const resultat = await listerDemandes({
    statut: sp.get("statut") || undefined,
    q: sp.get("q") || undefined,
    page: sp.get("page") ? valideEntier(sp.get("page"), "page") : 1,
    limite: sp.get("limite") ? Math.min(valideEntier(sp.get("limite"), "limite"), 200) : 50,
  });
  return { corps: { status: "ok", ...resultat } };
}, { service: "api" });

export const OPTIONS = preflight;
