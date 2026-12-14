import { route, preflight } from "@/lib/http";
import { limiter } from "@/lib/rateLimit";
import { contexteUtilisateur } from "@/lib/auth";
import { valideEntier } from "@/lib/validation";
import { listerDocuments } from "@/lib/documentsEquipes";

// Documents déposés par une équipe (PCO, comité technique, responsable de la catégorie).
export const GET = route(async ({ req, params }) => {
  const ctx = await contexteUtilisateur(req);
  limiter(`documents:${ctx.user.id}`, 120, 60_000);
  const { id } = await params;
  return { corps: await listerDocuments(ctx, valideEntier(id, "id")) };
}, { service: "api" });

export const OPTIONS = preflight;
