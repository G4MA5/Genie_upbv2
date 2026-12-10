import { route, preflight } from "@/lib/http";
import { contexteUtilisateur } from "@/lib/auth";
import { toutMarquerLu } from "@/lib/notificationsBenevole";

// Marque toutes les notifications de la personne connectée comme lues.
export const POST = route(async ({ req }) => {
  const ctx = await contexteUtilisateur(req);
  return { corps: await toutMarquerLu(ctx) };
}, { service: "api" });

export const OPTIONS = preflight;
