import { route, preflight } from "@/lib/http";
import { contexteUtilisateur } from "@/lib/auth";
import { instantaneHorsLigne } from "@/lib/scansHorsLigne";

// L'instantané à garder sur l'appareil pour scanner sans connexion : heure du
// serveur (pour corriger l'horloge du téléphone), poste actuel et prochaines
// plages, horaires des repas, jetons des badges désactivés.
// À rafraîchir à chaque connexion et toutes les quelques minutes.
export const GET = route(async ({ req }) => {
  const ctx = await contexteUtilisateur(req);
  return { corps: await instantaneHorsLigne(ctx) };
}, { service: "api" });

export const OPTIONS = preflight;
