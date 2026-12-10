import { route, preflight } from "@/lib/http";
import { contexteUtilisateur } from "@/lib/auth";
import { marquerLue } from "@/lib/notificationsBenevole";

// Marque une notification comme lue.
export const POST = route(async ({ req, params }) => {
  const ctx = await contexteUtilisateur(req);
  const { id } = await params;
  return { corps: await marquerLue(ctx, id) };
}, { service: "api" });

export const OPTIONS = preflight;
