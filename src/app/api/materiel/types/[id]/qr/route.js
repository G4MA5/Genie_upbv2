import { route, preflight } from "@/lib/http";
import { contexteUtilisateur } from "@/lib/auth";
import { valideEntier } from "@/lib/validation";
import { imageQrType } from "@/lib/materiel";

// Image PNG du QR d'un type de matériel, à imprimer et à coller. Comité technique.
// Le front l'appelle avec le jeton de connexion puis affiche ou télécharge le fichier.
export const GET = route(async ({ req, params }) => {
  const ctx = await contexteUtilisateur(req);
  const { id } = await params;
  const { contenu, nom } = await imageQrType(ctx, valideEntier(id, "id"));
  return { fichier: { contenu, type: "image/png", nom, en_ligne: false } };
}, { service: "api" });

export const OPTIONS = preflight;
