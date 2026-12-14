import { route, preflight } from "@/lib/http";
import { limiter } from "@/lib/rateLimit";
import { contexteUtilisateur } from "@/lib/auth";
import { valideEntier } from "@/lib/validation";
import { lienDocument } from "@/lib/documentsEquipes";

// Lien de téléchargement temporaire d'un document d'équipe.
export const GET = route(async ({ req, params }) => {
  const ctx = await contexteUtilisateur(req);
  limiter(`documents:${ctx.user.id}`, 120, 60_000);
  const { id, doc } = await params;
  return { corps: await lienDocument(ctx, valideEntier(id, "id"), valideEntier(doc, "document")) };
}, { service: "api" });

export const OPTIONS = preflight;
