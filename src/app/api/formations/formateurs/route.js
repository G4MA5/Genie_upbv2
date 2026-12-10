import { route, preflight } from "@/lib/http";
import { contexteUtilisateur } from "@/lib/auth";
import { valideEntier } from "@/lib/validation";
import { listerFormateurs } from "@/lib/formations";

// GET : les formateurs actifs { id, nom, prenom }, pour choisir le formateur d'une
//   séance. ?q=dupont (nom ou prénom), &limite=50 (200 au plus). Réservé à ceux qui
//   voient les formations : responsables de catégorie, PCO, comité technique.
export const GET = route(async ({ req }) => {
  const ctx = await contexteUtilisateur(req);
  const sp = new URL(req.url).searchParams;
  return {
    corps: await listerFormateurs(ctx, {
      q: sp.get("q") || undefined,
      limite: sp.get("limite") ? Math.min(valideEntier(sp.get("limite"), "limite"), 200) : 50,
    }),
  };
}, { service: "api" });

export const OPTIONS = preflight;
