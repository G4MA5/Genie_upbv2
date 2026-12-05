import { route, preflight } from "@/lib/http";
import { limiter } from "@/lib/rateLimit";
import { contexteUtilisateur } from "@/lib/auth";
import { peutCreerPersonnel, peutVoirPersonnel, exiger } from "@/lib/permissions";
import { valideEntier } from "@/lib/validation";
import { creerPersonnel, listerPersonnel } from "@/lib/personnel";

// Création du personnel (organisateurs, formateurs, encadreurs, jurés,
// partenaires). Réservée aux PCO et au comité technique ; seul le comité
// technique crée un membre du comité technique.
//
// Corps : { "nom": "Kone", "prenom": "Awa", "email": "awa@exemple.com",
//           "role": "resp_categorie", "id_categorie": 1, "avec_compte": true }
// Voir docs/api-personnel.md.
export const POST = route(async ({ req, lireJson }) => {
  const ctx = await contexteUtilisateur(req);
  exiger(peutCreerPersonnel(ctx), "Vous n'avez pas le droit de créer du personnel.");
  limiter(`personnel-creer:${ctx.user.id}`, 60, 10 * 60_000);

  const corps = await lireJson();
  return { status: 201, corps: await creerPersonnel(ctx, corps) };
}, { service: "api" });

// Liste du personnel : ?role=jure&q=kone&actif=true&page=1&limite=50
export const GET = route(async ({ req }) => {
  const ctx = await contexteUtilisateur(req);
  exiger(peutVoirPersonnel(ctx), "Seuls les PCO et le comité technique peuvent voir le personnel.");

  const sp = new URL(req.url).searchParams;
  const resultat = await listerPersonnel({
    role: sp.get("role") || undefined,
    q: sp.get("q") || undefined,
    actif: sp.get("actif") === "false" ? false : true,
    page: sp.get("page") ? valideEntier(sp.get("page"), "page") : 1,
    limite: sp.get("limite") ? Math.min(valideEntier(sp.get("limite"), "limite"), 200) : 50,
  });
  return { corps: { status: "ok", ...resultat } };
}, { service: "api" });

export const OPTIONS = preflight;
