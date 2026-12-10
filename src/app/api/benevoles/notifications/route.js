import { route, preflight } from "@/lib/http";
import { contexteUtilisateur } from "@/lib/auth";
import { mesNotifications } from "@/lib/notificationsBenevole";

// GET : les notifications de la personne connectée, les plus récentes d'abord.
//   { non_lues, notifications: [{ id, titre, message, date_heure, lue }] }
export const GET = route(async ({ req }) => {
  const ctx = await contexteUtilisateur(req);
  return { corps: await mesNotifications(ctx) };
}, { service: "api" });

export const OPTIONS = preflight;
