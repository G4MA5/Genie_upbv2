import { route, preflight } from "@/lib/http";
import { contexteUtilisateur } from "@/lib/auth";
import { bilanMateriel } from "@/lib/materiel";

// Décompte par type de matériel (défectueux, remplacés, à remplacer).
// ?id_type=3 ajoute le détail par équipe.
// Comité technique, PCO et commission Logistique.
export const GET = route(async ({ req }) => {
  const ctx = await contexteUtilisateur(req);
  const idType = new URL(req.url).searchParams.get("id_type");
  return { corps: await bilanMateriel(ctx, idType ? { idType } : {}) };
}, { service: "api" });

export const OPTIONS = preflight;
