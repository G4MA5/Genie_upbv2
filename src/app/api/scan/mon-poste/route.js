import { route, preflight } from "@/lib/http";
import { contexteUtilisateur } from "@/lib/auth";
import { monPoste } from "@/lib/scanPostes";

// Le poste de scan de la personne connectée, ses prochaines plages, ou le
// message à afficher quand elle n'a pas de poste.
export const GET = route(async ({ req }) => {
  const ctx = await contexteUtilisateur(req);
  return { corps: await monPoste(ctx) };
}, { service: "api" });

export const OPTIONS = preflight;
