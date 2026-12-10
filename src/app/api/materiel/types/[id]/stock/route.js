import { route, preflight } from "@/lib/http";
import { limiter } from "@/lib/rateLimit";
import { contexteUtilisateur } from "@/lib/auth";
import { valideEntier } from "@/lib/validation";
import { definirStockType } from "@/lib/materiel";

// Fixe le stock de départ d'un type de matériel. Corps : { "stock_initial": 120 }.
// Ne peut pas être inférieur à ce qui est déjà sorti et non rendu en bon état.
// Comité technique.
export const POST = route(async ({ req, params, lireJson }) => {
  const ctx = await contexteUtilisateur(req);
  limiter(`materiel-gestion:${ctx.user.id}`, 200, 10 * 60_000);
  const { id } = await params;
  return { corps: await definirStockType(ctx, valideEntier(id, "id"), await lireJson()) };
}, { service: "api" });

export const OPTIONS = preflight;
