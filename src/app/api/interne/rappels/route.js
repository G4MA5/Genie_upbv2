import { route, preflight } from "@/lib/http";
import { exigerCleCron } from "@/lib/serviceAuth";
import { envoyerRappelsPlanning } from "@/lib/rappels";

// ROUTE INTERNE : appelée par une tâche planifiée, pas par un navigateur.
// Protégée par la clé CRON_SECRET : "Authorization: Bearer <clé>" (Vercel Cron)
// ou en-tête "X-Cron-Key: <clé>" (service de ping externe).
//
// Envoie le rappel des postes de scan commencés depuis plus de
// RAPPEL_DELAI_MINUTES (15 par défaut) sans aucun scan. À appeler toutes les
// 5 minutes. Réponse : { status: "ok", plages_examinees, rappels, ... }.
export const maxDuration = 60;

async function executer(req) {
  exigerCleCron(req);
  return { corps: { status: "ok", ...(await envoyerRappelsPlanning()) } };
}

export const GET = route(({ req }) => executer(req), { service: "api" });
export const POST = route(({ req }) => executer(req), { service: "api" });
export const OPTIONS = preflight;
