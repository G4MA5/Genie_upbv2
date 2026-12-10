import { route, preflight } from "@/lib/http";
import { contexteUtilisateur } from "@/lib/auth";
import { mesSeances } from "@/lib/formations";

// GET : les séances dont la personne connectée est le formateur désigné, avec la
//   catégorie et le nombre de présences. ?du=2027-01-01&au=2027-01-31 (facultatifs).
//   Réservé au rôle formateur.
export const GET = route(async ({ req }) => {
  const ctx = await contexteUtilisateur(req);
  const sp = new URL(req.url).searchParams;
  const corps = await mesSeances(ctx, { du: sp.get("du") || undefined, au: sp.get("au") || undefined });
  return { corps };
}, { service: "api" });

export const OPTIONS = preflight;
