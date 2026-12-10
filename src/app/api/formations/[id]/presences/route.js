import { route, preflight } from "@/lib/http";
import { contexteUtilisateur } from "@/lib/auth";
import { valideEntier } from "@/lib/validation";
import { presencesSeance } from "@/lib/formations";

// GET : les présences enregistrées pour une séance (nom, prénom, matricule, heure).
//   Visible par le formateur de la séance, les responsables de sa catégorie, les PCO
//   et le comité technique.
export const GET = route(async ({ req, params }) => {
  const ctx = await contexteUtilisateur(req);
  const { id } = await params;
  return { corps: await presencesSeance(ctx, valideEntier(id, "id")) };
}, { service: "api" });

export const OPTIONS = preflight;
